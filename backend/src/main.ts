import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import helmet from 'helmet';
import { raw } from 'express';
import { AppModule } from './app.module';
import { resolveDatabaseUrl } from './prisma/resolve-database-url';
import { requestIdMiddleware } from './common/request-id.middleware';
import { isAllowedOrigin, parseCorsAllowlist } from './common/cors';
import cookieParser from 'cookie-parser';
import { ScrubbingLogger } from './auth/security/secret-scrubber';
import { httpMetrics, startMetricsServer } from './monitoring/metrics';

const MIN_SECRET_LENGTH = 22; // spec §6
const PLACEHOLDER_SECRETS = new Set(['your-secret', 'your-refresh-secret']);

/**
 * Boot-time guard for the app's own auth secrets (spec §6 — tokens ≥22 chars). Every other
 * missing credential this project has ever needed (Stripe, Google, Meta, TikTok, Anthropic...)
 * is fine to only fail at the moment a caller reaches that specific feature — but a weak/missing
 * JWT secret silently signs every session in the app, so it gets the one deliberate NODE_ENV
 * branch in this file: warn in dev, refuse to boot in production.
 */
function validateEnv(): void {
  const isProd = process.env.NODE_ENV === 'production';

  for (const name of ['JWT_SECRET', 'JWT_REFRESH_SECRET'] as const) {
    const value = process.env[name];
    const problem = !value
      ? 'is not set'
      : PLACEHOLDER_SECRETS.has(value)
        ? 'is still the dev placeholder value'
        : value.length < MIN_SECRET_LENGTH
          ? `is only ${value.length} chars (spec §6 requires ≥${MIN_SECRET_LENGTH})`
          : null;

    if (!problem) continue;
    const message = `${name} ${problem} — refusing to sign real sessions with a weak secret.`;
    if (isProd) {
      throw new Error(message);
    }
    console.warn(`⚠️  ${message}`);
  }
}

async function bootstrap() {
  resolveDatabaseUrl();
  validateEnv();

  // rawBody is needed to verify webhook signatures (Meta/Stripe HMAC) against the exact bytes sent.
  // Secrets (passwords, codes, tokens, session ids) are redacted at the logging layer (spec §11).
  const app = await NestFactory.create(AppModule, {
    rawBody: true,
    logger: new ScrubbingLogger(),
  });
  // LiveKit signs the exact application/webhook+json bytes, not re-serialized JSON.
  app.use(
    '/api/v1/voice/webhook/livekit',
    raw({ type: 'application/webhook+json', limit: '128kb' }),
  );

  app.use(requestIdMiddleware);
  app.use(httpMetrics);
  app.use(helmet());
  // HttpOnly session cookies (spec §8.2).
  app.use(cookieParser());

  const corsAllowlist = parseCorsAllowlist(process.env.CORS_ALLOWLIST);
  // The explicit CorsOptions type prevents the origin callback from widening to any.
  const corsOrigin: NonNullable<CorsOptions['origin']> = (origin, callback) => {
    callback(null, isAllowedOrigin(origin, corsAllowlist));
  };
  // Downloads (Finance, Helpdesk) read their file name and row count from these response headers.
  // SEC-03: the origin check is a function (isAllowedOrigin, ./common/cors.ts) so the exact
  // predicate the framework enforces is unit-tested (cors.spec.ts): an untrusted origin gets
  // no credentialed CORS grant — exact match only, no wildcard, no reflection. Behaviour is
  // unchanged for listed origins and for requests with no Origin header (no CORS headers,
  // as before). The allow-list itself is unchanged.
  app.enableCors({
    origin: corsOrigin,
    credentials: true,
    exposedHeaders: ['Content-Disposition', 'X-Row-Count', 'X-Request-Id'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.setGlobalPrefix('api/v1', {
    exclude: ['/', 'health', 'api/v1/health'],
  });

  startMetricsServer();
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
