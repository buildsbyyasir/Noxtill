import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { AppException } from '../common/filters/app.exception';
import { LocaleService } from '../common/localization/locale.service';
import { SendGateService } from '../messaging/send-gate.service';
import { OrderStatus, PaymentMethod, Prisma, Role } from '@prisma/client';
import { withDeadlockRetry } from '../common/utils/prisma-transaction-retry.util';
import { dec, roundCents } from '../common/utils/money.util';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export type InvoiceStatus = 'paid' | 'unpaid' | 'overdue';

export interface InvoiceFilters {
  from?: Date;
  to?: Date;
  status?: InvoiceStatus;
  staffUserId?: string;
}

export interface InvoiceRow {
  id: string;
  orderNo: number;
  createdAt: Date;
  customerId: string | null;
  customerName: string | null;
  staffName: string | null;
  total: number;
  amountPaid: number;
  amountDue: number;
  status: InvoiceStatus;
}

/**
 * Invoices, formalized (UPD-BE-085). Not a new source of truth — every figure is derived from the
 * real `Order`/`Payment` rows the sale itself already wrote (paid = amount collected via `Payment`
 * rows covers the total). "Overdue" is only ever true when a real linked credit `Installment` has
 * a real, passed due date and is still pending — an unpaid order with no installment plan stays
 * "unpaid" rather than guessing at an arbitrary day threshold with no data behind it.
 */
@Injectable()
export class InvoicesService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly locale: LocaleService,
    private readonly sendGate: SendGateService,
  ) {}

  private async overdueOrderIds(
    businessId: string,
    orderIds: string[],
  ): Promise<Set<string>> {
    if (orderIds.length === 0) return new Set();
    const entries = await this.tenantPrisma.client.creditEntry.findMany({
      where: {
        businessId,
        orderId: { in: orderIds },
        installment: { status: 'pending', dueDate: { lt: new Date() } },
      },
      select: { orderId: true },
    });
    return new Set(entries.map((e) => e.orderId as string));
  }

  private async rowsFor(
    businessId: string,
    role: Role,
    callerBusinessUserId: string | null,
    filters: InvoiceFilters,
  ): Promise<InvoiceRow[]> {
    const orders = await this.tenantPrisma.client.order.findMany({
      where: {
        businessId,
        isQuotation: false,
        status: OrderStatus.completed,
        ...(role === Role.staff && callerBusinessUserId
          ? { staffUserId: callerBusinessUserId }
          : {}),
        ...(filters.staffUserId ? { staffUserId: filters.staffUserId } : {}),
        ...(filters.from || filters.to
          ? {
              createdAt: {
                ...(filters.from ? { gte: filters.from } : {}),
                ...(filters.to ? { lte: filters.to } : {}),
              },
            }
          : {}),
      },
      include: {
        payments: true,
        customer: true,
        staffUser: { include: { user: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });

    const overdueIds = await this.overdueOrderIds(
      businessId,
      orders.map((o) => o.id),
    );

    return orders.map((o) => {
      // A voucher is part of what was paid; a 'credit' payment row is not money received.
      const amountPaid = round2(
        o.payments
          .filter((p) => p.method !== PaymentMethod.credit)
          .reduce((sum, p) => sum + Number(p.amount), 0) +
          Number(o.voucherAmountApplied ?? 0),
      );
      const total = Number(o.total);
      const status: InvoiceStatus =
        amountPaid >= total
          ? 'paid'
          : overdueIds.has(o.id)
            ? 'overdue'
            : 'unpaid';
      return {
        id: o.id,
        orderNo: o.orderNo,
        createdAt: o.createdAt,
        customerId: o.customerId,
        customerName: o.customer?.name ?? null,
        staffName: o.staffUser?.user.name ?? null,
        total,
        amountPaid,
        amountDue: round2(Math.max(0, total - amountPaid)),
        status,
      };
    });
  }

  async list(
    businessId: string,
    role: Role,
    callerBusinessUserId: string | null,
    filters: InvoiceFilters,
  ): Promise<InvoiceRow[]> {
    const rows = await this.rowsFor(
      businessId,
      role,
      callerBusinessUserId,
      filters,
    );
    return filters.status
      ? rows.filter((r) => r.status === filters.status)
      : rows;
  }

  /** Cards + the paid-vs-unpaid trend chart (UPD-FE-066) — same derivation as `list()`, aggregated. */
  async summary(
    businessId: string,
    role: Role,
    callerBusinessUserId: string | null,
    filters: Pick<InvoiceFilters, 'from' | 'to' | 'staffUserId'>,
  ) {
    const rows = await this.rowsFor(businessId, role, callerBusinessUserId, {
      ...filters,
    });

    const counts: Record<InvoiceStatus, number> = {
      paid: 0,
      unpaid: 0,
      overdue: 0,
    };
    const totals: Record<InvoiceStatus, number> = {
      paid: 0,
      unpaid: 0,
      overdue: 0,
    };
    const byDay = new Map<
      string,
      { paidAmount: number; unpaidAmount: number }
    >();

    for (const row of rows) {
      counts[row.status] += 1;
      totals[row.status] = round2(totals[row.status] + row.amountDue);

      const day = row.createdAt.toISOString().slice(0, 10);
      const bucket = byDay.get(day) ?? { paidAmount: 0, unpaidAmount: 0 };
      bucket.paidAmount = round2(bucket.paidAmount + row.amountPaid);
      bucket.unpaidAmount = round2(bucket.unpaidAmount + row.amountDue);
      byDay.set(day, bucket);
    }

    const trend = Array.from(byDay.entries())
      .map(([date, v]) => ({ date, ...v }))
      .sort((a, b) => a.date.localeCompare(b.date));

    return { counts, totals, trend };
  }

  /**
   * UPD-FE-066's record-payment popup — a real `Payment` row against this specific order/invoice,
   * the same figure `amountPaid` is derived from.
   *
   * LEDGER S2-8: written under a lock on the order row, refused on an order that isn't a
   * completed sale, capped at the balance still due, audited, and for a sale on credit it also
   * settles the customer's credit debt so Invoices and Customer Credit agree.
   */
  async recordPayment(
    businessId: string,
    orderId: string,
    dto: { method: PaymentMethod; amount: number; note?: string },
    actorUserId?: string,
  ) {
    const amount = roundCents(dto.amount ?? 0);
    if (!amount.greaterThan(0)) {
      throw new AppException(
        'INVALID_PAYMENT_AMOUNT',
        'Payment amount must be greater than zero',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (dto.method === PaymentMethod.credit) {
      throw new AppException(
        'INVALID_PAYMENT_METHOD',
        'A payment on an invoice must be cash, card or online.',
        HttpStatus.BAD_REQUEST,
      );
    }

    return withDeadlockRetry(() =>
      this.tenantPrisma.client.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
        const order = await tx.order.findFirst({
          where: { id: orderId, businessId },
          include: { payments: true, creditEntries: true },
        });
        if (!order) {
          throw new NotFoundException('Invoice (order) not found');
        }
        if (order.status !== OrderStatus.completed || order.isQuotation) {
          throw new AppException(
            'INVOICE_NOT_PAYABLE',
            `Order #${order.orderNo} is ${order.isQuotation ? 'a quotation' : order.status}, so it can't take a payment.`,
            HttpStatus.CONFLICT,
          );
        }
        const due = invoiceDue(order);
        if (!due.greaterThan(0)) {
          throw new AppException(
            'INVOICE_ALREADY_PAID',
            `Order #${order.orderNo} is already paid in full.`,
            HttpStatus.CONFLICT,
          );
        }
        if (amount.greaterThan(due)) {
          throw new AppException(
            'PAYMENT_OVER_BALANCE',
            `Only ${due.toFixed(2)} is still due on order #${order.orderNo}.`,
            HttpStatus.BAD_REQUEST,
          );
        }

        const payment = await tx.payment.create({
          data: { orderId, method: dto.method, amount },
        });

        // A sale on credit put the balance on the customer's account; this payment settles that
        // much of it. Not posted to the ledger again: the Payment above is the receipt.
        let settled = new Prisma.Decimal(0);
        if (order.customerId) {
          const owed = order.creditEntries.reduce(
            (sum, e) =>
              e.kind === 'credit' ? sum.plus(e.amount) : sum.minus(e.amount),
            new Prisma.Decimal(0),
          );
          settled = Prisma.Decimal.min(owed, amount);
          if (settled.greaterThan(0)) {
            await tx.creditEntry.create({
              data: {
                businessId,
                customerId: order.customerId,
                kind: 'payment',
                amount: settled,
                method: dto.method,
                note: `${INVOICE_PAYMENT_NOTE}${order.orderNo}`,
                orderId,
              },
            });
          }
        }

        await tx.auditLog.create({
          data: {
            businessId,
            actorUserId: actorUserId ?? null,
            action: 'invoice.payment',
            entity: 'Order',
            entityId: orderId,
            after: {
              paymentId: payment.id,
              method: dto.method,
              amount: amount.toFixed(2),
              creditSettled: settled.toFixed(2),
              dueBefore: due.toFixed(2),
              note: dto.note ?? null,
            },
          },
        });

        return payment;
      }),
    );
  }

  /** UPD-FE-066's bulk-send-reminders — every unpaid/overdue invoice with a real, opted-in customer. */
  async remindAll(
    businessId: string,
    role: Role,
    callerBusinessUserId: string | null,
  ): Promise<{ sent: number; skipped: number }> {
    const business = await this.tenantPrisma.client.business.findUniqueOrThrow({
      where: { id: businessId },
    });
    const rows = await this.rowsFor(businessId, role, callerBusinessUserId, {});
    const due = rows.filter(
      (r) => (r.status === 'unpaid' || r.status === 'overdue') && r.customerId,
    );

    let sent = 0;
    let skipped = 0;
    for (const row of due) {
      const customer = await this.tenantPrisma.client.customer.findUnique({
        where: { id: row.customerId! },
      });
      if (!customer || customer.optedOut) {
        skipped += 1;
        continue;
      }
      await this.sendGate
        .send({
          businessId,
          customerId: customer.id,
          templateKey: 'invoice_reminder',
          variables: {
            customerName: customer.name,
            orderNo: String(row.orderNo),
            amountDue: this.locale.formatCurrency(row.amountDue, business),
          },
        })
        .catch(() => undefined);
      sent += 1;
    }

    return { sent, skipped };
  }
}

/** Note on the credit entry an invoice payment writes; the ledger sweep skips these. */
export const INVOICE_PAYMENT_NOTE = 'Invoice payment on order #';

/** What is still owed on a completed order: total, less voucher, less money received. */
export function invoiceDue(order: {
  total: Prisma.Decimal;
  voucherAmountApplied: Prisma.Decimal | null;
  payments: { method: PaymentMethod; amount: Prisma.Decimal }[];
}): Prisma.Decimal {
  const paid = order.payments
    .filter((p) => p.method !== PaymentMethod.credit)
    .reduce((sum, p) => sum.plus(p.amount), new Prisma.Decimal(0));
  return dec(order.total).minus(dec(order.voucherAmountApplied)).minus(paid);
}
