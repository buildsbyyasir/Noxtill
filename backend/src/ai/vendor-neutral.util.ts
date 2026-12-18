/**
 * Noxtill is white-labelled: a business owner never sees which outside service powers a feature
 * (no model, AI, messaging, voice or email vendor names). Raw errors from those services can name
 * them, so anything shown to an owner passes through here first. Server logs keep the raw text.
 */
const VENDOR_OR_TECHNICAL =
  /twilio|openai|chat ?gpt|\bgpt[-\s]?\d|anthropic|claude|gemini|google ai|generativelanguage|resend|sendgrid|mailgun|postmark|amazon ses|\baws\b|\bses\b|elevenlabs|deepgram|vapi|\bmeta\b|facebook|graph\.facebook|whatsapp cloud|waba|stripe|axios|econn|etimedout|enotfound|status code \d{3}|request failed|prisma|sql|cannot read propert|undefined|null reference|api[_ ]?key|token/i;

/** Returns `message` when it is safe to show an owner, otherwise `fallback`. */
export function vendorNeutral(
  message: string | null | undefined,
  fallback: string,
): string {
  if (!message || !message.trim()) return fallback;
  return VENDOR_OR_TECHNICAL.test(message) ? fallback : message;
}

/** True when the text names an outside service or looks like a raw technical error. */
export function mentionsVendor(message: string): boolean {
  return VENDOR_OR_TECHNICAL.test(message);
}
