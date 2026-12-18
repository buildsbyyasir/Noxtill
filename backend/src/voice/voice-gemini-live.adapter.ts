import { EventEmitter } from 'events';
import { randomUUID } from 'crypto';
import WebSocket from 'ws';
import { decodeVoiceSocketMessage } from './voice-realtime.protocol';
import {
  Pcm24kToMulaw8k,
  mulawBase64ToPcm16Base64,
} from './voice-audio-codec.util';
import {
  GeminiUsageMetadata,
  geminiUsageToRealtime,
  geminiVoiceFor,
} from './voice-live-provider.util';

export const GEMINI_LIVE_URL =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

type RealtimeTool = {
  name: string;
  description?: string;
  parameters?: {
    properties?: Record<string, { type?: string; description?: string }>;
    required?: readonly string[];
  };
};

type ClientEvent = {
  type?: string;
  audio?: unknown;
  session?: {
    instructions?: string;
    max_output_tokens?: number;
    tools?: RealtimeTool[];
    audio?: { output?: { voice?: string } };
  };
  item?: {
    type?: string;
    call_id?: string;
    output?: unknown;
    content?: { text?: string }[];
  };
};

type ServerMessage = {
  setupComplete?: unknown;
  usageMetadata?: GeminiUsageMetadata;
  voiceActivity?: unknown;
  serverContent?: {
    interrupted?: boolean;
    turnComplete?: boolean;
    inputTranscription?: { text?: unknown };
    outputTranscription?: { text?: unknown };
    modelTurn?: { parts?: { inlineData?: { data?: unknown } }[] };
  };
  toolCall?: {
    functionCalls?: { id?: unknown; name?: unknown; args?: unknown }[];
  };
};

/** Realtime-style tool definitions as Gemini function declarations (blocking, so the model waits for the server's result). */
export function geminiFunctionDeclarations(tools: RealtimeTool[]) {
  return tools.map((tool) => {
    const properties = Object.entries(tool.parameters?.properties ?? {});
    return {
      name: tool.name,
      description: tool.description ?? '',
      behavior: 'BLOCKING',
      ...(properties.length
        ? {
            parameters: {
              type: 'OBJECT',
              properties: Object.fromEntries(
                properties.map(([key, value]) => [
                  key,
                  {
                    type: (value.type ?? 'string').toUpperCase(),
                    ...(value.description
                      ? { description: value.description }
                      : {}),
                  },
                ]),
              ),
              required: [...(tool.parameters?.required ?? [])],
            },
          }
        : {}),
    };
  });
}

/**
 * Speaks to the Gemini Live API but looks, to the call bridge, like the OpenAI Realtime socket it
 * already drives: it accepts the same client events and emits the same server events. Audio is
 * converted between the phone line's 8 kHz mu-law and Gemini's 16-bit PCM here.
 * The API key goes in a request header, never in the address, and is never logged.
 */
export class GeminiLiveSocket extends EventEmitter {
  private readonly ws: WebSocket;
  private readonly downsample = new Pcm24kToMulaw8k();
  private readonly toolNames = new Map<string, string>();
  private turnId: string | null = null;
  private turnAudio = false;
  private callerText = '';
  private assistantText = '';
  private committed = false;
  private usage: GeminiUsageMetadata | null = null;
  private pendingDone: string | null = null;

  constructor(
    apiKey: string,
    private readonly model: string,
    private readonly defaultVoice?: string,
    socketFactory?: (url: string, headers: Record<string, string>) => WebSocket,
  ) {
    super();
    const headers = { 'x-goog-api-key': apiKey };
    this.ws = socketFactory
      ? socketFactory(GEMINI_LIVE_URL, headers)
      : new WebSocket(GEMINI_LIVE_URL, {
          headers,
          maxPayload: 4 * 1024 * 1024,
          handshakeTimeout: 8000,
        });
    this.ws.on('open', () => this.emitEvent({ type: 'session.created' }));
    this.ws.on('message', (raw: WebSocket.RawData) => {
      try {
        this.onServerMessage(
          JSON.parse(decodeVoiceSocketMessage(raw)) as ServerMessage,
        );
      } catch {
        this.emitEvent({ type: 'error' });
      }
    });
    this.ws.on('error', (error) => this.emit('error', error));
    this.ws.on('close', (code: number) => {
      this.flushDone();
      this.emit('close', code);
    });
  }

  get readyState() {
    return this.ws.readyState;
  }

  get bufferedAmount() {
    return this.ws.bufferedAmount;
  }

  close() {
    this.ws.close();
  }

  /** Accepts one OpenAI Realtime client event (JSON) and sends its Gemini equivalent, if any. */
  send(raw: string) {
    const event = JSON.parse(raw) as ClientEvent;
    switch (event.type) {
      case 'session.update': {
        const session = event.session ?? {};
        const tools = geminiFunctionDeclarations(session.tools ?? []);
        this.sendGemini({
          setup: {
            model: `models/${this.model}`,
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: geminiVoiceFor(
                      session.audio?.output?.voice,
                      this.defaultVoice,
                    ),
                  },
                },
              },
              ...(session.max_output_tokens
                ? { maxOutputTokens: session.max_output_tokens }
                : {}),
            },
            systemInstruction: {
              parts: [{ text: session.instructions ?? '' }],
            },
            ...(tools.length
              ? { tools: [{ functionDeclarations: tools }] }
              : {}),
            realtimeInputConfig: {
              automaticActivityDetection: {
                disabled: false,
                prefixPaddingMs: 300,
                silenceDurationMs: 600,
              },
              activityHandling: 'START_OF_ACTIVITY_INTERRUPTS',
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
          },
        });
        break;
      }
      case 'input_audio_buffer.append':
        if (typeof event.audio !== 'string') break;
        this.sendGemini({
          realtimeInput: {
            audio: {
              data: mulawBase64ToPcm16Base64(event.audio),
              mimeType: 'audio/pcm;rate=8000',
            },
          },
        });
        break;
      case 'conversation.item.create': {
        const item = event.item ?? {};
        if (item.type === 'function_call_output') {
          const callId = String(item.call_id ?? '');
          let result: unknown = item.output;
          try {
            result = JSON.parse(String(item.output));
          } catch {
            // Keep the plain string.
          }
          this.sendGemini({
            toolResponse: {
              functionResponses: [
                {
                  id: callId,
                  name: this.toolNames.get(callId) ?? '',
                  response: { result },
                },
              ],
            },
          });
        } else if (item.type === 'message') {
          const text = (item.content ?? [])
            .map((part) => part.text ?? '')
            .join('\n')
            .trim();
          if (text) this.sendGemini({ realtimeInput: { text } });
        }
        break;
      }
      // Gemini answers on its own once the caller stops speaking and trims interrupted audio
      // itself, so response.create and conversation.item.truncate need nothing sent.
      default:
        break;
    }
  }

  private sendGemini(message: unknown) {
    if (this.ws.readyState === WebSocket.OPEN)
      this.ws.send(JSON.stringify(message));
  }

  private emitEvent(event: Record<string, unknown>) {
    this.emit('message', Buffer.from(JSON.stringify(event)));
  }

  private commit() {
    if (this.committed) return;
    this.committed = true;
    this.emitEvent({ type: 'input_audio_buffer.committed' });
  }

  private startTurn() {
    if (this.turnId) return;
    this.flushDone();
    this.commit();
    if (this.callerText.trim()) {
      this.emitEvent({
        type: 'conversation.item.input_audio_transcription.completed',
        transcript: this.callerText.trim(),
      });
    }
    this.callerText = '';
    this.turnId = `gl_${randomUUID().replace(/-/g, '')}`;
    this.turnAudio = false;
    this.assistantText = '';
    this.usage = null;
    this.downsample.reset();
    this.emitEvent({ type: 'response.created', response: { id: this.turnId } });
  }

  private endTurn() {
    const id = this.turnId;
    if (!id) return;
    if (this.turnAudio)
      this.emitEvent({ type: 'response.output_audio.done', item_id: id });
    if (this.assistantText.trim())
      this.emitEvent({
        type: 'response.output_audio_transcript.done',
        transcript: this.assistantText.trim(),
      });
    this.turnId = null;
    this.committed = false;
    this.pendingDone = id;
    if (this.usage) this.flushDone();
  }

  /** Reports a finished turn, with its usage once Gemini has sent it. */
  private flushDone() {
    if (!this.pendingDone) return;
    const id = this.pendingDone;
    this.pendingDone = null;
    this.emitEvent({
      type: 'response.done',
      response: {
        id,
        status: 'completed',
        ...(this.usage ? { usage: geminiUsageToRealtime(this.usage) } : {}),
      },
    });
    this.usage = null;
  }

  private onServerMessage(message: ServerMessage) {
    if (message.setupComplete) {
      this.emitEvent({ type: 'session.updated' });
      return;
    }
    if (message.usageMetadata) {
      this.usage = message.usageMetadata;
      if (this.pendingDone) this.flushDone();
    }
    const activity = JSON.stringify(message.voiceActivity ?? '');
    if (activity.includes('ACTIVITY_START'))
      this.emitEvent({ type: 'input_audio_buffer.speech_started' });
    else if (activity.includes('ACTIVITY_END')) this.commit();

    const content = message.serverContent;
    if (content) {
      if (content.interrupted) {
        this.emitEvent({ type: 'input_audio_buffer.speech_started' });
        this.endTurn();
      }
      if (typeof content.inputTranscription?.text === 'string')
        this.callerText += content.inputTranscription.text;
      for (const part of content.modelTurn?.parts ?? []) {
        const data = part?.inlineData?.data;
        if (typeof data !== 'string' || !data) continue;
        this.startTurn();
        const delta = this.downsample.push(data);
        if (!delta) continue;
        this.turnAudio = true;
        this.emitEvent({
          type: 'response.output_audio.delta',
          item_id: this.turnId,
          delta,
        });
      }
      if (typeof content.outputTranscription?.text === 'string') {
        this.startTurn();
        this.assistantText += content.outputTranscription.text;
      }
      if (content.turnComplete) this.endTurn();
    }
    for (const call of message.toolCall?.functionCalls ?? []) {
      if (typeof call?.name !== 'string') continue;
      this.startTurn();
      const id =
        typeof call.id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(call.id)
          ? call.id
          : `fc_${randomUUID().replace(/-/g, '')}`;
      this.toolNames.set(id, call.name);
      this.emitEvent({
        type: 'response.function_call_arguments.done',
        call_id: id,
        name: call.name,
        arguments: JSON.stringify(call.args ?? {}),
      });
    }
  }
}
