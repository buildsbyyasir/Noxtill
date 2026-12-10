import axios from 'axios';
import { ConfigService } from '@nestjs/config';
import { AppException } from '../../common/filters/app.exception';
import { TurnstileService } from './turnstile.service';

describe('TurnstileService', () => {
  let post: jest.SpyInstance;

  beforeEach(() => {
    post = jest.spyOn(axios, 'post');
  });

  afterEach(() => {
    post.mockRestore();
  });

  function service(values: Record<string, string | undefined>) {
    const config = {
      get: jest.fn((key: string) => values[key]),
    } as unknown as ConfigService;
    return new TurnstileService(config);
  }

  it('accepts a token only when success, action and hostname match', async () => {
    post.mockResolvedValueOnce({
      data: { success: true, action: 'login', hostname: 'noxtill.com' },
    });
    await expect(
      service({
        NODE_ENV: 'production',
        TURNSTILE_SECRET: 'test-secret',
        TURNSTILE_HOSTNAMES: 'noxtill.com,www.noxtill.com',
      }).assert('fresh-token', 'login', '192.0.2.1'),
    ).resolves.toBeUndefined();
  });

  it('rejects a valid token returned for a different action', async () => {
    post.mockResolvedValueOnce({
      data: { success: true, action: 'signup', hostname: 'noxtill.com' },
    });
    await expect(
      service({
        NODE_ENV: 'production',
        TURNSTILE_SECRET: 'test-secret',
        TURNSTILE_HOSTNAMES: 'noxtill.com',
      }).assert('fresh-token', 'login'),
    ).rejects.toBeInstanceOf(AppException);
  });

  it('rejects a token verified for a hostname outside the exact allowlist', async () => {
    post.mockResolvedValueOnce({
      data: { success: true, action: 'login', hostname: 'attacker.example' },
    });
    await expect(
      service({
        NODE_ENV: 'production',
        TURNSTILE_SECRET: 'test-secret',
        TURNSTILE_HOSTNAMES: 'noxtill.com',
      }).assert('fresh-token', 'login'),
    ).rejects.toBeInstanceOf(AppException);
  });

  it('fails closed in production if the secret is missing', async () => {
    await expect(
      service({
        NODE_ENV: 'production',
        TURNSTILE_HOSTNAMES: 'noxtill.com',
      }).assert('fresh-token', 'login'),
    ).rejects.toBeInstanceOf(AppException);
    expect(post).not.toHaveBeenCalled();
  });

  it('does not permit local hostnames to validate production traffic', async () => {
    post.mockResolvedValueOnce({
      data: { success: true, action: 'login', hostname: 'localhost' },
    });
    await expect(
      service({
        NODE_ENV: 'production',
        TURNSTILE_SECRET: 'test-secret',
        TURNSTILE_HOSTNAMES: 'noxtill.com,localhost,127.0.0.1',
      }).assert('fresh-token', 'login'),
    ).rejects.toBeInstanceOf(AppException);
  });

  it('allows local non-production development when no secret is configured', async () => {
    await expect(
      service({ NODE_ENV: 'development' }).assert(undefined, 'login'),
    ).resolves.toBeUndefined();
    expect(post).not.toHaveBeenCalled();
  });

  it('rejects missing and oversized tokens when protection is configured', async () => {
    const guard = service({
      NODE_ENV: 'production',
      TURNSTILE_SECRET: 'test-secret',
      TURNSTILE_HOSTNAMES: 'noxtill.com',
    });
    await expect(
      guard.assert(undefined, 'login'),
    ).rejects.toBeInstanceOf(AppException);
    await expect(
      guard.assert('x'.repeat(2049), 'login'),
    ).rejects.toBeInstanceOf(AppException);
    expect(post).not.toHaveBeenCalled();
  });
});
