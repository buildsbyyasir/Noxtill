import { ConfigService } from '@nestjs/config';
import {
  DEFAULT_REALTIME_MODEL,
  realtimeVoiceApiKey,
  realtimeVoiceModel,
} from './voice-realtime.service';

describe('live-voice AI selection', () => {
  it('keeps OpenAI Realtime when no provider is chosen', () => {
    const config = new ConfigService({ OPENAI_API_KEY: 'openai-qa' });
    expect(realtimeVoiceModel(config)).toBe(DEFAULT_REALTIME_MODEL);
    expect(realtimeVoiceApiKey(config)).toBe('openai-qa');
  });

  it('uses Gemini Live and its own key when VOICE_AI_PROVIDER=gemini', () => {
    const config = new ConfigService({
      VOICE_AI_PROVIDER: 'gemini',
      OPENAI_API_KEY: 'openai-qa',
      GEMINI_API_KEY: 'gemini-qa',
    });
    expect(realtimeVoiceModel(config)).toBe('gemini-3.8-live');
    expect(realtimeVoiceApiKey(config)).toBe('gemini-qa');
  });

  it('honours GEMINI_LIVE_MODEL and reports a missing Gemini key', () => {
    const config = new ConfigService({
      VOICE_AI_PROVIDER: 'gemini',
      GEMINI_LIVE_MODEL: 'gemini-3.1-flash-live-preview',
      OPENAI_API_KEY: 'openai-qa',
    });
    expect(realtimeVoiceModel(config)).toBe('gemini-3.1-flash-live-preview');
    expect(realtimeVoiceApiKey(config)).toBeUndefined();
  });
});
