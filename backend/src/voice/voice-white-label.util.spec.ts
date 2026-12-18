import { mentionsVendor, withoutVendorNames } from './voice-white-label.util';

describe('voice white label', () => {
  it('spots provider names in any case', () => {
    expect(mentionsVendor('Twilio could not reach the number')).toBe(true);
    expect(mentionsVendor('OpenAI quota exceeded')).toBe(true);
    expect(mentionsVendor('model gpt-realtime failed')).toBe(true);
    expect(mentionsVendor('The phone line did not answer')).toBe(false);
  });

  it('keeps plain text and replaces text that names a provider', () => {
    expect(withoutVendorNames('The line was busy.', 'fallback')).toBe(
      'The line was busy.',
    );
    expect(withoutVendorNames('Anthropic API error 529', 'Try again.')).toBe(
      'Try again.',
    );
    expect(withoutVendorNames(null, 'Try again.')).toBe('Try again.');
  });
});
