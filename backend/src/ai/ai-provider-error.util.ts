import axios from 'axios';
import { AppException } from '../common/filters/app.exception';
import { isAiNotConfiguredError } from './routing/ai-router.service';

export interface AiProviderFailure {
  code: string;
  message: string;
}

export interface AiSummaryProviderFailure {
  status: 'not_configured' | 'blocked' | 'unavailable';
  text: null;
  message: string;
  inputTokens: 0;
  outputTokens: 0;
  errorCode: string;
}

/**
 * Business-facing reasons only: the message names Noxtill, never the model vendor, and never carries
 * a raw provider body or credential. The code says which failure it was, for logs and the admin side.
 */
export function describeAiProviderFailure(error: unknown): AiProviderFailure {
  if (error instanceof AppException) {
    const body = error.getResponse();
    if (typeof body === 'object' && body !== null) {
      const record = body as Record<string, unknown>;
      return {
        code:
          typeof record.code === 'string' ? record.code : 'AI_REQUEST_REJECTED',
        message:
          typeof record.message === 'string'
            ? record.message
            : 'AI request was refused by a business guardrail.',
      };
    }
  }
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const data = error.response?.data as
      { error?: { type?: unknown; message?: unknown } } | undefined;
    const message =
      typeof data?.error?.message === 'string' ? data.error.message : '';
    // Anthropic reports low credit as 400; OpenAI reports exhausted quota as 429.
    if (
      (status === 400 || status === 429) &&
      /credit balance.*(?:low|insufficient)|insufficient.*credit|insufficient_quota|exceeded your current quota/i.test(
        message,
      )
    ) {
      return {
        code: 'AI_PROVIDER_INSUFFICIENT_CREDIT',
        message:
          'Noxtill AI is temporarily unavailable. Please try again later, or contact Noxtill support if this keeps happening.',
      };
    }
    if (status === 401 || status === 403) {
      return {
        code: 'AI_PROVIDER_ACCESS_DENIED',
        message:
          'Noxtill AI is temporarily unavailable. Please try again later, or contact Noxtill support if this keeps happening.',
      };
    }
    if (
      status === 404 &&
      (data?.error?.type === 'not_found_error' ||
        /model/i.test(message) ||
        (data?.error as { code?: unknown } | undefined)?.code ===
          'model_not_found')
    ) {
      return {
        code: 'AI_PROVIDER_MODEL_UNAVAILABLE',
        message:
          'Noxtill AI is temporarily unavailable. Please try again later, or contact Noxtill support if this keeps happening.',
      };
    }
    if (status === 429) {
      return {
        code: 'AI_PROVIDER_RATE_LIMITED',
        message:
          'Noxtill AI is busy right now. Please wait a moment and try again.',
      };
    }
  }
  if (isAiNotConfiguredError(error)) {
    return {
      code: 'AI_PROVIDER_NOT_CONFIGURED',
      message:
        'Noxtill AI is not set up on this server yet. Contact Noxtill support.',
    };
  }
  return {
    code: 'AI_PROVIDER_REQUEST_FAILED',
    message: 'Noxtill AI could not complete this request. Please try again.',
  };
}

/** Safe optional-AI summary fallback; deterministic agent evidence remains available. */
export function describeAiSummaryProviderFailure(
  error: unknown,
  evidenceAvailableMessage: string,
): AiSummaryProviderFailure {
  const failure = describeAiProviderFailure(error);
  const blocked = error instanceof AppException;
  const notConfigured = failure.code === 'AI_PROVIDER_NOT_CONFIGURED';

  return {
    status: blocked
      ? 'blocked'
      : notConfigured
        ? 'not_configured'
        : 'unavailable',
    text: null,
    message: blocked
      ? failure.message
      : `${failure.message} ${evidenceAvailableMessage}`,
    inputTokens: 0,
    outputTokens: 0,
    errorCode: failure.code,
  };
}
