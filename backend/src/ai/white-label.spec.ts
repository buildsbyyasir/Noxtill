import { AxiosError, AxiosHeaders } from 'axios';
import { describeAiProviderFailure } from './ai-provider-error.util';
import { AiNotConfiguredError } from './routing/ai-router.service';
import { describeRoute, describeRouteForAdmin } from './routing/ai-operations';
import { aiProviderErrorReason } from '../marketing/automations/workflow-agent.util';

/**
 * White-label rule: a business owner or caller only ever sees "Noxtill", never a vendor name.
 * The one exception is the AI Settings legal disclosure (AI_USAGE_DISCLOSURE_TEXT), which names the
 * AI companies that process the business's data; whether it does is a legal decision.
 */
const VENDOR =
  /openai|chatgpt|gpt|anthropic|claude|gemini|google|whisper|elevenlabs|twilio|resend|serpapi|\bses\b|provider/i;

function axiosFailure(status: number, type: string, message: string) {
  return new AxiosError('Request failed', undefined, undefined, undefined, {
    status,
    statusText: 'failed',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { error: { type, message } },
  });
}

const FAILURES = [
  axiosFailure(
    400,
    'invalid_request_error',
    'Your credit balance is too low to access the Anthropic API.',
  ),
  axiosFailure(
    429,
    'insufficient_quota',
    'You exceeded your current quota (OpenAI).',
  ),
  axiosFailure(401, 'authentication_error', 'invalid x-api-key'),
  axiosFailure(404, 'not_found_error', 'model: claude-x not found'),
  axiosFailure(429, 'rate_limit_error', 'rate limited'),
  axiosFailure(529, 'overloaded_error', 'overloaded'),
  axiosFailure(500, 'api_error', 'internal'),
  new AiNotConfiguredError('text_easy'),
  new Error('socket hang up'),
];

describe('AI layer white-label', () => {
  it.each(FAILURES.map((error, i) => [i, error] as const))(
    'describes failure %i in Noxtill terms only',
    (_i, error) => {
      const failure = describeAiProviderFailure(error);
      expect(failure.message).toMatch(/Noxtill/);
      expect(failure.message).not.toMatch(VENDOR);
      expect(failure.code).toMatch(/^AI_PROVIDER_/);
    },
  );

  it('keeps workflow run reasons free of vendor names', () => {
    for (const error of FAILURES) {
      const reason = aiProviderErrorReason(error);
      if (reason !== null) {
        expect(reason).toMatch(/Noxtill/);
        expect(reason).not.toMatch(VENDOR);
      }
    }
  });

  it('shows owners "Noxtill AI" for a route, and keeps vendor detail for admins', () => {
    expect(describeRoute('digitizer_scan')).not.toMatch(VENDOR);
    expect(describeRoute('digitizer_scan')).toMatch(/Noxtill AI/);
    expect(describeRouteForAdmin('digitizer_scan')).toMatch(VENDOR);
  });
});
