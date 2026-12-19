import { isolatedConfig } from '../testing/isolated-config';
import { isTelnyxSid, telephonyProvider } from './telephony-provider';

describe('telephonyProvider', () => {
  it('defaults to Twilio when unset or unknown', () => {
    expect(telephonyProvider(isolatedConfig({}))).toBe('twilio');
    expect(
      telephonyProvider(isolatedConfig({ TELEPHONY_PROVIDER: 'vonage' })),
    ).toBe('twilio');
  });

  it('switches to Telnyx, ignoring case and spaces', () => {
    expect(
      telephonyProvider(isolatedConfig({ TELEPHONY_PROVIDER: ' Telnyx ' })),
    ).toBe('telnyx');
  });

  it('recognises Telnyx-prefixed number ids only', () => {
    expect(isTelnyxSid('telnyx:order-1')).toBe(true);
    expect(isTelnyxSid('PN123')).toBe(false);
    expect(isTelnyxSid(null)).toBe(false);
  });
});
