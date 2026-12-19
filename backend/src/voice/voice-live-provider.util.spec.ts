import { ConfigService } from '@nestjs/config';
import {
  geminiLiveCostEstimate,
  geminiUsageToRealtime,
  geminiVoiceFor,
  providerForModel,
  resolveVoiceLive,
  voiceLiveApiKey,
} from './voice-live-provider.util';

const config = (values: Record<string, string>) => new ConfigService(values);

describe('live voice engine choice', () => {
  it('uses Gemini 3.8 Live when the Gemini key is set, even beside an OpenAI key', () => {
    expect(
      resolveVoiceLive(config({ GEMINI_API_KEY: 'g', OPENAI_API_KEY: 'o' })),
    ).toEqual({ provider: 'gemini', model: 'gemini-3.8-live' });
  });

  it('takes the model from GEMINI_LIVE_MODEL', () => {
    expect(
      resolveVoiceLive(
        config({
          GEMINI_API_KEY: 'g',
          GEMINI_LIVE_MODEL: 'gemini-3.1-flash-live-preview',
        }),
      )?.model,
    ).toBe('gemini-3.1-flash-live-preview');
  });

  it('falls back to OpenAI Realtime when only its key is set, or when forced', () => {
    expect(resolveVoiceLive(config({ OPENAI_API_KEY: 'o' }))).toEqual({
      provider: 'openai',
      model: 'gpt-realtime-2.1',
    });
    expect(
      resolveVoiceLive(
        config({
          GEMINI_API_KEY: 'g',
          OPENAI_API_KEY: 'o',
          VOICE_LIVE_PROVIDER: 'openai',
        }),
      )?.provider,
    ).toBe('openai');
  });

  it('returns null when no engine has a key, and never borrows the other key', () => {
    expect(resolveVoiceLive(config({}))).toBeNull();
    expect(
      resolveVoiceLive(
        config({ OPENAI_API_KEY: 'o', VOICE_LIVE_PROVIDER: 'gemini' }),
      ),
    ).toBeNull();
    expect(
      voiceLiveApiKey(config({ OPENAI_API_KEY: 'o' }), 'gemini-3.8-live'),
    ).toBeUndefined();
  });

  it('tells the engine from the stored model name', () => {
    expect(providerForModel('gemini-3.8-live')).toBe('gemini');
    expect(providerForModel('gpt-realtime')).toBe('openai');
  });

  it('keeps a voice Gemini knows and maps any other to the default', () => {
    expect(geminiVoiceFor('puck')).toBe('Puck');
    expect(geminiVoiceFor('marin')).toBe('Kore');
    expect(geminiVoiceFor('marin', 'Aoede')).toBe('Aoede');
  });
});

describe('Gemini live usage and cost', () => {
  const usage = geminiUsageToRealtime({
    promptTokenCount: 1200,
    responseTokenCount: 500,
    thoughtsTokenCount: 20,
    promptTokensDetails: [
      { modality: 'AUDIO', tokenCount: 1000 },
      { modality: 'TEXT', tokenCount: 200 },
    ],
    responseTokensDetails: [{ modality: 'AUDIO', tokenCount: 500 }],
  });

  it('splits audio and text and bills thinking as output text', () => {
    expect(usage).toEqual({
      input_tokens: 1200,
      output_tokens: 520,
      input_token_details: { audio_tokens: 1000, text_tokens: 200 },
      output_token_details: { audio_tokens: 500, text_tokens: 20 },
    });
  });

  it('prices the known live models and leaves others unpriced', () => {
    const expected = (1000 * 3 + 200 * 0.75 + 500 * 12 + 20 * 4.5) / 1_000_000;
    expect(geminiLiveCostEstimate('gemini-3.8-live', usage)).toBeCloseTo(
      expected,
      12,
    );
    expect(geminiLiveCostEstimate('gemini-9-live', usage)).toBeNull();
  });
});
