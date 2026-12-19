import type { ConfigService } from '@nestjs/config';

/**
 * Which live voice engine answers calls. Backend only: owners and callers only ever hear and see
 * "Noxtill". Gemini Live is the default when its key is set; the older OpenAI Realtime bridge
 * stays available as a fallback (VOICE_LIVE_PROVIDER=openai, or when only OPENAI_API_KEY is set).
 */
export type VoiceLiveProvider = 'gemini' | 'openai';

export const DEFAULT_GEMINI_LIVE_MODEL = 'gemini-3.8-live';
/** gpt-realtime is retired by OpenAI on 20 January 2027; 2.1 keeps its list price. */
export const DEFAULT_OPENAI_REALTIME_MODEL = 'gpt-realtime-2.1';

/** Voices the Gemini Live native-audio models accept. */
export const GEMINI_LIVE_VOICES = [
  'Kore',
  'Aoede',
  'Leda',
  'Zephyr',
  'Puck',
  'Charon',
  'Fenrir',
  'Orus',
] as const;
export const DEFAULT_GEMINI_LIVE_VOICE = 'Kore';

const KEY_ENV: Record<VoiceLiveProvider, string> = {
  gemini: 'GEMINI_API_KEY',
  openai: 'OPENAI_API_KEY',
};

export function providerForModel(model: string): VoiceLiveProvider {
  return model.toLowerCase().startsWith('gemini') ? 'gemini' : 'openai';
}

export function voiceLiveApiKey(
  config: ConfigService,
  model: string,
): string | undefined {
  return config.get<string>(KEY_ENV[providerForModel(model)]) || undefined;
}

/** The engine and model new live calls should use, or null when no engine has a key. */
export function resolveVoiceLive(
  config: ConfigService,
): { provider: VoiceLiveProvider; model: string } | null {
  const forced = config.get<string>('VOICE_LIVE_PROVIDER')?.toLowerCase();
  const order: VoiceLiveProvider[] =
    forced === 'openai'
      ? ['openai']
      : forced === 'gemini'
        ? ['gemini']
        : ['gemini', 'openai'];
  for (const provider of order) {
    if (!config.get<string>(KEY_ENV[provider])) continue;
    return {
      provider,
      model:
        provider === 'gemini'
          ? config.get<string>('GEMINI_LIVE_MODEL') || DEFAULT_GEMINI_LIVE_MODEL
          : config.get<string>('OPENAI_REALTIME_MODEL') ||
            DEFAULT_OPENAI_REALTIME_MODEL,
    };
  }
  return null;
}

/** The owner's chosen voice when Gemini knows it, otherwise the configured or default voice. */
export function geminiVoiceFor(
  voice: string | undefined,
  fallback?: string,
): string {
  const known = (name?: string) =>
    GEMINI_LIVE_VOICES.find((v) => v.toLowerCase() === name?.toLowerCase());
  return known(voice) ?? known(fallback) ?? DEFAULT_GEMINI_LIVE_VOICE;
}

type ModalityCount = { modality?: string; tokenCount?: number };
export type GeminiUsageMetadata = {
  promptTokenCount?: number;
  responseTokenCount?: number;
  thoughtsTokenCount?: number;
  toolUsePromptTokenCount?: number;
  totalTokenCount?: number;
  promptTokensDetails?: ModalityCount[];
  responseTokensDetails?: ModalityCount[];
};

function byModality(details: ModalityCount[] | undefined, total: number) {
  let audio = 0;
  let text = 0;
  for (const d of details ?? []) {
    const count = Number(d.tokenCount ?? 0);
    if (!Number.isFinite(count) || count < 0) continue;
    if (d.modality === 'AUDIO') audio += count;
    else text += count;
  }
  // Anything the breakdown leaves out is charged at the text rate.
  return { audio, text: Math.max(text, total - audio) };
}

/**
 * Gemini usage in the same shape the OpenAI bridge records, so metering and budgets work alike.
 * Thinking tokens are billed as output text.
 */
export function geminiUsageToRealtime(usage: GeminiUsageMetadata) {
  const promptTotal = Number(usage.promptTokenCount ?? 0);
  const responseTotal =
    Number(usage.responseTokenCount ?? 0) +
    Number(usage.thoughtsTokenCount ?? 0);
  const input = byModality(usage.promptTokensDetails, promptTotal);
  const output = byModality(
    usage.responseTokensDetails,
    Number(usage.responseTokenCount ?? 0),
  );
  output.text += Number(usage.thoughtsTokenCount ?? 0);
  return {
    input_tokens: promptTotal,
    output_tokens: responseTotal,
    input_token_details: { audio_tokens: input.audio, text_tokens: input.text },
    output_token_details: {
      audio_tokens: output.audio,
      text_tokens: output.text,
    },
  };
}

/**
 * Conservative list-price estimate per 1M tokens: audio in $3.00, text in $0.75, audio out $12.00,
 * text out $4.50 (about $0.005 a minute in and $0.018 a minute out). Google's pricing page lists
 * these rates for gemini-3.1-flash-live-preview; published listings give gemini-3.8-live the same.
 * Any other model stays unpriced rather than borrowing a tariff.
 */
export function geminiLiveCostEstimate(
  model: string,
  usage: ReturnType<typeof geminiUsageToRealtime>,
): number | null {
  if (!['gemini-3.8-live', 'gemini-3.1-flash-live-preview'].includes(model))
    return null;
  const i = usage.input_token_details;
  const o = usage.output_token_details;
  return (
    (i.audio_tokens * 3 +
      i.text_tokens * 0.75 +
      o.audio_tokens * 12 +
      o.text_tokens * 4.5) /
    1_000_000
  );
}
