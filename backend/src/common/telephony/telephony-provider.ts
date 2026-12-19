import { ConfigService } from '@nestjs/config';

export type TelephonyProvider = 'twilio' | 'telnyx';

export const TELNYX_API_BASE = 'https://api.telnyx.com/v2';

/** Prefix on `PhoneNumber.twilioSid` for numbers bought through Telnyx (no column rename needed). */
export const TELNYX_SID_PREFIX = 'telnyx:';

/**
 * Which carrier sends SMS and buys numbers. `TELEPHONY_PROVIDER=telnyx` switches both to Telnyx;
 * anything else (or unset) keeps today's Twilio behaviour, so this is safe to ship before the
 * Telnyx account is configured.
 */
export function telephonyProvider(config: ConfigService): TelephonyProvider {
  const value = config.get<string>('TELEPHONY_PROVIDER')?.trim().toLowerCase();
  return value === 'telnyx' ? 'telnyx' : 'twilio';
}

export function isTelnyxSid(sid: string | null | undefined): boolean {
  return !!sid && sid.startsWith(TELNYX_SID_PREFIX);
}
