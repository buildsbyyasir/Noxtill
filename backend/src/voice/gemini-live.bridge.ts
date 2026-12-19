/**
 * Gemini Live (BidiGenerateContent) adapter for the phone audio bridge.
 *
 * The gateway speaks the OpenAI Realtime event vocabulary internally (session.update,
 * input_audio_buffer.append, response.output_audio.delta, ...). This adapter translates that
 * vocabulary to Gemini Live messages and back, so tool calls, keypad confirmations, transfers,
 * transcripts and usage keep one code path whichever model answers the phone.
 *
 * Audio: phone streams are 8 kHz G.711 µ-law. Gemini takes 16-bit PCM (16 kHz native) and
 * returns 16-bit PCM at 24 kHz, so audio is transcoded and resampled here in both directions.
 */

export const GEMINI_LIVE_URL =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

export const DEFAULT_GEMINI_LIVE_MODEL = 'gemini-3.8-live';

/** Gemini Live models the phone bridge accepts. */
export const SUPPORTED_GEMINI_LIVE_MODELS = new Set([
  'gemini-3.8-live',
  'gemini-3.1-flash-live-preview',
  'gemini-2.5-flash-native-audio-preview-12-2025',
]);

export function isGeminiLiveModel(model: string): boolean {
  return model.startsWith('gemini-');
}

// ---------------------------------------------------------------------------------------------
// G.711 µ-law <-> 16-bit linear PCM

const ULAW_BIAS = 0x84;
const ULAW_CLIP = 32635;

export function ulawToLinear(byte: number): number {
  const u = ~byte & 0xff;
  const sign = u & 0x80;
  const exponent = (u >> 4) & 0x07;
  const mantissa = u & 0x0f;
  const sample = (((mantissa << 3) + ULAW_BIAS) << exponent) - ULAW_BIAS;
  return sign ? -sample : sample;
}

export function linearToUlaw(sample: number): number {
  let s = Math.max(-32768, Math.min(32767, Math.round(sample)));
  const sign = s < 0 ? 0x80 : 0;
  if (sign) s = -s;
  if (s > ULAW_CLIP) s = ULAW_CLIP;
  s += ULAW_BIAS;
  let exponent = 7;
  for (let mask = 0x4000; (s & mask) === 0 && exponent > 0; mask >>= 1)
    exponent--;
  const mantissa = (s >> (exponent + 3)) & 0x0f;
  return ~(sign | (exponent << 4) | mantissa) & 0xff;
}

/** 8 kHz µ-law (base64) -> 16 kHz 16-bit little-endian PCM (base64), linear interpolation. */
export class UlawUpsampler {
  private previous: number | null = null;

  convert(base64: string): string {
    const ulaw = Buffer.from(base64, 'base64');
    const out = Buffer.alloc(ulaw.length * 4);
    let offset = 0;
    for (const byte of ulaw) {
      const sample = ulawToLinear(byte);
      const before = this.previous ?? sample;
      out.writeInt16LE(Math.round((before + sample) / 2), offset);
      out.writeInt16LE(sample, offset + 2);
      offset += 4;
      this.previous = sample;
    }
    return out.toString('base64');
  }
}

/** 24 kHz 16-bit little-endian PCM (base64) -> 8 kHz µ-law (base64), 3-sample average. */
export class Pcm24kDownsampler {
  private carry = Buffer.alloc(0);

  convert(base64: string): string {
    const pcm = Buffer.concat([this.carry, Buffer.from(base64, 'base64')]);
    const frames = Math.floor(pcm.length / 6); // three 16-bit samples per output sample
    const out = Buffer.alloc(frames);
    for (let i = 0; i < frames; i++) {
      const at = i * 6;
      const average =
        (pcm.readInt16LE(at) +
          pcm.readInt16LE(at + 2) +
          pcm.readInt16LE(at + 4)) /
        3;
      out[i] = linearToUlaw(average);
    }
    this.carry = Buffer.from(pcm.subarray(frames * 6));
    return out.toString('base64');
  }

  reset() {
    this.carry = Buffer.alloc(0);
  }
}

// ---------------------------------------------------------------------------------------------
// Event translation

type Json = Record<string, unknown>;

type OpenAiTool = {
  name?: unknown;
  description?: unknown;
  parameters?: { properties?: Record<string, unknown>; required?: unknown };
};

type GeminiUsage = {
  promptTokenCount?: number;
  responseTokenCount?: number;
  totalTokenCount?: number;
};

const SAFE_TOOL_ID = /^[A-Za-z0-9_-]{1,100}$/;

function functionDeclarations(tools: unknown): Json[] {
  if (!Array.isArray(tools)) return [];
  return (tools as OpenAiTool[])
    .filter((tool) => typeof tool.name === 'string')
    .map((tool) => {
      const properties = tool.parameters?.properties ?? {};
      const declaration: Json = {
        name: tool.name,
        description:
          typeof tool.description === 'string' ? tool.description : '',
      };
      // Gemini takes an OpenAPI-style subset: no additionalProperties, and no parameters at all
      // for a tool without arguments.
      if (Object.keys(properties).length)
        declaration.parameters = {
          type: 'OBJECT',
          properties: Object.fromEntries(
            Object.entries(properties).map(([key, value]) => [
              key,
              {
                ...(value as Json),
                type: (typeof (value as Json).type === 'string'
                  ? ((value as Json).type as string)
                  : 'string'
                ).toUpperCase(),
              },
            ]),
          ),
          required: Array.isArray(tool.parameters?.required)
            ? tool.parameters.required
            : [],
        };
      return declaration;
    });
}

export class GeminiLiveBridge {
  private readonly upsampler = new UlawUpsampler();
  private readonly downsampler = new Pcm24kDownsampler();
  private readonly calls = new Map<string, { id: string; name: string }>();
  private turnCount = 0;
  private callCount = 0;
  private turnId: string | null = null;
  private userCommitted = false;
  private inputText = '';
  private outputText = '';
  private usage: GeminiUsage | null = null;

  constructor(
    private readonly model: string,
    private readonly voice?: string,
  ) {}

  /** Translate one gateway (OpenAI-vocabulary) command into zero or more Gemini messages. */
  toGemini(event: Json): Json[] {
    switch (event.type) {
      case 'session.update': {
        const session = (event.session ?? {}) as Json;
        const declarations = functionDeclarations(session.tools);
        const generationConfig: Json = { responseModalities: ['AUDIO'] };
        if (this.voice)
          generationConfig.speechConfig = {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: this.voice } },
          };
        const setup: Json = {
          model: `models/${this.model}`,
          generationConfig,
          systemInstruction: {
            parts: [
              {
                text:
                  typeof session.instructions === 'string'
                    ? session.instructions
                    : '',
              },
            ],
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        };
        if (declarations.length)
          setup.tools = [{ functionDeclarations: declarations }];
        return [{ setup }];
      }
      case 'input_audio_buffer.append':
        if (typeof event.audio !== 'string') return [];
        return [
          {
            realtimeInput: {
              audio: {
                data: this.upsampler.convert(event.audio),
                mimeType: 'audio/pcm;rate=16000',
              },
            },
          },
        ];
      case 'conversation.item.create': {
        const item = (event.item ?? {}) as Json;
        if (item.type === 'function_call_output') {
          const call = this.calls.get(String(item.call_id));
          if (!call) return [];
          this.calls.delete(String(item.call_id));
          let output: unknown = item.output;
          try {
            output = JSON.parse(String(item.output));
          } catch {
            // keep the raw string
          }
          return [
            {
              toolResponse: {
                functionResponses: [
                  { id: call.id, name: call.name, response: { output } },
                ],
              },
            },
          ];
        }
        const content = Array.isArray(item.content)
          ? (item.content as Json[])
          : [];
        const text = content
          .map((part) => (typeof part.text === 'string' ? part.text : ''))
          .join('\n')
          .trim();
        return text ? [{ realtimeInput: { text } }] : [];
      }
      default:
        // response.create and conversation.item.truncate have no Gemini equivalent: Gemini
        // answers on its own voice-activity detection and cuts its own audio on barge-in.
        return [];
    }
  }

  /** Translate one Gemini server message into gateway (OpenAI-vocabulary) events. */
  fromGemini(message: Json): Json[] {
    const events: Json[] = [];
    if (message.usageMetadata && typeof message.usageMetadata === 'object')
      this.usage = message.usageMetadata;
    if (message.setupComplete !== undefined)
      events.push({ type: 'session.updated' });

    const toolCall = message.toolCall as
      | { functionCalls?: { id?: unknown; name?: unknown; args?: unknown }[] }
      | undefined;
    for (const call of toolCall?.functionCalls ?? []) {
      if (typeof call.name !== 'string') continue;
      const original = typeof call.id === 'string' ? call.id : '';
      const id = SAFE_TOOL_ID.test(original)
        ? original
        : `gemini-call-${++this.callCount}`;
      this.calls.set(id, { id: original, name: call.name });
      events.push({
        type: 'response.function_call_arguments.done',
        call_id: id,
        name: call.name,
        arguments: JSON.stringify(
          call.args && typeof call.args === 'object' ? call.args : {},
        ),
      });
    }

    const content = message.serverContent as
      | {
          modelTurn?: {
            parts?: { inlineData?: { data?: unknown; mimeType?: unknown } }[];
          };
          interrupted?: boolean;
          turnComplete?: boolean;
          inputTranscription?: { text?: unknown };
          outputTranscription?: { text?: unknown };
        }
      | undefined;
    if (!content) return events;

    if (typeof content.inputTranscription?.text === 'string') {
      this.inputText += content.inputTranscription.text;
      if (!this.turnId && !this.userCommitted) {
        this.userCommitted = true;
        events.push({ type: 'input_audio_buffer.committed' });
      }
    }
    if (content.interrupted) {
      events.push({ type: 'input_audio_buffer.speech_started' });
      this.endTurn(events);
    }
    for (const part of content.modelTurn?.parts ?? []) {
      const data = part.inlineData?.data;
      if (typeof data !== 'string' || !data) continue;
      if (
        typeof part.inlineData?.mimeType === 'string' &&
        !part.inlineData.mimeType.startsWith('audio/pcm')
      )
        continue;
      this.startTurn(events);
      const delta = this.downsampler.convert(data);
      if (delta)
        events.push({
          type: 'response.output_audio.delta',
          item_id: this.turnId,
          delta,
        });
    }
    if (typeof content.outputTranscription?.text === 'string')
      this.outputText += content.outputTranscription.text;
    if (content.turnComplete) this.endTurn(events);
    return events;
  }

  private startTurn(events: Json[]) {
    if (this.turnId) return;
    this.turnId = `gemini-turn-${++this.turnCount}`;
    if (!this.userCommitted)
      events.push({ type: 'input_audio_buffer.committed' });
    if (this.inputText.trim())
      events.push({
        type: 'conversation.item.input_audio_transcription.completed',
        transcript: this.inputText.trim(),
      });
    this.inputText = '';
    this.userCommitted = false;
    events.push({ type: 'response.created', response: { id: this.turnId } });
  }

  private endTurn(events: Json[]) {
    if (!this.turnId) return;
    const id = this.turnId;
    this.turnId = null;
    this.downsampler.reset();
    events.push({ type: 'response.output_audio.done', item_id: id });
    if (this.outputText.trim())
      events.push({
        type: 'response.output_audio_transcript.done',
        transcript: this.outputText.trim(),
      });
    this.outputText = '';
    const usage = this.usage;
    this.usage = null;
    events.push({
      type: 'response.done',
      response: {
        id,
        ...(usage
          ? {
              usage: {
                input_tokens: Number(usage.promptTokenCount ?? 0),
                output_tokens: Number(usage.responseTokenCount ?? 0),
                total_tokens: Number(usage.totalTokenCount ?? 0),
              },
            }
          : {}),
      },
    });
  }
}
