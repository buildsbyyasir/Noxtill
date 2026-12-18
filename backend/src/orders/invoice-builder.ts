import { HttpStatus, Injectable } from '@nestjs/common';
import { OrderStatus, OrderType, Prisma } from '@prisma/client';
import { AppException } from '../common/filters/app.exception';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { resolvePolicies } from '../common/policies/policies.service';
import { resolveTaxRatePercent } from './order-totals.util';

const Decimal = Prisma.Decimal;
type Decimal = Prisma.Decimal;

export type InvoiceTx = Parameters<
  Parameters<TenantPrismaService['client']['$transaction']>[0]
>[0];

export const INVOICE_BUILDER_ERROR_CODES = {
  NO_LINES: 'INVOICE_NO_LINES',
  BAD_LINE: 'INVOICE_BAD_LINE',
  PRODUCT_NOT_FOUND: 'INVOICE_PRODUCT_NOT_FOUND',
  CUSTOMER_NOT_FOUND: 'INVOICE_CUSTOMER_NOT_FOUND',
} as const;

export interface InvoiceLineInput {
  productId?: string | null;
  name: string;
  qty: number;
  /** Exact money with at most 2 decimals. Never a float. */
  unitPrice: Decimal | string;
}

export interface IssueInvoiceInput {
  businessId: string;
  customerId: string;
  lines: InvoiceLineInput[];
  notes?: string | null;
  actorUserId?: string | null;
  auditAction: string;
  auditMeta?: Record<string, unknown>;
}

export interface InvoiceLineTotals {
  name: string;
  productId: string | null;
  qty: number;
  unitPrice: Decimal;
  amount: Decimal;
  cost: Decimal;
  taxRatePercent: Decimal;
}

export interface InvoiceTotals {
  lines: InvoiceLineTotals[];
  subtotal: Decimal;
  tax: Decimal;
  total: Decimal;
  cogs: Decimal;
}

const HALF_UP = Decimal.ROUND_HALF_UP;

/**
 * Invoice money math in exact decimals. Each line amount is `unitPrice × qty` (exact, since prices
 * carry two decimals and qty is whole). Tax is summed unrounded across lines and rounded ONCE,
 * half-up, to cents — never per line and never twice.
 */
export function computeInvoiceTotals(
  lines: Omit<InvoiceLineTotals, 'amount'>[],
  taxInclusive: boolean,
): InvoiceTotals {
  const withAmounts = lines.map((line) => ({
    ...line,
    amount: line.unitPrice.mul(line.qty).toDecimalPlaces(2, HALF_UP),
  }));
  const subtotal = withAmounts.reduce(
    (sum, l) => sum.add(l.amount),
    new Decimal(0),
  );
  const rawTax = withAmounts.reduce((sum, l) => {
    const rate = l.taxRatePercent;
    if (rate.isZero()) return sum;
    return sum.add(
      taxInclusive
        ? l.amount.mul(rate).div(rate.add(100))
        : l.amount.mul(rate).div(100),
    );
  }, new Decimal(0));
  const tax = rawTax.toDecimalPlaces(2, HALF_UP);
  const total = taxInclusive ? subtotal : subtotal.add(tax);
  const cogs = withAmounts
    .reduce((sum, l) => sum.add(l.cost.mul(l.qty)), new Decimal(0))
    .toDecimalPlaces(2, HALF_UP);
  return { lines: withAmounts, subtotal, tax, total, cogs };
}

/** Parses a money value that must be non-negative with at most two decimals. */
export function parseMoney(value: Decimal | string, field: string): Decimal {
  let parsed: Decimal;
  try {
    parsed = new Decimal(value);
  } catch {
    throw new AppException(
      INVOICE_BUILDER_ERROR_CODES.BAD_LINE,
      `${field} is not a valid amount`,
      HttpStatus.BAD_REQUEST,
    );
  }
  if (
    !parsed.isFinite() ||
    parsed.isNegative() ||
    parsed.decimalPlaces() > 2
  ) {
    throw new AppException(
      INVOICE_BUILDER_ERROR_CODES.BAD_LINE,
      `${field} must be zero or more with at most 2 decimals`,
      HttpStatus.BAD_REQUEST,
    );
  }
  return parsed;
}

/**
 * Issues a real invoice: a completed, unpaid `Order` (the shape the Invoices screen already lists
 * as unpaid until a payment is recorded). Runs inside the caller's transaction so the invoice and
 * whatever claims it (a recurring cycle, a batch of time entries) commit or roll back together.
 * It never touches product stock: these are billing documents, not counter sales.
 */
@Injectable()
export class InvoiceBuilder {
  async issueInTx(tx: InvoiceTx, input: IssueInvoiceInput) {
    if (input.lines.length === 0) {
      throw new AppException(
        INVOICE_BUILDER_ERROR_CODES.NO_LINES,
        'An invoice needs at least one line',
        HttpStatus.BAD_REQUEST,
      );
    }
    const business = await tx.business.findUniqueOrThrow({
      where: { id: input.businessId },
      select: { id: true, taxRate: true, policies: true },
    });
    const taxInclusive = resolvePolicies(business).bool(
      'sales.pricesIncludeTax',
    );
    const customer = await tx.customer.findFirst({
      where: { id: input.customerId, businessId: input.businessId },
      select: { id: true },
    });
    if (!customer) {
      throw new AppException(
        INVOICE_BUILDER_ERROR_CODES.CUSTOMER_NOT_FOUND,
        'Customer not found',
        HttpStatus.BAD_REQUEST,
      );
    }

    const productIds = [
      ...new Set(
        input.lines
          .map((l) => l.productId)
          .filter((id): id is string => !!id),
      ),
    ];
    const products = productIds.length
      ? await tx.product.findMany({
          where: { id: { in: productIds }, businessId: input.businessId },
          select: { id: true, category: true, costPrice: true },
        })
      : [];
    const productMap = new Map(products.map((p) => [p.id, p]));
    const taxRules = await tx.taxRule.findMany({
      where: { businessId: input.businessId },
    });
    const ruleLikes = taxRules.map((r) => ({
      category: r.category,
      rate: Number(r.rate),
      active: r.active,
    }));

    const lines = input.lines.map((line, index) => {
      if (!Number.isInteger(line.qty) || line.qty < 1) {
        throw new AppException(
          INVOICE_BUILDER_ERROR_CODES.BAD_LINE,
          `Line ${index + 1}: quantity must be a whole number of 1 or more`,
          HttpStatus.BAD_REQUEST,
        );
      }
      const product = line.productId ? productMap.get(line.productId) : null;
      if (line.productId && !product) {
        throw new AppException(
          INVOICE_BUILDER_ERROR_CODES.PRODUCT_NOT_FOUND,
          `Line ${index + 1}: product not found`,
          HttpStatus.BAD_REQUEST,
        );
      }
      // Tax rates are stored as Decimal(5,2); going through Number and back is exact for them.
      const rate = new Decimal(
        resolveTaxRatePercent(
          ruleLikes,
          product?.category ?? null,
          Number(business.taxRate),
        ),
      );
      return {
        name: line.name.slice(0, 200),
        productId: product?.id ?? null,
        qty: line.qty,
        unitPrice: parseMoney(line.unitPrice, `Line ${index + 1} price`),
        cost: product ? new Decimal(product.costPrice) : new Decimal(0),
        taxRatePercent: rate,
      };
    });
    const totals = computeInvoiceTotals(lines, taxInclusive);

    const [{ next }] = await tx.$queryRaw<{ next: bigint }[]>`
      SELECT COALESCE(MAX(order_no), 0) + 1 AS next FROM orders WHERE business_id = ${input.businessId}
    `;
    const order = await tx.order.create({
      data: {
        businessId: input.businessId,
        orderNo: Number(next),
        customerId: input.customerId,
        orderType: OrderType.counter,
        status: OrderStatus.completed,
        subtotal: totals.subtotal,
        tax: totals.tax,
        discount: new Decimal(0),
        total: totals.total,
        taxInclusive,
        cogs: totals.cogs,
        notes: input.notes ?? null,
      },
    });
    await tx.orderItem.createMany({
      data: totals.lines.map((line) => ({
        orderId: order.id,
        productId: line.productId,
        name: line.name,
        price: line.unitPrice,
        cost: line.cost,
        qty: line.qty,
        taxRatePercent: line.taxRatePercent,
      })),
    });
    await tx.auditLog.create({
      data: {
        businessId: input.businessId,
        actorUserId: input.actorUserId ?? null,
        action: input.auditAction,
        entity: 'Order',
        entityId: order.id,
        after: {
          orderNo: order.orderNo,
          total: totals.total.toFixed(2),
          ...(input.auditMeta ?? {}),
        } as Prisma.InputJsonValue,
      },
    });
    return { order, totals };
  }
}
