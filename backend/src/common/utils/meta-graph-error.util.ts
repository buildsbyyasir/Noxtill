interface MetaGraphErrorBody {
  message?: string;
  error_user_msg?: string;
  code?: number | string;
  error_subcode?: number | string;
}

/**
 * Turns a failed Meta Graph API call (axios error) into one readable line,
 * including Meta's own user message and error codes when they are present.
 */
export function describeMetaGraphError(error: unknown): string {
  const d = (error as { response?: { data?: { error?: MetaGraphErrorBody } } })
    ?.response?.data?.error;
  if (d) {
    return `${d.message ?? ''} ${d.error_user_msg ?? ''} (code ${d.code ?? ''}/${d.error_subcode ?? ''})`;
  }
  return error instanceof Error ? error.message : String(error);
}
