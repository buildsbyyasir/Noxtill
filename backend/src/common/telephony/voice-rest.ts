import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { TELNYX_API_BASE, telephonyProvider } from './telephony-provider';

/**
 * Secret that signs the one-use media-stream token. Twilio keeps using its auth token so existing
 * sessions verify unchanged; Telnyx has no shared auth token, so its API key signs instead.
 */
export function voiceStreamSecret(config: ConfigService): string | undefined {
  return telephonyProvider(config) === 'telnyx'
    ? config.get<string>('TELNYX_API_KEY') || undefined
    : config.get<string>('TWILIO_AUTH_TOKEN') || undefined;
}

/**
 * Replace a live call's instructions with new XML. Twilio takes TwiML on its Calls resource;
 * Telnyx's TeXML API is the Twilio-compatible equivalent (Bearer key, `Texml` field, and the
 * Telnyx account UUID in place of the Twilio account SID). Telnyx sends that UUID as AccountSid on
 * every call webhook, so the caller passes it; TELNYX_ACCOUNT_ID is only a fallback.
 */
export async function updateLiveCall(
  config: ConfigService,
  callSid: string,
  xml: string,
  accountSid = '',
): Promise<void> {
  if (telephonyProvider(config) === 'telnyx') {
    await axios.post(
      `${TELNYX_API_BASE}/texml/Accounts/${encodeURIComponent(accountSid || (config.get<string>('TELNYX_ACCOUNT_ID') ?? ''))}/Calls/${encodeURIComponent(callSid)}`,
      new URLSearchParams({ Texml: xml }).toString(),
      {
        headers: {
          Authorization: `Bearer ${config.get<string>('TELNYX_API_KEY') ?? ''}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        timeout: 8000,
      },
    );
    return;
  }
  const account = config.get<string>('TWILIO_ACCOUNT_SID') ?? '';
  await axios.post(
    `https://api.twilio.com/2010-04-01/Accounts/${account}/Calls/${callSid}.json`,
    new URLSearchParams({ Twiml: xml }).toString(),
    {
      auth: {
        username: account,
        password: config.get<string>('TWILIO_AUTH_TOKEN') ?? '',
      },
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      timeout: 8000,
    },
  );
}
