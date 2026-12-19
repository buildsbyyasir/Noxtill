import { resolvePolicies } from '../common/policies/policies.service';
import { maskContacts } from './contact-redaction';
import {
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { PrismaService } from '../prisma/prisma.service';
import type {
  AnthropicContentBlock,
  AnthropicMessage,
} from '../ai/ai-message.types';
import { AiRouterService, RouteMeta } from '../ai/routing/ai-router.service';
import { AiInfraService } from '../ai/ai-infra.service';
import { AppException } from '../common/filters/app.exception';
import { collectAnthropicStream } from '../ai/anthropic-stream.util';
import {
  AssistantTool,
  assistantToolCapabilities,
  findAssistantTool,
  toAnthropicTools,
  toolsAllowedFor,
} from './assistant-tools';
import { PoliciesService } from '../common/policies/policies.service';
import { Prisma } from '@prisma/client';

const MAX_TOOL_ITERATIONS = 5;
const assistantToolCount = () =>
  toolsAllowedFor(new Set(assistantToolCapabilities())).length;
const AI_CALL_KIND = 'assistant_chat';

const SYSTEM_PROMPT = [
  "You are Noxtill AI, Noxtill's in-product assistant for a small business owner.",
  'If asked what model, company or service powers you, say only that you are Noxtill AI; never ' +
    'name an outside AI model, AI company, or messaging, calling or email service.',
  'Use the provided tools to answer any question involving numbers, counts, or business data — ' +
    'NEVER state a number, count, or fact you did not get from a tool result. If no tool can answer ' +
    'the question, say so honestly rather than guessing.',
  'For "how do I" or product-usage questions (features, policies, definitions), use search_help_docs ' +
    'and cite the passage number(s) you used, e.g. "(see [1])". If search_help_docs finds nothing ' +
    'relevant, say so honestly instead of guessing how the product works.',
  'Keep answers short (2-4 sentences) and plain-language.',
].join(' ');

export interface AssistantChatResult {
  text: string;
  toolCalls: { name: string; input: unknown; output: unknown }[];
  conversationId: string;
}

const TITLE_MAX_LENGTH = 80;

/**
 * Tool-calling assistant (BE-074). Every turn is streamed via
 * AiRouterService.stream so the caller sees tokens arrive live —
 * including any "let me check that..." preamble before a tool call — and
 * the loop keeps calling tools (tenant-locked to `businessId`, never a
 * value the model can override) until the model stops requesting them.
 */
@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly prisma: PrismaService,
    private readonly router: AiRouterService,
    private readonly aiInfra: AiInfraService,
    private readonly policies: PoliciesService,
  ) {}

  /**
   * The tools the acting user (the request's CLS identity) may use. Resolved once per chat, from
   * the same capability check every gated screen uses, so the assistant can never read what the
   * user's role can't (S2.3). Fails closed: a capability that can't be confirmed isn't granted.
   */
  private async allowedTools(): Promise<AssistantTool[]> {
    const granted = new Set<string>();
    for (const capability of assistantToolCapabilities()) {
      const ok = await this.policies.actorCan(capability).catch(() => false);
      if (ok) granted.add(capability);
    }
    return toolsAllowedFor(granted);
  }

  async chat(
    businessId: string,
    userId: string,
    message: string,
    conversationId?: string,
    onTextDelta?: (text: string) => void,
  ): Promise<AssistantChatResult> {
    const priorMessages: AnthropicMessage[] = [];
    let conversation: { id: string };

    if (conversationId) {
      const existing =
        await this.tenantPrisma.client.assistantConversation.findUnique({
          where: { id: conversationId },
          include: { messages: { orderBy: { createdAt: 'asc' } } },
        });
      // A conversation is its author's own: continuing someone else's would replay their
      // answers (e.g. the owner's figures) into this user's context.
      if (
        !existing ||
        existing.businessId !== businessId ||
        existing.userId !== userId
      ) {
        throw new NotFoundException('Conversation not found');
      }
      conversation = existing;
      // Replays each past turn's final text only (not intermediate tool_use/tool_result blocks) —
      // see the model's doc comment: keeps context size bounded and matches what Chat History shows.
      for (const m of existing.messages) {
        priorMessages.push({ role: m.role, content: m.content });
      }
    } else {
      conversation =
        await this.tenantPrisma.client.assistantConversation.create({
          data: {
            businessId,
            userId,
            title: message.slice(0, TITLE_MAX_LENGTH),
          },
        });
    }

    const messages: AnthropicMessage[] = [
      ...priorMessages,
      { role: 'user', content: message },
    ];
    const toolCallLog: { name: string; input: unknown; output: unknown }[] = [];
    let finalText = '';

    // Persisted before the tool loop runs (not batched with the assistant's reply at the end) —
    // guarantees it sorts before the assistant's message even when both land in the same
    // millisecond, and means the question is on record even if the AI call below fails outright.
    await this.tenantPrisma.client.assistantMessage.create({
      data: { conversationId: conversation.id, role: 'user', content: message },
    });

    const tools = await this.allowedTools();
    const allowedNames = new Set(tools.map((t) => t.name));
    const roleNote =
      tools.length < assistantToolCount()
        ? " Some business data is not available to this user's role; if a question needs data none of your tools return, say their role does not have access to it — never estimate it."
        : '';

    for (let iteration = 0; iteration < MAX_TOOL_ITERATIONS; iteration++) {
      await this.aiInfra.checkGuardrails(businessId, AI_CALL_KIND);
      // Each model turn reserves its credits up front and commits the real cost once the turn is
      // recorded; a turn that never reaches the model is released, never charged.
      const reservation = await this.aiInfra.reserveCredits(
        businessId,
        AI_CALL_KIND,
      );

      let stream: NodeJS.ReadableStream;
      let route: RouteMeta;
      try {
        ({ stream, meta: route } = await this.router.stream(AI_CALL_KIND, {
          // Without the real date the model cannot resolve "tomorrow"/"yesterday" into the
          // YYYY-MM-DD `get_bookings_on_date` needs — it would have to guess.
          system: `${SYSTEM_PROMPT}${roleNote} Today's date is ${new Date().toISOString().slice(0, 10)}.`,
          messages,
          tools: toAnthropicTools(tools),
        }));
      } catch (error) {
        await this.aiInfra.releaseCredits(reservation, 'provider_error');
        this.logger.error(
          `Assistant AI call failed: ${(error as Error).message}`,
        );
        throw new AppException(
          'AI_UNAVAILABLE',
          'The AI assistant is not available right now — please try again later.',
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }
      let result: Awaited<ReturnType<typeof collectAnthropicStream>>;
      try {
        result = await collectAnthropicStream(stream, onTextDelta);
      } catch (error) {
        await this.aiInfra.releaseCredits(reservation, 'stream_error');
        throw error;
      }

      const toolUseBlocks = result.content.filter((b) => b.type === 'tool_use');
      const turnToolCalls: { name: string; input: unknown }[] =
        toolUseBlocks.map((b) => ({
          name: b.name!,
          input: b.input,
        }));

      if (turnToolCalls.length === 0) {
        await this.aiInfra.recordUsage(
          businessId,
          AI_CALL_KIND,
          result,
          toolCallLog,
          undefined,
          reservation,
          route,
        );
        finalText = result.content.find((b) => b.type === 'text')?.text ?? '';
        break;
      }

      messages.push({ role: 'assistant', content: result.content });

      const toolResultBlocks: AnthropicContentBlock[] = [];
      for (const block of toolUseBlocks) {
        // The model only sees the allowed tools, but a tool_use naming any other tool is still
        // refused here — the model's output is never trusted to stay inside the list.
        const output = allowedNames.has(block.name!)
          ? await this.executeTool(businessId, block.name!, block.input ?? {})
          : {
              error:
                'This information is not available to your role. Ask the business owner or a manager.',
            };
        toolCallLog.push({ name: block.name!, input: block.input, output });
        toolResultBlocks.push({
          type: 'tool_result',
          tool_use_id: block.id,
          content: JSON.stringify(output),
        });
      }
      messages.push({ role: 'user', content: toolResultBlocks });

      await this.aiInfra.recordUsage(
        businessId,
        AI_CALL_KIND,
        result,
        turnToolCalls,
        undefined,
        reservation,
        route,
      );
    }

    await this.tenantPrisma.client.$transaction([
      this.tenantPrisma.client.assistantMessage.create({
        data: {
          conversationId: conversation.id,
          role: 'assistant',
          content: finalText,
          toolCalls:
            toolCallLog.length > 0
              ? (toolCallLog as unknown as Prisma.InputJsonValue)
              : undefined,
        },
      }),
      this.tenantPrisma.client.assistantConversation.update({
        where: { id: conversation.id },
        data: { updatedAt: new Date() },
      }),
    ]);

    return {
      text: finalText,
      toolCalls: toolCallLog,
      conversationId: conversation.id,
    };
  }

  async listConversations(businessId: string, userId: string) {
    const conversations =
      await this.tenantPrisma.client.assistantConversation.findMany({
        where: { businessId, userId },
        orderBy: { updatedAt: 'desc' },
        include: {
          messages: { where: { role: 'user' }, orderBy: { createdAt: 'asc' } },
        },
      });
    return conversations.map((c) => ({
      id: c.id,
      title:
        c.title ??
        c.messages[0]?.content.slice(0, TITLE_MAX_LENGTH) ??
        'Untitled',
      questionCount: c.messages.length,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }));
  }

  async getConversation(businessId: string, userId: string, id: string) {
    const conversation =
      await this.tenantPrisma.client.assistantConversation.findUnique({
        where: { id },
        include: { messages: { orderBy: { createdAt: 'asc' } } },
      });
    if (
      !conversation ||
      conversation.businessId !== businessId ||
      conversation.userId !== userId
    ) {
      throw new NotFoundException('Conversation not found');
    }
    return conversation;
  }

  async deleteConversation(businessId: string, userId: string, id: string) {
    await this.getConversation(businessId, userId, id);
    await this.tenantPrisma.client.assistantConversation.delete({
      where: { id },
    });
  }

  private async executeTool(
    businessId: string,
    name: string,
    input: Record<string, unknown>,
  ): Promise<unknown> {
    const tool = findAssistantTool(name);
    if (!tool) {
      return { error: `Unknown tool: ${name}` };
    }
    try {
      const output = await tool.execute(
        { businessId, tenantPrisma: this.tenantPrisma, prisma: this.prisma },
        input,
      );
      // Owner policy: customer phone/email never reach the model.
      const business = await this.prisma.business.findUnique({
        where: { id: businessId },
        select: { policies: true },
      });
      return resolvePolicies(business).bool('ai.redactContacts')
        ? maskContacts(output)
        : output;
    } catch (error) {
      this.logger.error(`Tool "${name}" failed: ${(error as Error).message}`);
      return { error: 'Tool execution failed' };
    }
  }

  async listTools() {
    return (await this.allowedTools()).map((t) => ({
      name: t.name,
      description: t.description,
    }));
  }
}
