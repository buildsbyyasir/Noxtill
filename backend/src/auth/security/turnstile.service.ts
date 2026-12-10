import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { AppException } from '../../common/filters/app.exception';

export type TurnstileAction = 'login' | 'signup' | 'forgot_password';

interface SiteverifyResponse {
  success?: boolean;
  action?: string;
  hostname?: string;
}

/**
 * Cloudflare Turnstile verification. Production fails closed if the secret or exact hostname
 * allowlist is missing. Non-production environments may omit the secret for local development.
 */
@Injectable()
export class TurnstileService {
  private readonly logger = new Logger(TurnstileService.name);

  constructor(private readonly config: ConfigService) {}

  private secret(): string | undefined {
    // TURNSTILE_SECRET is canonical; retain the legacy key as a migration fallback.
    return (
      this.config.get<string>('TURNSTILE_SECRET') ||
      this.config.get<string>('TURNSTILE_SECRET_KEY')
    );
  }

  private isProduction(): boolean {
    return (
      (this.config.get<string>('NODE_ENV') ?? process.env.NODE_ENV) ===
      'production'
    );
  }

  enabled(): boolean {
    return Boolean(this.secret()) || this.isProduction();
  }

  async assert(
    token: string | undefined,
    expectedAction: TurnstileAction,
    ip?: string,
  ): Promise<void> {
    const secret = this.secret();
    const production = this.isProduction();

    // Never silently bypass bot checks in production when a deployment misses its secret.
    if (!secret && !production) return;

    const fail = () =>
      new AppException(
        'BOT_CHECK_FAILED',
        'Please complete the security check and try again.',
        HttpStatus.BAD_REQUEST,
      );

    // Local names are for development only and never qualify a production request.
    const hostnames = (this.config.get<string>('TURNSTILE_HOSTNAMES') ?? '')
      .split(',')
      .map((hostname) => hostname.trim().toLowerCase().replace(/\.$/, ''))
      .filter(Boolean)
      .filter(
        (hostname) =>
          !production ||
          (hostname !== 'localhost' && hostname !== '127.0.0.1'),
      );
    const allowedHostnames = new Set(hostnames);

    if (
      !secret ||
      !token ||
      token.length > 2048 ||
      allowedHostnames.size === 0
    ) {
      throw fail();
    }

    try {
      const res = await axios.post<SiteverifyResponse>(
        'https://challenges.cloudflare.com/turnstile/v0/siteverify',
        new URLSearchParams({
          secret,
          response: token,
          ...(ip ? { remoteip: ip } : {}),
        }).toString(),
        {
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          timeout: 10_000,
        },
      );

      const hostname = res.data.hostname
        ?.trim()
        .toLowerCase()
        .replace(/\.$/, '');
      if (
        res.data.success !== true ||
        res.data.action !== expectedAction ||
        !hostname ||
        !allowedHostnames.has(hostname)
      ) {
        throw fail();
      }
    } catch (err) {
      if (err instanceof AppException) throw err;
      this.logger.warn('Turnstile verification unreachable');
      throw fail();
    }
  }
}
