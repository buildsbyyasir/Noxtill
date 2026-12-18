import { Prisma } from '@prisma/client';

/** Prisma P2034: "Transaction failed due to a write conflict or a deadlock." */
export function isPrismaDeadlock(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2034'
  );
}

/**
 * Prisma P2002 on an `order_no` unique key: two transactions read the same `MAX(order_no)` and
 * the second insert lost. Nothing was written (the transaction rolled back), so it is safe to run
 * the whole callback again with a fresh number. LEDGER: without this, two tills ringing up sales
 * at the same moment gave one of them a raw 500.
 */
export function isOrderNoCollision(error: unknown): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== 'P2002'
  )
    return false;
  const target = (error.meta as { target?: unknown } | undefined)?.target;
  const text = Array.isArray(target)
    ? target.join(',')
    : typeof target === 'string'
      ? target
      : '';
  return /order_?no/i.test(text) || /order_no/.test(error.message);
}

/**
 * MySQL InnoDB deadlocks (gap locks on `MAX(order_no)`, concurrent review-request
 * writes from sibling Jest workers) are expected under load. Retry the whole
 * callback — Prisma has already rolled the failed transaction back.
 */
export async function withDeadlockRetry<T>(
  fn: () => Promise<T>,
  attempts = 5,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (
        !(isPrismaDeadlock(error) || isOrderNoCollision(error)) ||
        attempt === attempts
      ) {
        throw error;
      }
      await new Promise((resolve) =>
        setTimeout(resolve, 40 * attempt + Math.floor(Math.random() * 40)),
      );
    }
  }
  throw lastError;
}
