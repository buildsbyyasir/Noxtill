import { vendorNeutral } from './vendor-neutral.util';

describe('vendorNeutral', () => {
  const fallback = 'Noxtill could not deliver this message.';

  it.each([
    'Twilio error 21608: unverified number',
    'Request failed with status code 401',
    'OpenAI API returned 429',
    'Anthropic overloaded_error',
    'Gemini quota exceeded',
    'Resend: domain not verified',
    '(#131030) Recipient phone number not in allowed list (Meta)',
    'WhatsApp Cloud API rejected the template',
  ])('hides an outside-service error: %s', (raw) => {
    expect(vendorNeutral(raw, fallback)).toBe(fallback);
  });

  it('keeps a plain Noxtill reason as written', () => {
    expect(
      vendorNeutral('Customer has no usable contact channel', fallback),
    ).toBe('Customer has no usable contact channel');
  });

  it('uses the fallback for an empty message', () => {
    expect(vendorNeutral('  ', fallback)).toBe(fallback);
    expect(vendorNeutral(null, fallback)).toBe(fallback);
  });
});
