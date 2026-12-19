import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';

/**
 * Columns of a `User` row that must never leave the API, whatever a query includes.
 * The password hash is the marker: an object that carries it is a raw User row.
 */
const USER_SECRET_KEYS = [
  'passwordHash',
  'totpSecretEnc',
  'totpLastStep',
  'recoveryCodes',
  'passwordHistory',
  'refreshTokenHash',
] as const;

const MAX_DEPTH = 12;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
}

/**
 * Removes User secrets from anything nested in `value`, in place. Only plain objects and arrays
 * are walked (Dates, Decimals, Buffers and streams are left alone), and only an object that has
 * a `passwordHash` key loses keys, so an MFA setup reply's own `recoveryCodes` list is untouched.
 */
export function stripUserSecrets(value: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH || value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    for (const item of value) stripUserSecrets(item, depth + 1);
    return value;
  }
  if (!isPlainObject(value)) return value;
  if (Object.prototype.hasOwnProperty.call(value, 'passwordHash')) {
    for (const key of USER_SECRET_KEYS) delete value[key];
  }
  for (const key of Object.keys(value)) {
    stripUserSecrets(value[key], depth + 1);
  }
  return value;
}

/**
 * Defence in depth for LEDGER B1: many queries join `staffUser: { include: { user: true } }`
 * (orders, sales history, invoices, appointments, credit, staff). Each is being narrowed to a safe
 * select, but this global interceptor guarantees a raw User row can't reach a client even if one
 * is missed or added later.
 */
@Injectable()
export class UserSecretsInterceptor implements NestInterceptor {
  intercept(
    _context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    return next.handle().pipe(map((body) => stripUserSecrets(body)));
  }
}
