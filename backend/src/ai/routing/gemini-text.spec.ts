import axios from 'axios';
import { ConfigService } from '@nestjs/config';
import { collectAnthropicStream } from '../anthropic-stream.util';
import { AiRouterService, isAiNotConfiguredError } from './ai-router.service';
import {
  GEMINI_TEXT_TIERS,
  PRICES,
  TIERS,
  isTextAiConfigured,
  routeConfig,
  textProviderOverride,
} from './ai-routing.config';
import {
  GEMINI_SIGNATURE_PLACEHOLDER,
  fromGeminiResponse,
  toGeminiRequest,
} from './providers/google.provider';

jest.mock('axios');
// eslint-disable-next-line @typescript-eslint/unbound-method -- jest mock, never called unbound
const post = jest.mocked(axios).post;

const geminiOk = (parts: Record<string, unknown>[], finishReason = 'STOP') => ({
  data: {
    candidates: [{ content: { parts }, finishReason }],
    usageMetadata: {
      promptTokenCount: 20,
      candidatesTokenCount: 5,
      thoughtsTokenCount: 3,
    },
  },
});

function router(env: Record<string, string>) {
  return new AiRouterService({
    get: (k: string) => env[k],
  } as unknown as ConfigService);
}
const GEMINI_ONLY = { GEMINI_API_KEY: 'g', AI_TEXT_PROVIDER: 'gemini' };
const params = { messages: [{ role: 'user' as const, content: 'hi' }] };

describe('AI_TEXT_PROVIDER=gemini (testing switch)', () => {
  beforeEach(() => post.mockReset());

  it('reads the switch case-insensitively and ignores anything else', () => {
    expect(textProviderOverride(' Gemini ')).toBe('gemini');
    expect(textProviderOverride('openai')).toBeNull();
    expect(textProviderOverride(undefined)).toBeNull();
  });

  it('leaves the normal tiers alone when unset, and never changes vision', () => {
    expect(routeConfig('easy', null)).toBe(TIERS.easy);
    expect(routeConfig('hard', 'gemini')).toBe(GEMINI_TEXT_TIERS.hard);
    expect(routeConfig('vision', 'gemini').primary.provider).toBe('google');
  });

  it('Gemini tiers keep the normal primary as the fallback, on another provider, with a price', () => {
    for (const tier of ['easy', 'medium', 'hard'] as const) {
      const g = GEMINI_TEXT_TIERS[tier];
      expect(g.primary.provider).toBe('google');
      expect(g.fallback).toEqual(TIERS[tier].primary);
      expect(g.fallback.provider).not.toBe(g.primary.provider);
      expect(g.timeoutMs).toBe(TIERS[tier].timeoutMs);
      expect(PRICES[g.primary.model]).toBeDefined();
    }
  });

  it('without the switch a Gemini-only server still has no text AI', async () => {
    const r = router({ GEMINI_API_KEY: 'g' });
    expect(r.isConfigured('assistant_chat')).toBe(false);
    const err = await r.run('assistant_chat', params).catch((e: unknown) => e);
    expect(isAiNotConfiguredError(err)).toBe(true);
    expect(post).not.toHaveBeenCalled();
  });

  it('with the switch every text tier answers from Gemini on the Gemini key alone', async () => {
    const r = router(GEMINI_ONLY);
    for (const kind of ['review_reply', 'inbox_summary', 'assistant_chat']) {
      expect(r.isConfigured(kind)).toBe(true);
      post.mockResolvedValueOnce(geminiOk([{ text: 'ok' }]));
      const res = await r.run(kind, params);
      expect(res.meta.provider).toBe('google');
      expect(res.meta.usedFallback).toBe(false);
      expect(res.content[0].text).toBe('ok');
      // Thinking tokens are billed as output, so cost logging counts them.
      expect(res.outputTokens).toBe(8);
    }
    const [url, , opts] = post.mock.calls[0];
    expect(url).toContain('generativelanguage.googleapis.com');
    expect(
      (opts as { headers: Record<string, string> }).headers['x-goog-api-key'],
    ).toBe('g');
  });

  it('falls back to the normal primary once its key is added', async () => {
    post.mockRejectedValueOnce(new Error('429 quota')).mockResolvedValueOnce({
      data: {
        content: [{ type: 'text', text: 'from claude' }],
        stop_reason: 'end_turn',
        usage: { input_tokens: 1, output_tokens: 1 },
      },
    });
    const res = await router({ ...GEMINI_ONLY, ANTHROPIC_API_KEY: 'a' }).run(
      'assistant_chat',
      params,
    );
    expect(res.meta.usedFallback).toBe(true);
    expect(res.meta.provider).toBe('anthropic');
  });

  it('streamed assistant turn replays a Gemini tool call as Anthropic SSE', async () => {
    post.mockResolvedValueOnce(
      geminiOk([
        {
          functionCall: { name: 'get_sales', args: { days: 7 } },
          thoughtSignature: 'sig',
        },
      ]),
    );
    const { stream, meta } = await router(GEMINI_ONLY).stream(
      'assistant_chat',
      {
        ...params,
        tools: [
          {
            name: 'get_sales',
            description: 'Sales',
            input_schema: { type: 'object' },
          },
        ],
      },
    );
    expect(meta.provider).toBe('google');
    const collected = await collectAnthropicStream(stream);
    expect(collected.stopReason).toBe('tool_use');
    expect(collected.content.find((b) => b.type === 'tool_use')).toMatchObject({
      name: 'get_sales',
      input: { days: 7 },
    });
  });

  it('settings status rows count the Gemini switch as configured text AI', () => {
    expect(isTextAiConfigured({})).toBe(false);
    expect(isTextAiConfigured({ GEMINI_API_KEY: 'g' })).toBe(false);
    expect(
      isTextAiConfigured({ GEMINI_API_KEY: 'g', AI_TEXT_PROVIDER: 'gemini' }),
    ).toBe(true);
    expect(isTextAiConfigured({ AI_TEXT_PROVIDER: 'gemini' })).toBe(false);
    expect(isTextAiConfigured({ ANTHROPIC_API_KEY: 'a' })).toBe(true);
    expect(isTextAiConfigured({ OPENAI_API_KEY: 'o' })).toBe(true);
  });
});

describe('Gemini adapter translation', () => {
  it('sends tools as function declarations with the full JSON schema', () => {
    const schema = {
      type: 'object',
      properties: { days: { type: 'integer' } },
    };
    const body = toGeminiRequest({
      system: 'be brief',
      messages: [{ role: 'user', content: 'hi' }],
      tools: [
        { name: 'get_sales', description: 'Sales', input_schema: schema },
      ],
    });
    expect(body).toMatchObject({
      systemInstruction: { parts: [{ text: 'be brief' }] },
      tools: [
        {
          functionDeclarations: [
            {
              name: 'get_sales',
              description: 'Sales',
              parametersJsonSchema: schema,
            },
          ],
        },
      ],
      toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
    });
  });

  it('round-trips a tool call: id kept, signature returned, result sent by name', () => {
    const first = fromGeminiResponse(
      geminiOk([
        { text: 'Checking. ' },
        {
          functionCall: { name: 'get_sales', args: { days: 7 } },
          thoughtSignature: 'real-sig',
        },
        { functionCall: { name: 'get_stock', args: {} } },
      ]).data,
    );
    expect(first.stopReason).toBe('tool_use');
    expect(first.content[0]).toEqual({ type: 'text', text: 'Checking. ' });
    const [a, b] = first.content.filter((x) => x.type === 'tool_use');
    expect(a.id).toMatch(/^gemini_/);
    expect(a.id).not.toBe(b.id);

    const body = toGeminiRequest({
      messages: [
        { role: 'user', content: 'sales?' },
        { role: 'assistant', content: first.content },
        {
          role: 'user',
          content: [
            { type: 'tool_result', tool_use_id: a.id, content: '{"total":42}' },
            {
              type: 'tool_result',
              tool_use_id: b.id,
              content: 'none',
              is_error: true,
            },
          ],
        },
      ],
    }) as { contents: { role: string; parts: Record<string, unknown>[] }[] };

    expect(body.contents.map((c) => c.role)).toEqual(['user', 'model', 'user']);
    expect(body.contents[1].parts).toEqual([
      { text: 'Checking. ' },
      {
        functionCall: { name: 'get_sales', args: { days: 7 } },
        thoughtSignature: 'real-sig',
      },
      { functionCall: { name: 'get_stock', args: {} } },
    ]);
    expect(body.contents[2].parts).toEqual([
      { functionResponse: { name: 'get_sales', response: { total: 42 } } },
      { functionResponse: { name: 'get_stock', response: { error: 'none' } } },
    ]);
  });

  it('uses the documented placeholder for a call it has no signature for', () => {
    const body = toGeminiRequest({
      messages: [
        { role: 'user', content: 'x' },
        {
          role: 'assistant',
          content: [
            { type: 'tool_use', id: 'toolu_other', name: 'lookup', input: {} },
          ],
        },
        {
          role: 'user',
          content: [
            {
              type: 'tool_result',
              tool_use_id: 'toolu_other',
              content: '[1,2]',
            },
          ],
        },
      ],
    }) as { contents: { parts: Record<string, unknown>[] }[] };
    expect(body.contents[1].parts[0]).toMatchObject({
      thoughtSignature: GEMINI_SIGNATURE_PLACEHOLDER,
    });
    expect(body.contents[2].parts[0]).toEqual({
      functionResponse: { name: 'lookup', response: { result: [1, 2] } },
    });
  });

  it('maps stop reasons and skips thought parts', () => {
    expect(
      fromGeminiResponse(geminiOk([{ text: 'x' }], 'MAX_TOKENS').data)
        .stopReason,
    ).toBe('max_tokens');
    expect(fromGeminiResponse(geminiOk([], 'SAFETY').data).stopReason).toBe(
      'refusal',
    );
    expect(
      fromGeminiResponse({ promptFeedback: { blockReason: 'SAFETY' } })
        .stopReason,
    ).toBe('refusal');
    const r = fromGeminiResponse(
      geminiOk([{ text: 'secret plan', thought: true }, { text: 'answer' }])
        .data,
    );
    expect(r.content).toEqual([{ type: 'text', text: 'answer' }]);
  });
});
