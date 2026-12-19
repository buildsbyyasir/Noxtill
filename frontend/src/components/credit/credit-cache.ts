import type { QueryClient } from "@tanstack/react-query";

/**
 * Every Credit query whose numbers move when money is recorded against a customer's credit
 * (payment, instalment paid, write-off). Invalidating them all keeps the lists, ageing totals and
 * "collected today" in step, so staff don't record the same payment twice (C-3).
 */
export function invalidateCreditMoney(queryClient: QueryClient, customerId?: string) {
  const keys: unknown[][] = [
    ["debtors"],
    ["credit-overdue"],
    ["credit-payments"],
    ["collected-today"],
    ["credit-sales"],
    ["credit-recovery-report"],
    ["recovery-report"],
    ["credit-balance-history"],
    ["credit-statement-stats"],
    ["installments"],
  ];
  if (customerId) {
    keys.push(["ledger", customerId], ["installment-plans", customerId]);
  } else {
    keys.push(["ledger"], ["installment-plans"]);
  }
  for (const queryKey of keys) void queryClient.invalidateQueries({ queryKey });
}
