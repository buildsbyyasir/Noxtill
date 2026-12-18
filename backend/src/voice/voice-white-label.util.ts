/**
 * Noxtill is white-labelled: business owners and callers never see which company carries a call,
 * a message or a voice. Provider names stay in logs, config and the platform admin side.
 *
 * Use this on any text that came from a provider (an error message, a failure reason) before it
 * is stored where a business can read it or returned to the business dashboard.
 */
const VENDOR_NAMES =
  /\b(twilio|openai|open ai|chatgpt|gpt-[\w.-]+|anthropic|claude|polly|amazon|aws|s3|resend|sendgrid|mailgun|deepgram|elevenlabs|gemini|meta cloud api|graph\.facebook\.com|api\.openai\.com)\b/i;

export function mentionsVendor(text: string | null | undefined): boolean {
  return !!text && VENDOR_NAMES.test(text);
}

/** The provider's text when it names no provider, otherwise the given plain-language fallback. */
export function withoutVendorNames(
  text: string | null | undefined,
  fallback: string,
): string {
  if (!text) return fallback;
  return mentionsVendor(text) ? fallback : text;
}
