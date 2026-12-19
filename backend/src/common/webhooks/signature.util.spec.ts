import { createHmac } from 'crypto';
import { verifyMetaSignature, verifySvixSignature } from './signature.util';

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

describe('verifySvixSignature (Resend webhooks)', () => {
  const key = Buffer.from('resend-test-signing-key-32-bytes!!');
  const secret = `whsec_${key.toString('base64')}`;
  const rawBody = Buffer.from(
    '{"type":"email.delivered","data":{"email_id":"e1"}}',
  );
  const id = 'msg_123';
  const sign = (ts: string, body = rawBody, k = key) =>
    createHmac('sha256', k)
      .update(`${id}.${ts}.`)
      .update(body)
      .digest('base64');

  it('accepts a fresh, correctly signed event (any of several v1 entries)', () => {
    const ts = String(Math.floor(Date.now() / 1000));
    expect(verifySvixSignature(rawBody, id, ts, `v1,${sign(ts)}`, secret)).toBe(
      true,
    );
    expect(
      verifySvixSignature(
        rawBody,
        id,
        ts,
        `v1,bm90LWl0 v1,${sign(ts)}`,
        secret,
      ),
    ).toBe(true);
  });

  it('rejects a tampered body, a wrong key, an old timestamp or missing headers', () => {
    const ts = String(Math.floor(Date.now() / 1000));
    expect(
      verifySvixSignature(
        Buffer.from(`${rawBody.toString()} `),
        id,
        ts,
        `v1,${sign(ts)}`,
        secret,
      ),
    ).toBe(false);
    expect(
      verifySvixSignature(
        rawBody,
        id,
        ts,
        `v1,${sign(ts, rawBody, Buffer.from('another-key'))}`,
        secret,
      ),
    ).toBe(false);
    const old = String(Math.floor(Date.now() / 1000) - 3600);
    expect(
      verifySvixSignature(rawBody, id, old, `v1,${sign(old)}`, secret),
    ).toBe(false);
    expect(
      verifySvixSignature(rawBody, undefined, ts, `v1,${sign(ts)}`, secret),
    ).toBe(false);
    expect(verifySvixSignature(rawBody, id, ts, undefined, secret)).toBe(false);
  });
});
