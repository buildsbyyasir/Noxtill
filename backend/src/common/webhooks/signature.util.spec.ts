import { createHmac } from 'crypto';
import { verifyMetaSignature } from './signature.util';

describe('verifyMetaSignature', () => {
  const rawBody = Buffer.from(
    '{"object":"whatsapp_business_account","entry":[]}',
  );
  const appSecret = 'test-meta-app-secret';
  const validSignature = `sha256=${createHmac('sha256', appSecret)
    .update(rawBody)
    .digest('hex')}`;

  it('accepts a valid signature over the exact raw request body', () => {
    expect(verifyMetaSignature(rawBody, validSignature, appSecret)).toBe(true);
  });

  it('rejects a modified body', () => {
    expect(
      verifyMetaSignature(
        Buffer.from(`${rawBody.toString()} `),
        validSignature,
        appSecret,
      ),
    ).toBe(false);
  });

  it('rejects missing or malformed signature headers', () => {
    expect(verifyMetaSignature(rawBody, undefined, appSecret)).toBe(false);
    expect(
      verifyMetaSignature(rawBody, 'sha1=not-a-signature', appSecret),
    ).toBe(false);
  });

  it('rejects a signature made with a different app secret', () => {
    expect(
      verifyMetaSignature(rawBody, validSignature, 'different-meta-app-secret'),
    ).toBe(false);
  });
});
