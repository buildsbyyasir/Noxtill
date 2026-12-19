import { ClsService } from 'nestjs-cls';
import {
  CLS_KEY_BUSINESS_ID,
  CLS_KEY_PLATFORM_SCOPE,
} from './tenant.constants';

/**
 * Runs fn with one business bound in CLS, so every TenantPrismaService query
 * inside it is scoped to that business. Use in background jobs, webhooks and
 * any code path that has no authenticated request (ATLAS-003).
 */
export function runAsTenant<T>(
  cls: ClsService | undefined,
  businessId: string,
  fn: () => Promise<T>,
): Promise<T> {
  if (!cls) return fn();
  return cls.run(async () => {
    cls.set(CLS_KEY_BUSINESS_ID, businessId);
    return fn();
  });
}

/**
 * Marks fn as deliberately platform-wide: tenant-scoped models are queried
 * without a business filter and without the unscoped-query warning. Only for
 * platform admin and cross-business maintenance code.
 */
export function runAsPlatform<T>(
  cls: ClsService | undefined,
  fn: () => Promise<T>,
): Promise<T> {
  if (!cls) return fn();
  return cls.run(async () => {
    cls.set(CLS_KEY_PLATFORM_SCOPE, true);
    return fn();
  });
}
