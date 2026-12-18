import { randomUUID } from 'crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import WebSocket from 'ws';
import { PrismaService } from '../prisma/prisma.service';
import { AiInfraService } from '../ai/ai-infra.service';
import { AppException } from '../common/filters/app.exception';
import {
  decodeVoiceSocketMessage,
  realtimeCostEstimate,
} from './voice-realtime.protocol';
import { voiceSpendState } from './voice-usage-metering.service';
import { VOICE_REALTIME_VOICES } from './dto/voice-ai-agent.dto';
import { voicePromptData } from './voice-prompt-policy.util';
import { GEMINI_LIVE_URL } from './voice-gemini-live.adapter';
import {
  GEMINI_LIVE_VOICES,
  GeminiUsageMetadata,
  geminiLiveCostEstimate,
  geminiUsageToRealtime,
  geminiVoiceFor,
  resolveVoiceLive,
} from './voice-live-provider.util';

/** Text-only test of the configured realtime model, not proof of a live telephone path. */
@Injectable()
export class VoiceRealtimeSandboxService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly ai: AiInfraService,
  ) {}

  protected socket(key: string) {
    return new WebSocket(
      'wss://api.openai.com/v1/realtime?model=gpt-realtime',
      {
        headers: { Authorization: `Bearer ${key}` },
        handshakeTimeout: 8000,
        maxPayload: 1024 * 1024,
      },
    );
  }

  protected geminiSocket(key: string) {
    return new WebSocket(GEMINI_LIVE_URL, {
      headers: { 'x-goog-api-key': key },
      handshakeTimeout: 8000,
      maxPayload: 4 * 1024 * 1024,
    });
  }

  /** The live engine for owner tests: the same one that answers real calls. */
  private live() {
    const live = resolveVoiceLive(this.config);
    if (!live) return null;
    const key = this.config.get<string>(
      live.provider === 'gemini' ? 'GEMINI_API_KEY' : 'OPENAI_API_KEY',
    );
    return key ? { ...live, key } : null;
  }

  /** Voices an owner can pick for the engine that answers calls on this server. */
  liveVoices(): readonly string[] {
    const gemini = GEMINI_LIVE_VOICES.map((voice) => voice.toLowerCase());
    return this.live()?.provider === 'gemini'
      ? gemini
      : VOICE_REALTIME_VOICES.filter((voice) => !gemini.includes(voice));
  }

  /** One spoken Gemini Live turn: its 24 kHz PCM audio, what it said, and measured usage. */
  private geminiOnce(
    key: string,
    model: string,
    input: {
      instructions: string;
      text: string;
      voice?: string;
      maxTokens: number;
    },
  ) {
    const ws = this.geminiSocket(key);
    return new Promise<{
      audio: Buffer[];
      transcript: string;
      usage: GeminiUsageMetadata | null;
    }>((resolve, reject) => {
      let settled = false;
      let complete = false;
      let usage: GeminiUsageMetadata | null = null;
      let transcript = '';
      let bytes = 0;
      const audio: Buffer[] = [];
      let usageWait: NodeJS.Timeout | undefined;
      const finish = (error?: AppException) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearTimeout(usageWait);
        ws.close();
        if (error) reject(error);
        else resolve({ audio, transcript: transcript.trim(), usage });
      };
      const timer = setTimeout(
        () =>
          finish(
            this.failure(
              'VOICE_REALTIME_TEST_TIMEOUT',
              'Noxtill voice did not finish in time.',
            ),
          ),
        20000,
      );
      ws.on('open', () =>
        ws.send(
          JSON.stringify({
            setup: {
              model: `models/${model}`,
              generationConfig: {
                responseModalities: ['AUDIO'],
                maxOutputTokens: input.maxTokens,
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: {
                      voiceName: geminiVoiceFor(
                        input.voice,
                        this.config.get<string>('GEMINI_LIVE_VOICE'),
                      ),
                    },
                  },
                },
              },
              systemInstruction: { parts: [{ text: input.instructions }] },
              outputAudioTranscription: {},
            },
          }),
        ),
      );
      ws.on('message', (raw) => {
        if (settled) return;
        try {
          const message = JSON.parse(decodeVoiceSocketMessage(raw)) as {
            setupComplete?: unknown;
            usageMetadata?: GeminiUsageMetadata;
            serverContent?: {
              turnComplete?: boolean;
              outputTranscription?: { text?: unknown };
              modelTurn?: { parts?: { inlineData?: { data?: unknown } }[] };
            };
          };
          if (message.setupComplete) {
            ws.send(
              JSON.stringify({
                clientContent: {
                  turns: [{ role: 'user', parts: [{ text: input.text }] }],
                  turnComplete: true,
                },
              }),
            );
            return;
          }
          if (message.usageMetadata) usage = message.usageMetadata;
          const content = message.serverContent;
          for (const part of content?.modelTurn?.parts ?? []) {
            const data = part?.inlineData?.data;
            if (typeof data !== 'string') continue;
            const chunk = Buffer.from(data, 'base64');
            bytes += chunk.length;
            if (bytes > 2 * 1024 * 1024) {
              finish(
                this.failure(
                  'VOICE_REALTIME_PREVIEW_TOO_LARGE',
                  'The generated audio exceeded its size limit.',
                ),
              );
              return;
            }
            audio.push(chunk);
          }
          const said = content?.outputTranscription?.text;
          if (typeof said === 'string') transcript += said;
          if (content?.turnComplete) complete = true;
          if (complete && usage) finish();
          else if (complete && !usageWait)
            // Usage can follow the end of the turn by a moment.
            usageWait = setTimeout(() => finish(), 1500);
        } catch {
          finish(
            this.failure(
              'VOICE_REALTIME_TEST_FAILED',
              'Noxtill voice could not run this test just now.',
            ),
          );
        }
      });
      ws.on('error', () =>
        finish(
          this.failure(
            'VOICE_REALTIME_TEST_UNAVAILABLE',
            'Noxtill voice could not be reached.',
          ),
        ),
      );
      ws.on('close', () => {
        if (settled) return;
        if (complete) finish();
        else
          finish(
            this.failure(
              'VOICE_REALTIME_TEST_DISCONNECTED',
              'Noxtill voice disconnected before finishing.',
            ),
          );
      });
    });
  }

  /** Records a measured Gemini test or preview turn; returns its cost, or null when unpriced. */
  private async recordGemini(input: {
    businessId: string;
    versionId: string;
    actorUserId?: string;
    model: string;
    kind: 'sandbox' | 'voice-preview';
    usage: GeminiUsageMetadata;
    voice?: string;
  }) {
    const usage = geminiUsageToRealtime(input.usage);
    const cost = geminiLiveCostEstimate(input.model, usage);
    const preview = input.kind === 'voice-preview';
    await this.prisma.$transaction(async (tx) => {
      await tx.voiceUsageRecord.create({
        data: {
          businessId: input.businessId,
          eventKey: `gemini:${input.kind}:${randomUUID()}`,
          provider: 'gemini',
          unit: preview
            ? 'realtime_voice_preview_tokens'
            : 'sandbox_realtime_tokens',
          quantity: usage.input_tokens + usage.output_tokens,
          cost,
          currency: cost === null ? null : 'USD',
          state: cost === null ? 'unpriced' : 'estimated',
          evidence: {
            model: input.model,
            voiceAgentVersionId: input.versionId,
            ...(input.voice ? { voice: input.voice } : {}),
            usage,
            costBasis: 'uncached_list_price_estimate',
            liveCallVerified: false,
            audioStored: false,
          },
        },
      });
      if (cost !== null)
        await tx.aiCallLog.create({
          data: {
            businessId: input.businessId,
            kind: preview ? 'voice_realtime_voice_preview' : 'voice_realtime',
            voiceAgentVersionId: input.versionId,
            inputTokens: usage.input_tokens,
            outputTokens: usage.output_tokens,
            estimatedCostUsd: cost,
          },
        });
      if (preview && input.actorUserId)
        await tx.auditLog.create({
          data: {
            businessId: input.businessId,
            actorUserId: input.actorUserId,
            action: 'voice.ai_agent_voice_previewed',
            entity: 'VoiceAiAgentVersion',
            entityId: input.versionId,
            after: {
              model: input.model,
              voice: input.voice,
              inputTokens: usage.input_tokens,
              outputTokens: usage.output_tokens,
              estimatedCostUsd: cost,
            },
          },
        });
    });
    return { cost, usage };
  }

  async test(
    businessId: string,
    versionId: string,
    instructions: string,
    scenario: string,
    maxTokens: number,
    monthlyBudgetUsd?: number | null,
  ) {
    await this.ai.checkGuardrails(businessId, 'voice_entry');
    const live = this.live();
    if (!live)
      throw this.failure(
        'VOICE_REALTIME_NOT_CONFIGURED',
        'Noxtill voice is not set up on this server.',
      );
    const key = live.key;
    const spend = await voiceSpendState(this.prisma, businessId);
    const usage = await this.prisma.aiCallLog.aggregate({
      where: {
        businessId,
        voiceAgentVersionId: versionId,
        createdAt: { gte: spend.periodStart },
      },
      _sum: { estimatedCostUsd: true },
    });
    if (
      spend.reached ||
      (monthlyBudgetUsd != null &&
        Number(usage._sum.estimatedCostUsd ?? 0) >= monthlyBudgetUsd)
    )
      throw this.failure(
        'VOICE_AI_VERSION_BUDGET_REACHED',
        'The configured voice spending budget has been reached.',
      );
    if (live.provider === 'gemini') {
      const result = await this.geminiOnce(key, live.model, {
        instructions: `${instructions}\nThis is a test in the owner's dashboard, not a phone call. Do not claim that any tool ran or that a booking, call or message was completed.`,
        text: voicePromptData('Sandbox caller scenario', {
          liveCall: false,
          text: scenario,
        }),
        maxTokens: Math.max(maxTokens, 256),
      });
      if (!result.transcript || !result.usage)
        throw this.failure(
          'VOICE_REALTIME_TEST_FAILED',
          'Noxtill voice did not return a completed answer.',
        );
      const { cost, usage } = await this.recordGemini({
        businessId,
        versionId,
        model: live.model,
        kind: 'sandbox',
        usage: result.usage,
      });
      if (cost === null)
        throw this.failure(
          'VOICE_REALTIME_TEST_FAILED',
          'Noxtill voice did not return priced usage for this test.',
        );
      return {
        content: [
          { type: 'text' as const, text: result.transcript.slice(0, 2000) },
        ],
        inputTokens: usage.input_tokens,
        outputTokens: usage.output_tokens,
      };
    }
    const ws = this.socket(key);
    return new Promise<{
      content: { type: 'text'; text: string }[];
      inputTokens: number;
      outputTokens: number;
    }>((resolve, reject) => {
      let settled = false;
      let text = '';
      const finish = (error?: AppException) => {
        if (settled) return false;
        settled = true;
        clearTimeout(timer);
        ws.close();
        if (error) reject(error);
        return true;
      };
      const timer = setTimeout(
        () =>
          finish(
            this.failure(
              'VOICE_REALTIME_TEST_TIMEOUT',
              'Noxtill voice did not finish the test in time.',
            ),
          ),
        15000,
      );
      ws.on('open', () =>
        ws.send(
          JSON.stringify({
            type: 'session.update',
            session: {
              type: 'realtime',
              output_modalities: ['text'],
              instructions: `${instructions}\nThis is a text-only sandbox. Do not claim that any tool ran or that a booking, call or message was completed.`,
              max_output_tokens: maxTokens,
              tools: [],
              tool_choice: 'none',
            },
          }),
        ),
      );
      ws.on('message', (raw) => {
        void (async () => {
          if (settled) return;
          const event = JSON.parse(decodeVoiceSocketMessage(raw)) as {
            type: string;
            delta?: string;
            error?: { code?: string };
            response?: {
              id: string;
              status?: string;
              usage?: Parameters<typeof realtimeCostEstimate>[1];
            };
          };
          if (event.type === 'session.updated') {
            ws.send(
              JSON.stringify({
                type: 'conversation.item.create',
                item: {
                  type: 'message',
                  role: 'user',
                  content: [
                    {
                      type: 'input_text',
                      text: voicePromptData('Sandbox caller scenario', {
                        liveCall: false,
                        text: scenario,
                      }),
                    },
                  ],
                },
              }),
            );
            ws.send(JSON.stringify({ type: 'response.create' }));
          } else if (event.type === 'response.output_text.delta')
            text += event.delta ?? '';
          else if (event.type === 'error') {
            const quota = [
              'insufficient_quota',
              'billing_hard_limit_reached',
            ].includes(event.error?.code ?? '');
            finish(
              this.failure(
                quota
                  ? 'AI_CREDIT_BALANCE_TOO_LOW'
                  : 'VOICE_REALTIME_TEST_FAILED',
                quota
                  ? 'Noxtill voice is out of credit for this test.'
                  : 'Noxtill voice could not run this test just now.',
              ),
            );
          } else if (event.type === 'response.done' && event.response) {
            const result = event.response;
            const measured = result.usage;
            if (!measured || result.status !== 'completed' || !text.trim()) {
              finish(
                this.failure(
                  'VOICE_REALTIME_TEST_FAILED',
                  'Noxtill voice did not return a completed answer.',
                ),
              );
              return;
            }
            const inputTokens = measured.input_tokens ?? 0;
            const outputTokens = measured.output_tokens ?? 0;
            // This session is text-only, so missing audio detail is known to mean zero audio.
            const cost = realtimeCostEstimate('gpt-realtime', {
              ...measured,
              input_token_details: {
                audio_tokens: 0,
                text_tokens: inputTokens,
              },
              output_token_details: {
                audio_tokens: 0,
                text_tokens: outputTokens,
              },
            })!;
            await this.prisma.$transaction(async (tx) => {
              const existing = await tx.voiceUsageRecord.findUnique({
                where: {
                  businessId_eventKey: {
                    businessId,
                    eventKey: `openai:sandbox:${result.id}`,
                  },
                },
              });
              if (existing) return;
              await tx.voiceUsageRecord.create({
                data: {
                  businessId,
                  eventKey: `openai:sandbox:${result.id}`,
                  provider: 'openai',
                  unit: 'sandbox_text_tokens',
                  quantity: inputTokens + outputTokens,
                  cost,
                  currency: 'USD',
                  state: 'estimated',
                  evidence: {
                    model: 'gpt-realtime',
                    voiceAgentVersionId: versionId,
                    usage: measured,
                    costBasis: 'uncached_text_list_price_estimate',
                    liveCallVerified: false,
                  },
                },
              });
              await tx.aiCallLog.create({
                data: {
                  businessId,
                  kind: 'voice_realtime',
                  voiceAgentVersionId: versionId,
                  inputTokens,
                  outputTokens,
                  estimatedCostUsd: cost,
                },
              });
            });
            if (finish())
              resolve({
                content: [{ type: 'text', text: text.trim().slice(0, 2000) }],
                inputTokens,
                outputTokens,
              });
          }
        })().catch(() =>
          finish(
            this.failure(
              'VOICE_REALTIME_TEST_FAILED',
              'The realtime sandbox test could not be completed.',
            ),
          ),
        );
      });
      ws.on('error', () =>
        finish(
          this.failure(
            'VOICE_REALTIME_TEST_UNAVAILABLE',
            'Noxtill voice could not be reached.',
          ),
        ),
      );
      ws.on('close', () => {
        if (!settled)
          finish(
            this.failure(
              'VOICE_REALTIME_TEST_DISCONNECTED',
              'Noxtill voice disconnected before finishing the test.',
            ),
          );
      });
    });
  }

  /** Generates a short, explicitly requested Realtime audio sample without placing a call. */
  async previewVoice(
    businessId: string,
    actorUserId: string,
    versionId: string,
    voice: string,
    monthlyBudgetUsd?: number | null,
  ) {
    if (!(VOICE_REALTIME_VOICES as readonly string[]).includes(voice))
      throw this.failure(
        'VOICE_REALTIME_VOICE_INVALID',
        'Choose a supported live voice.',
      );
    await this.ai.checkGuardrails(businessId, 'voice_entry');
    const live = this.live();
    if (!live)
      throw this.failure(
        'VOICE_REALTIME_NOT_CONFIGURED',
        'Noxtill voice is not set up on this server.',
      );
    const key = live.key;
    const spend = await voiceSpendState(this.prisma, businessId);
    const usage = await this.prisma.aiCallLog.aggregate({
      where: {
        businessId,
        voiceAgentVersionId: versionId,
        createdAt: { gte: spend.periodStart },
      },
      _sum: { estimatedCostUsd: true },
    });
    if (
      spend.reached ||
      (monthlyBudgetUsd != null &&
        Number(usage._sum.estimatedCostUsd ?? 0) >= monthlyBudgetUsd)
    )
      throw this.failure(
        'VOICE_AI_VERSION_BUDGET_REACHED',
        'The configured voice spending budget has been reached.',
      );

    if (live.provider === 'gemini') {
      const result = await this.geminiOnce(key, live.model, {
        instructions:
          'Speak the supplied short sample sentence naturally and clearly. Do not add words.',
        text: 'Say exactly: Hello, this is a short sample of the selected Noxtill assistant voice. How may I help you today?',
        voice,
        maxTokens: 512,
      });
      const audio = Buffer.concat(result.audio);
      if (!audio.length || !result.usage)
        throw this.failure(
          'VOICE_REALTIME_PREVIEW_UNVERIFIED',
          'Noxtill voice did not return completed audio; the preview was not returned.',
        );
      const { cost, usage } = await this.recordGemini({
        businessId,
        versionId,
        actorUserId,
        model: live.model,
        kind: 'voice-preview',
        usage: result.usage,
        voice,
      });
      if (cost === null)
        throw this.failure(
          'VOICE_REALTIME_PREVIEW_UNVERIFIED',
          'Noxtill voice did not return priced usage; the preview was not returned.',
        );
      return {
        audioBase64: audio.toString('base64'),
        voice,
        sampleRate: 24000 as const,
        inputTokens: usage.input_tokens,
        outputTokens: usage.output_tokens,
        estimatedCostUsd: cost,
      };
    }

    const ws = this.socket(key);
    return new Promise<{
      audioBase64: string;
      voice: string;
      sampleRate: 24000;
      inputTokens: number;
      outputTokens: number;
      estimatedCostUsd: number;
    }>((resolve, reject) => {
      let settled = false;
      let audioBytes = 0;
      const audio: string[] = [];
      const finish = (error?: AppException) => {
        if (settled) return false;
        settled = true;
        clearTimeout(timer);
        ws.close();
        if (error) reject(error);
        return true;
      };
      const timer = setTimeout(
        () =>
          finish(
            this.failure(
              'VOICE_REALTIME_PREVIEW_TIMEOUT',
              'Noxtill voice did not finish the voice preview in time.',
            ),
          ),
        15000,
      );
      ws.on('open', () =>
        ws.send(
          JSON.stringify({
            type: 'session.update',
            session: {
              type: 'realtime',
              output_modalities: ['audio'],
              voice,
              instructions:
                'Speak the supplied short sample sentence naturally and clearly. Do not add words.',
              max_output_tokens: 96,
              tools: [],
              tool_choice: 'none',
            },
          }),
        ),
      );
      ws.on('message', (raw) => {
        void (async () => {
          if (settled) return;
          const event = JSON.parse(decodeVoiceSocketMessage(raw)) as {
            type: string;
            delta?: string;
            error?: { code?: string };
            response?: {
              id: string;
              status?: string;
              usage?: Parameters<typeof realtimeCostEstimate>[1];
            };
          };
          if (event.type === 'session.updated') {
            ws.send(
              JSON.stringify({
                type: 'conversation.item.create',
                item: {
                  type: 'message',
                  role: 'user',
                  content: [
                    {
                      type: 'input_text',
                      text: 'Say exactly: Hello, this is a short sample of the selected Noxtill assistant voice. How may I help you today?',
                    },
                  ],
                },
              }),
            );
            ws.send(JSON.stringify({ type: 'response.create' }));
          } else if (event.type === 'response.output_audio.delta') {
            const delta = event.delta ?? '';
            const byteLength = Buffer.from(delta, 'base64').length;
            audioBytes += byteLength;
            if (audioBytes > 768 * 1024) {
              finish(
                this.failure(
                  'VOICE_REALTIME_PREVIEW_TOO_LARGE',
                  'The generated voice preview exceeded its size limit.',
                ),
              );
              return;
            }
            audio.push(delta);
          } else if (event.type === 'error') {
            const quota = [
              'insufficient_quota',
              'billing_hard_limit_reached',
            ].includes(event.error?.code ?? '');
            finish(
              this.failure(
                quota
                  ? 'AI_CREDIT_BALANCE_TOO_LOW'
                  : 'VOICE_REALTIME_PREVIEW_FAILED',
                quota
                  ? 'Noxtill voice is out of credit for the voice preview.'
                  : 'Noxtill voice could not make this voice preview.',
              ),
            );
          } else if (event.type === 'response.done' && event.response) {
            const result = event.response;
            const measured = result.usage;
            const inputTokens = measured?.input_tokens;
            const outputTokens = measured?.output_tokens;
            const cost = measured
              ? realtimeCostEstimate('gpt-realtime', measured)
              : null;
            if (
              result.status !== 'completed' ||
              !audioBytes ||
              !Number.isFinite(inputTokens) ||
              !Number.isFinite(outputTokens) ||
              cost === null
            ) {
              finish(
                this.failure(
                  'VOICE_REALTIME_PREVIEW_UNVERIFIED',
                  'Noxtill voice did not return completed audio and priced usage; the preview was not returned.',
                ),
              );
              return;
            }
            await this.prisma.$transaction(async (tx) => {
              const eventKey = `openai:voice-preview:${result.id}`;
              const existing = await tx.voiceUsageRecord.findUnique({
                where: { businessId_eventKey: { businessId, eventKey } },
              });
              if (existing) return;
              await tx.voiceUsageRecord.create({
                data: {
                  businessId,
                  eventKey,
                  provider: 'openai',
                  unit: 'realtime_voice_preview_tokens',
                  quantity: Number(inputTokens) + Number(outputTokens),
                  cost,
                  currency: 'USD',
                  state: 'estimated',
                  evidence: {
                    model: 'gpt-realtime',
                    voiceAgentVersionId: versionId,
                    voice,
                    usage: measured,
                    costBasis: 'uncached_realtime_list_price_estimate',
                    liveCallVerified: false,
                    audioStored: false,
                  },
                },
              });
              await tx.aiCallLog.create({
                data: {
                  businessId,
                  kind: 'voice_realtime_voice_preview',
                  voiceAgentVersionId: versionId,
                  inputTokens: Number(inputTokens),
                  outputTokens: Number(outputTokens),
                  estimatedCostUsd: cost,
                },
              });
              await tx.auditLog.create({
                data: {
                  businessId,
                  actorUserId,
                  action: 'voice.ai_agent_voice_previewed',
                  entity: 'VoiceAiAgentVersion',
                  entityId: versionId,
                  after: {
                    model: 'gpt-realtime',
                    voice,
                    inputTokens: Number(inputTokens),
                    outputTokens: Number(outputTokens),
                    estimatedCostUsd: cost,
                  },
                },
              });
            });
            if (finish())
              resolve({
                audioBase64: audio.join(''),
                voice,
                sampleRate: 24000,
                inputTokens: Number(inputTokens),
                outputTokens: Number(outputTokens),
                estimatedCostUsd: cost,
              });
          }
        })().catch(() =>
          finish(
            this.failure(
              'VOICE_REALTIME_PREVIEW_FAILED',
              'The voice preview failed before usage could be verified.',
            ),
          ),
        );
      });
      ws.on('error', () =>
        finish(
          this.failure(
            'VOICE_REALTIME_PREVIEW_UNAVAILABLE',
            'Noxtill voice could not be reached for the voice preview.',
          ),
        ),
      );
      ws.on('close', () => {
        if (!settled)
          finish(
            this.failure(
              'VOICE_REALTIME_PREVIEW_DISCONNECTED',
              'Noxtill voice disconnected before completing the voice preview.',
            ),
          );
      });
    });
  }

  private failure(code: string, message: string) {
    return new AppException(code, message, HttpStatus.SERVICE_UNAVAILABLE);
  }
}
