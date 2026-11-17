import { detectCountry } from './detect-country';

describe('detectCountry', () => {
  it('reads the Cloudflare country header', () => {
    expect(detectCountry({ 'cf-ipcountry': 'pk' })).toEqual({
      country: 'PK',
      source: 'edge',
    });
  });

  it('reads Vercel and CloudFront headers too', () => {
    expect(detectCountry({ 'x-vercel-ip-country': 'DE' })?.country).toBe('DE');
    expect(detectCountry({ 'cloudfront-viewer-country': 'IN' })?.country).toBe(
      'IN',
    );
  });

  it('returns null when the edge sent nothing (local dev, direct hits)', () => {
    expect(detectCountry({})).toBeNull();
  });

  it('ignores unknown / Tor / malformed values', () => {
    expect(detectCountry({ 'cf-ipcountry': 'XX' })).toBeNull();
    expect(detectCountry({ 'cf-ipcountry': 'T1' })).toBeNull();
    expect(detectCountry({ 'cf-ipcountry': 'USA' })).toBeNull();
    expect(detectCountry({ 'cf-ipcountry': '' })).toBeNull();
  });

  it('ignores a country the onboarding list does not offer', () => {
    expect(detectCountry({ 'cf-ipcountry': 'KP' })).toBeNull();
  });

  it('falls through to the next header when the first is unusable', () => {
    expect(
      detectCountry({ 'cf-ipcountry': 'XX', 'x-vercel-ip-country': 'GB' })
        ?.country,
    ).toBe('GB');
  });
});
