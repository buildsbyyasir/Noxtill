import { HttpStatus, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import axios from 'axios';
import { CreditsService, Reservation } from '../usage/credits.service';
import {
  BAND_CREDITS,
  bandForTokens,
  KIND_TO_OPERATION,
  VOICE_TEXT_KINDS,
} from '../usage/usage.constants';
import { PrismaService } from '../prisma/prisma.service';
import { AppException } from '../common/filters/app.exception';
import type {
  CreateMessageParams,
  CreateMessageResult,
} from './ai-message.types';
import { DEFAULT_MAX_TOKENS } from './routing/providers/provider.types';
import { AiRouterService, RouteMeta } from './routing/ai-router.service';
import { costUsd, routeConfig } from './routing/ai-routing.config';
import { resolveRoute } from './routing/ai-operations';
import { buildDataPrompt, looksLikeInjection } from './untrusted-data';
import {
  AI_ERROR_CODES,
  IMAGE_GENERATION_COST_USD,
  KIND_TO_FEATURE,
  RATE_LIMIT_WINDOW_MS,
} from './ai-infra.constants';
import { SPECIALIST_AGENT_BUDGETS } from './specialist-agent-budgets.constants';
import { Prisma } from '@prisma/client';
import type { PolicyKey } from '../common/policies/policies.constants';
import { resolvePolicies } from '../common/policies/policies.service';
import { describeAiProviderFailure } from './ai-provider-error.util';

/** The primary and fallback models a kind's route can answer with. */
function routeModels(kind: string): string[] {
  const cfg = routeConfig(resolveRoute(kind).route);
  return [cfg.primary.model, ...(cfg.fallback ? [cfg.fallback.model] : [])];
}

/**
 * Reserve a conservative maximum cost before a specialist request starts. UTF-8 bytes of the
 * complete serialized conversation (including tool-use/tool-result blocks) and tool schemas
 * bound input size; the fixed allowance covers message framing. This keeps read-only tool loops
 * inside the same specialist budget instead of bypassing it or rejecting their second turn.
 */
function specialistRequestReservation(
  params: CreateMessageParams,
  kind: string,
): {
  maximumCostUsd: number;
  inputBytes: number;
} {
  let serializedInput: string;
  try {
    serializedInput = JSON.stringify({
      system: params.system ?? '',
      messages: params.messages,
      tools: params.tools ?? [],
    });
  } catch {
    throw new AppException(
      'SPECIALIST_AGENT_INPUT_SIZE_UNAVAILABLE',
      'This specialist request could not be measured safely and was not sent to the AI provider.',
      HttpStatus.BAD_REQUEST,
    );
  }
  const inputBytes = Buffer.byteLength(serializedInput, 'utf8');
  const inputTokenUpperBound = inputBytes + 256;
  const maxOutputTokens = params.maxTokens ?? DEFAULT_MAX_TOKENS;
  return {
    // Priced at the dearer of the route's primary and fallback models, so a failover can
    // never spend more than the reservation the specialist budget approved.
    maximumCostUsd: Number(
      Math.max(
        ...routeModels(kind).map((model) =>
          costUsd(model, inputTokenUpperBound, maxOutputTokens),
        ),
      ).toFixed(6),
    ),
    inputBytes,
  };
}

/**
 * Shared AI infra (BE-075) — every AI feature in the product (what-if,
 * branch-advisor, review AI-draft, business-type mapping, RAG help,
 * assistant chat) goes through here rather than calling a model client
 * directly, so rate limiting, the monthly cost cap, and call logging are
 * enforced exactly once, in exactly one place.
 *
 * `businessId` is optional: BusinessTypesService's AI-map runs pre-signup
 * (no business exists yet), so there's nothing to rate-limit or cap against
 * — those calls are simply logged with a null businessId.
 */
export interface CompleteWithDataOptions {
  temperature?: number;
  maxTokens?: number;
  validate?: CreateMessageParams['validate'];
  voiceBudget?: {
    voiceAgentVersionId: string;
    monthlyBudgetUsd?: number | null;
  };
}

@Injectable()
export class AiInfraService {
  private readonly logger = new Logger(AiInfraService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly router: AiRouterService,
    private readonly config: ConfigService,
    /** Usage & Limits AI credits. Optional only so unit specs can construct this without it. */
    @Optional() private readonly credits?: CreditsService,
  ) {}

  /**
   * Reserves the operation's nominal credits before the model is called (spec §4.7–4.8). Returns
   * null when nothing is owed: no business (pre-signup), or a kind billed on its own meter (live
   * call turns → voice minutes, digitizer scans → pages). Throws a 402 limit error with remedies
   * when the balance can't cover it, so the provider is never called.
   */
  async reserveCredits(
    businessId: string | undefined,
    kind: string,
    voiceAgentVersionId?: string,
  ): Promise<Reservation | null> {
    if (!businessId || !this.credits || voiceAgentVersionId) return null;
    let op = KIND_TO_OPERATION[kind];
    if (op === undefined) {
      this.logger.warn(
        `AI kind "${kind}" has no credit operation; billing as a generic request`,
      );
      op = KIND_TO_OPERATION.complete;
    }
    if (op === null) return null;
    return this.credits.reserve({
      businessId,
      operationCode: op.code,
      band: op.band,
      idempotencyKey: `ai:${kind}:${randomUUID()}`,
    });
  }

  /** Commits the ACTUAL credits from the call's real token count (spec §4.8). */
  async commitCredits(
    reservation: Reservation | null | undefined,
    tokens: number | null,
  ): Promise<void> {
    if (!reservation || !this.credits) return;
    const actual =
      tokens == null
        ? reservation.reservedQty
        : BAND_CREDITS[bandForTokens(tokens)];
    await this.credits.commit(reservation.reservationId, actual);
  }

  /** A failed operation is never charged (spec §1.3). */
  async releaseCredits(
    reservation: Reservation | null | undefined,
    reason: string,
  ): Promise<void> {
    if (!reservation || !this.credits) return;
    await this.credits.release(reservation.reservationId, reason);
  }

  async complete(
    businessId: string | undefined,
    prompt: string,
    temperature = 0,
    kind = 'complete',
    maxTokens?: number,
    voiceBudget?: {
      voiceAgentVersionId: string;
      monthlyBudgetUsd?: number | null;
    },
    validate?: CreateMessageParams['validate'],
  ): Promise<string> {
    return (
      await this.completeDetailed(
        businessId,
        prompt,
        temperature,
        kind,
        maxTokens,
        voiceBudget,
        validate,
      )
    ).text;
  }

  /** `complete()` plus which provider/model actually answered (for audit records). */
  async completeDetailed(
    businessId: string | undefined,
    prompt: string,
    temperature = 0,
    kind = 'complete',
    maxTokens?: number,
    voiceBudget?: {
      voiceAgentVersionId: string;
      monthlyBudgetUsd?: number | null;
    },
    validate?: CreateMessageParams['validate'],
  ): Promise<{ text: string; provider?: string; model?: string }> {
    if (businessId && voiceBudget?.monthlyBudgetUsd != null) {
      await this.enforceVoiceVersionBudget(
        businessId,
        voiceBudget.voiceAgentVersionId,
        voiceBudget.monthlyBudgetUsd,
      );
    }
    const result = await this.createMessage(
      businessId,
      kind,
      {
        messages: [{ role: 'user', content: prompt }],
        temperature,
        ...(maxTokens ? { maxTokens } : {}),
        ...(validate ? { validate } : {}),
      },
      undefined,
      voiceBudget?.voiceAgentVersionId,
    );
    const text = result.content.find((block) => block.type === 'text')?.text;
    return { text: text ?? '', provider: result.provider, model: result.model };
  }

  /**
   * Prompt-injection-safe completion (SIGNAL S1.1): `instructions` (code-authored) go in the
   * system field; every untrusted value in `data` is JSON-encoded inside a nonce-tagged block in
   * the user message. Use this, not `complete()`, whenever any input came from a customer, the
   * public, a scanned document, a webhook or a crawled page.
   */
  async completeWithData(
    businessId: string | undefined,
    kind: string,
    instructions: string,
    data: Record<string, unknown>,
    options: CompleteWithDataOptions = {},
  ): Promise<string> {
    return (
      await this.completeWithDataDetailed(
        businessId,
        kind,
        instructions,
        data,
        options,
      )
    ).text;
  }

  /** `completeWithData()` plus which provider/model actually answered (for audit records). */
  async completeWithDataDetailed(
    businessId: string | undefined,
    kind: string,
    instructions: string,
    data: Record<string, unknown>,
    options: CompleteWithDataOptions = {},
  ): Promise<{ text: string; provider?: string; model?: string }> {
    const flagged = Object.entries(data)
      .filter(([, value]) => looksLikeInjection(value))
      .map(([label]) => label);
    if (flagged.length)
      this.logger.warn(
        `AI_INJECTION_ATTEMPT business=${businessId ?? 'none'} kind=${kind} fields=${flagged.join(',')} (treated as data)`,
      );
    const { voiceBudget } = options;
    if (businessId && voiceBudget?.monthlyBudgetUsd != null) {
      await this.enforceVoiceVersionBudget(
        businessId,
        voiceBudget.voiceAgentVersionId,
        voiceBudget.monthlyBudgetUsd,
      );
    }
    const prompt = buildDataPrompt(instructions, data);
    const result = await this.createMessage(
      businessId,
      kind,
      {
        system: prompt.system,
        messages: [{ role: 'user', content: prompt.user }],
        temperature: options.temperature ?? 0,
        ...(options.maxTokens ? { maxTokens: options.maxTokens } : {}),
        ...(options.validate ? { validate: options.validate } : {}),
      },
      undefined,
      voiceBudget?.voiceAgentVersionId,
    );
    const text = result.content.find((block) => block.type === 'text')?.text;
    return { text: text ?? '', provider: result.provider, model: result.model };
  }

  private async enforceVoiceVersionBudget(
    businessId: string,
    versionId: string,
    monthlyBudgetUsd: number,
  ): Promise<void> {
    const now = new Date();
    const monthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
    );
    const usage = await this.prisma.aiCallLog.aggregate({
      where: {
        businessId,
        voiceAgentVersionId: versionId,
        createdAt: { gte: monthStart },
      },
      _sum: { estimatedCostUsd: true },
    });
    if (Number(usage._sum.estimatedCostUsd ?? 0) >= monthlyBudgetUsd) {
      throw new AppException(
        'VOICE_AI_VERSION_BUDGET_REACHED',
        'This AI agent version has reached its monthly call budget.',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  /**
   * AI Content Studio image generation (UPD-BE-048) — no image-generation capability existed
   * anywhere in this codebase before this ticket (confirmed by research); Claude/Anthropic has no
   * image-generation API, so this calls OpenAI's Images API instead, the one new external
   * provider this ticket introduces (`OPENAI_API_KEY`, disclosed placeholder). Runs through the
   * exact same rate-limit/cost-cap guardrails as `complete()`, just priced as a flat per-image
   * cost rather than per-token.
   */
  async generateImage(
    businessId: string | undefined,
    prompt: string,
  ): Promise<{ url: string }> {
    await this.checkGuardrails(businessId, 'generate_image');
    const reservation = await this.reserveCredits(businessId, 'generate_image');

    const providerStartedAt = Date.now();
    let response: { data: { data: { url: string }[] } };
    try {
      response = await axios.post<{ data: { url: string }[] }>(
        'https://api.openai.com/v1/images/generations',
        { prompt, n: 1, size: '1024x1024' },
        {
          headers: {
            Authorization: `Bearer ${this.config.get<string>('OPENAI_API_KEY') ?? ''}`,
          },
        },
      );
    } catch (error) {
      await this.releaseCredits(reservation, 'provider_error');
      await this.logProviderFailure(
        businessId,
        'generate_image',
        Math.max(0, Date.now() - providerStartedAt),
        undefined,
        undefined,
        describeAiProviderFailure(error).code,
      ).catch(() => undefined);
      throw error;
    }
    // A flat-priced image: the reserved amount is the actual amount.
    await this.commitCredits(reservation, null);

    await this.prisma.aiCallLog.create({
      data: {
        businessId,
        kind: 'generate_image',
        inputTokens: 0,
        outputTokens: 0,
        estimatedCostUsd: IMAGE_GENERATION_COST_USD,
        providerLatencyMs: Math.max(0, Date.now() - providerStartedAt),
        providerCallSucceeded: true,
      },
    });

    return { url: response.data.data[0].url };
  }

  /** Runs the same guardrails as `complete`, but exposes the full response (content blocks, tool_use, etc). */
  async createMessage(
    businessId: string | undefined,
    kind: string,
    params: CreateMessageParams,
    toolCalls?: unknown,
    voiceAgentVersionId?: string,
    specialistAgentRunId?: string,
  ): Promise<CreateMessageResult> {
    await this.checkGuardrails(businessId, kind);
    let specialistRequestId: string | undefined;
    if (
      !specialistAgentRunId &&
      Object.values(SPECIALIST_AGENT_BUDGETS).some(
        (agentLimit) => agentLimit.kind === kind,
      )
    ) {
      throw new AppException(
        'SPECIALIST_AGENT_RUN_REQUIRED',
        'Specialist AI requests must be attached to their persisted run.',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (specialistAgentRunId) {
      const run = businessId
        ? await this.prisma.specialistAgentRun.findFirst({
            where: { id: specialistAgentRunId, businessId },
            select: {
              id: true,
              agentKey: true,
              agentVersion: true,
              agentConfigVersion: true,
              moduleId: true,
            },
          })
        : null;
      if (!run) {
        throw new AppException(
          'SPECIALIST_AGENT_RUN_NOT_FOUND',
          'AI usage can only be attached to a specialist run in the same business.',
          HttpStatus.NOT_FOUND,
        );
      }
      const agentLimit = SPECIALIST_AGENT_BUDGETS[run.agentKey];
      if (!agentLimit) {
        throw new AppException(
          'SPECIALIST_AGENT_KEY_UNSUPPORTED',
          'AI usage is not enabled for this specialist agent type.',
          HttpStatus.BAD_REQUEST,
        );
      }
      if (kind !== agentLimit.kind) {
        throw new AppException(
          'SPECIALIST_AGENT_KIND_MISMATCH',
          'The AI request type does not match its specialist agent run.',
          HttpStatus.BAD_REQUEST,
        );
      }
      const requestReservation = specialistRequestReservation(params, kind);
      try {
        specialistRequestId = await this.reserveSpecialistAgentRequest(
          businessId!,
          specialistAgentRunId,
          run.agentKey,
          agentLimit,
          requestReservation.maximumCostUsd,
          params.maxTokens ?? DEFAULT_MAX_TOKENS,
          requestReservation.inputBytes,
        );
      } catch (error) {
        const limitCode = this.specialistBudgetLimitCode(error);
        if (limitCode) {
          await this.recordSpecialistBudgetLimitEvent({
            businessId: businessId!,
            runId: run.id,
            agentKey: run.agentKey,
            moduleId: run.moduleId,
            agentVersion: run.agentVersion,
            agentConfigVersion: run.agentConfigVersion,
            limitCode,
          });
        }
        throw error;
      }
    }
    if (businessId && voiceAgentVersionId) {
      const version = await this.prisma.voiceAiAgentVersion.findFirst({
        where: { id: voiceAgentVersionId, businessId },
        select: { config: true },
      });
      if (!version)
        throw new AppException(
          'VOICE_AI_VERSION_NOT_FOUND',
          'The AI agent version is not available in this business.',
          HttpStatus.NOT_FOUND,
        );
      const budget = (version.config as { monthlyBudgetUsd?: unknown })
        .monthlyBudgetUsd;
      if (typeof budget === 'number' && Number.isFinite(budget))
        await this.enforceVoiceVersionBudget(
          businessId,
          voiceAgentVersionId,
          budget,
        );
    }
    let reservation: Reservation | null;
    try {
      reservation = await this.reserveCredits(
        businessId,
        kind,
        voiceAgentVersionId,
      );
    } catch (error) {
      if (specialistRequestId) {
        await this.prisma.specialistAgentAiRequest
          .update({
            where: { id: specialistRequestId },
            data: { state: 'provider_failed', finishedAt: new Date() },
          })
          .catch(() => undefined);
      }
      throw error;
    }
    let result: CreateMessageResult & { meta: RouteMeta };
    const providerStartedAt = Date.now();
    try {
      result = await this.router.run(kind, params);
    } catch (error) {
      await this.releaseCredits(reservation, 'provider_error');
      await this.logProviderFailure(
        businessId,
        kind,
        Math.max(0, Date.now() - providerStartedAt),
        voiceAgentVersionId,
        specialistAgentRunId,
        describeAiProviderFailure(error).code,
      ).catch(() => undefined);
      if (specialistRequestId) {
        await this.prisma.specialistAgentAiRequest
          .update({
            where: { id: specialistRequestId },
            data: { state: 'provider_failed', finishedAt: new Date() },
          })
          .catch(() => undefined);
      }
      throw error;
    }
    await this.recordUsage(
      businessId,
      kind,
      result,
      toolCalls,
      voiceAgentVersionId,
      reservation,
      result.meta,
      specialistAgentRunId,
      Math.max(0, Date.now() - providerStartedAt),
    );
    if (specialistRequestId) {
      await this.prisma.specialistAgentAiRequest.update({
        where: { id: specialistRequestId },
        data: { state: 'provider_completed', finishedAt: new Date() },
      });
    }
    return result;
  }

  /**
   * Reserve the per-run and monthly request slots in a serialized business-scoped transaction.
   * Reservations count even if a provider call fails or the process exits before it can be finalized.
   */
  private async reserveSpecialistAgentRequest(
    businessId: string,
    runId: string,
    agentKey: string,
    agentLimit: {
      policy: PolicyKey;
      spendPolicy: PolicyKey;
      label: string;
      kind: string;
    },
    reservedCostUsd: number,
    requestedMaxOutputTokens: number,
    requestedInputBytes: number,
  ): Promise<string> {
    const now = new Date();
    const monthStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
    );

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM businesses WHERE id = ${businessId} FOR UPDATE
      `;
      const business = await tx.business.findUnique({
        where: { id: businessId },
        select: { policies: true },
      });
      if (!business) {
        throw new AppException(
          'SPECIALIST_AGENT_BUSINESS_NOT_FOUND',
          'The business for this agent request could not be found.',
          HttpStatus.NOT_FOUND,
        );
      }

      const policies = resolvePolicies(business);
      const maxOutputTokensPerRequest = policies.num(
        'agents.specialistMaxOutputTokensPerRequest',
      );
      if (
        maxOutputTokensPerRequest !== null &&
        requestedMaxOutputTokens > maxOutputTokensPerRequest
      ) {
        throw new AppException(
          'SPECIALIST_AGENT_OUTPUT_TOKEN_LIMIT_REACHED',
          `This specialist request asks for ${requestedMaxOutputTokens} output tokens, above the configured limit (${maxOutputTokensPerRequest}). Lower the request or raise the limit in Settings → AI & Governance.`,
          HttpStatus.FORBIDDEN,
        );
      }
      const maxInputBytesPerRequest = policies.num(
        'agents.specialistMaxInputBytesPerRequest',
      );
      if (
        maxInputBytesPerRequest !== null &&
        requestedInputBytes > maxInputBytesPerRequest
      ) {
        throw new AppException(
          'SPECIALIST_AGENT_INPUT_SIZE_LIMIT_REACHED',
          `This specialist request contains ${requestedInputBytes.toLocaleString('en-US')} serialized input bytes, above the configured limit (${maxInputBytesPerRequest.toLocaleString('en-US')}). Reduce the request or raise the limit in Settings → AI & Governance.`,
          HttpStatus.FORBIDDEN,
        );
      }
      const perRunLimit = policies.num(
        'agents.specialistMaxProviderRequestsPerRun',
      );
      const requestsThisRun = await tx.specialistAgentAiRequest.count({
        where: { businessId, runId },
      });
      if (perRunLimit !== null && requestsThisRun >= perRunLimit) {
        throw new AppException(
          'SPECIALIST_AGENT_RUN_REQUEST_LIMIT_REACHED',
          `This specialist run has reached its AI provider request limit (${perRunLimit}). Start a new review or raise the limit in Settings → AI & Governance.`,
          HttpStatus.FORBIDDEN,
        );
      }

      const limit = policies.num(agentLimit.policy);
      const used = await tx.specialistAgentAiRequest.count({
        where: {
          businessId,
          agentKey,
          createdAt: { gte: monthStart },
        },
      });
      if (limit !== null && used >= limit) {
        throw new AppException(
          'SPECIALIST_AGENT_MONTHLY_REQUEST_LIMIT_REACHED',
          `${agentLimit.label} has reached its monthly AI request limit (${limit}). Raise it in Settings → AI & Governance or wait until the next UTC month.`,
          HttpStatus.FORBIDDEN,
        );
      }

      const spendLimit = policies.num(agentLimit.spendPolicy);
      if (spendLimit !== null) {
        const [logged, outstanding] = await Promise.all([
          tx.aiCallLog.aggregate({
            where: {
              businessId,
              kind: agentLimit.kind,
              createdAt: { gte: monthStart },
            },
            _sum: { estimatedCostUsd: true },
          }),
          tx.specialistAgentAiRequest.aggregate({
            where: {
              businessId,
              agentKey,
              createdAt: { gte: monthStart },
              state: { in: ['reserved', 'provider_failed'] },
            },
            _sum: { reservedCostUsd: true },
          }),
        ]);
        const estimatedUsedUsd =
          // Logged rows carry the routed model's real price, not a single-model estimate.
          Number(logged._sum.estimatedCostUsd ?? 0) +
          Number(outstanding._sum.reservedCostUsd ?? 0);
        if (estimatedUsedUsd + reservedCostUsd > spendLimit + 1e-9) {
          throw new AppException(
            'SPECIALIST_AGENT_MONTHLY_BUDGET_REACHED',
            `${agentLimit.label} would exceed its monthly estimated AI spend budget ($${spendLimit.toFixed(2)}). Raise it in Settings → AI & Governance or wait until the next UTC month.`,
            HttpStatus.FORBIDDEN,
          );
        }
      }

      const reservation = await tx.specialistAgentAiRequest.create({
        data: {
          businessId,
          runId,
          agentKey,
          state: 'reserved',
          reservedCostUsd,
        },
        select: { id: true },
      });
      return reservation.id;
    });
  }

  /**
   * Store one redacted, durable budget event per agent and UTC month. It is written after the
   * reservation transaction rolls back, so the denial evidence survives the typed refusal.
   */
  private specialistBudgetLimitCode(error: unknown): string | null {
    if (!(error instanceof AppException)) return null;
    const response = error.getResponse();
    if (!response || typeof response !== 'object' || !('code' in response))
      return null;
    const code = response.code;
    return typeof code === 'string' &&
      [
        'SPECIALIST_AGENT_RUN_REQUEST_LIMIT_REACHED',
        'SPECIALIST_AGENT_MONTHLY_REQUEST_LIMIT_REACHED',
        'SPECIALIST_AGENT_MONTHLY_BUDGET_REACHED',
      ].includes(code)
      ? code
      : null;
  }

  private async recordSpecialistBudgetLimitEvent(input: {
    businessId: string;
    runId: string;
    agentKey: string;
    moduleId: string;
    agentVersion: string;
    agentConfigVersion: number | null;
    limitCode: string;
  }): Promise<void> {
    const occurredAt = new Date();
    const month = `${occurredAt.getUTCFullYear()}-${String(
      occurredAt.getUTCMonth() + 1,
    ).padStart(2, '0')}`;
    const eventId = randomUUID();
    const budgetScopeId = `${input.agentKey}:${input.limitCode}:${month}`;

    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM businesses WHERE id = ${input.businessId} FOR UPDATE
      `;
      const existing = await tx.auditLog.findFirst({
        where: {
          businessId: input.businessId,
          action: 'agent.budget.limit_reached',
          entity: 'SpecialistAgentBudget',
          entityId: budgetScopeId,
        },
        select: { id: true },
      });
      if (existing) return;

      await tx.auditLog.create({
        data: {
          id: eventId,
          businessId: input.businessId,
          action: 'agent.budget.limit_reached',
          entity: 'SpecialistAgentBudget',
          entityId: budgetScopeId,
          createdAt: occurredAt,
          after: {
            event_id: eventId,
            event_name: 'agent.budget.limit_reached',
            occurred_at: occurredAt.toISOString(),
            source_module: input.moduleId,
            entity_id: input.runId,
            entity_version:
              input.agentConfigVersion === null
                ? input.agentVersion
                : String(input.agentConfigVersion),
            schema_version: 1,
            correlation_id: input.runId,
            agent_key: input.agentKey,
            limit_code: input.limitCode,
          },
        },
      });
    });
  }

  /**
   * Exposed separately (not folded into `createMessage`) for AssistantService's
   * streamed tool-use loop (BE-074), which calls `AiRouterService.stream`
   * directly and reconstructs its own CreateMessageResult from the SSE
   * stream — it still needs the exact same rate-limit/cost-cap/logging path.
   *
   * `kind` is optional and, when given, also enforced against AI Settings' per-feature toggle
   * (UPD-BE-115) — only for kinds that map to one of the named toggleable features
   * (`KIND_TO_FEATURE`); everything else (e.g. the bare `'complete'` default) has no toggle to
   * check and is always allowed through this gate.
   */
  async checkGuardrails(
    businessId: string | undefined,
    kind?: string,
  ): Promise<void> {
    if (!businessId) return;
    await this.enforceRateLimit(businessId);
    await this.enforceCostCap(businessId);
    if (kind) await this.enforceFeatureToggle(businessId, kind);
  }

  private async enforceFeatureToggle(
    businessId: string,
    kind: string,
  ): Promise<void> {
    const featureKey = KIND_TO_FEATURE[kind];
    if (!featureKey) return;

    const business = await this.prisma.business.findUniqueOrThrow({
      where: { id: businessId },
    });
    const toggles = (business.aiFeatureToggles ?? {}) as Record<
      string,
      boolean
    >;
    if (toggles[featureKey] === false) {
      throw new AppException(
        AI_ERROR_CODES.FEATURE_DISABLED,
        'This AI feature has been turned off in AI Settings.',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  async recordUsage(
    businessId: string | undefined,
    kind: string,
    result: CreateMessageResult,
    toolCalls?: unknown,
    voiceAgentVersionId?: string,
    /** The credit reservation made for this call (see `reserveCredits`); committed at actual. */
    reservation?: Reservation | null,
    /** Which route/provider/model answered (from `AiRouterService`) — written to `ai_usage`. */
    route?: RouteMeta,
    specialistAgentRunId?: string,
    providerLatencyMs?: number,
  ): Promise<void> {
    await this.logCall(
      businessId,
      kind,
      result,
      toolCalls,
      voiceAgentVersionId,
      route,
      specialistAgentRunId,
      providerLatencyMs,
    );
    await this.commitCredits(
      reservation,
      result.inputTokens + result.outputTokens,
    );
  }

  private async enforceRateLimit(businessId: string): Promise<void> {
    const business = await this.prisma.business.findUniqueOrThrow({
      where: { id: businessId },
    });
    const since = new Date(Date.now() - RATE_LIMIT_WINDOW_MS);
    const recentCalls = await this.prisma.aiCallLog.count({
      where: { businessId, createdAt: { gte: since } },
    });
    if (recentCalls >= business.aiRateLimitPerMinute) {
      throw new AppException(
        AI_ERROR_CODES.RATE_LIMITED,
        'Too many AI requests — please wait a moment and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async enforceCostCap(businessId: string): Promise<void> {
    const business = await this.prisma.business.findUniqueOrThrow({
      where: { id: businessId },
    });
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);

    const agg = await this.prisma.aiCallLog.aggregate({
      where: { businessId, createdAt: { gte: monthStart } },
      _sum: { estimatedCostUsd: true },
    });
    const spent = Number(agg._sum.estimatedCostUsd ?? 0);
    if (spent >= Number(business.aiMonthlyCostCapUsd)) {
      throw new AppException(
        AI_ERROR_CODES.COST_CAP_EXCEEDED,
        'This business has reached its monthly AI usage cap.',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  private async logCall(
    businessId: string | undefined,
    kind: string,
    result: CreateMessageResult,
    toolCalls?: unknown,
    voiceAgentVersionId?: string,
    route?: RouteMeta,
    specialistAgentRunId?: string,
    providerLatencyMs?: number,
  ): Promise<void> {
    const model = route?.model ?? result.model ?? 'unknown';
    const provider = route?.provider ?? result.provider ?? 'unknown';
    const cached = result.cachedInputTokens ?? 0;
    // Priced at the model that actually answered, so the monthly cost cap is real.
    const cost = costUsd(
      model,
      result.inputTokens,
      result.outputTokens,
      cached,
    );

    const log = await this.prisma.aiCallLog.create({
      data: {
        businessId,
        kind,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        estimatedCostUsd: cost,
        toolCalls: toolCalls as Prisma.InputJsonValue,
        voiceAgentVersionId,
        specialistAgentRunId,
        providerLatencyMs,
        providerCallSucceeded: true,
      },
    });
    // Spec §5.5 — one ai_usage row per successful routed call.
    await this.prisma.aiUsage.create({
      data: {
        businessId: businessId ?? null,
        kind,
        operation: route?.operation ?? result.operation ?? kind,
        tier: route?.tier ?? result.tier ?? 'unknown',
        provider,
        model,
        tokensIn: result.inputTokens,
        tokensOut: result.outputTokens,
        cachedIn: cached,
        costCents: cost * 100,
        latencyMs: route?.latencyMs ?? result.latencyMs ?? 0,
        usedFallback: route?.usedFallback ?? result.usedFallback ?? false,
      },
    });
    if (businessId && VOICE_TEXT_KINDS.has(kind)) {
      await this.prisma.voiceUsageRecord.create({
        data: {
          businessId,
          eventKey: `${provider}:voice:${log.id}`,
          provider,
          unit: 'voice_text_tokens',
          quantity: result.inputTokens + result.outputTokens,
          cost,
          currency: 'USD',
          state: 'estimated',
          evidence: {
            inputTokens: result.inputTokens,
            outputTokens: result.outputTokens,
            model,
            costBasis: 'routed_model_list_price_estimate',
            voiceAgentVersionId: voiceAgentVersionId ?? null,
          },
        },
      });
    }
  }

  private async logProviderFailure(
    businessId: string | undefined,
    kind: string,
    providerLatencyMs: number,
    voiceAgentVersionId?: string,
    specialistAgentRunId?: string,
    providerFailureCode?: string,
  ): Promise<void> {
    await this.prisma.aiCallLog.create({
      data: {
        businessId,
        kind,
        inputTokens: 0,
        outputTokens: 0,
        estimatedCostUsd: 0,
        providerLatencyMs,
        providerCallSucceeded: false,
        providerFailureCode,
        voiceAgentVersionId,
        specialistAgentRunId,
      },
    });
  }
}
