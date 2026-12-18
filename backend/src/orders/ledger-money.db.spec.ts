/**
 * LEDGER gate #8 — the nine money tests, against a real MySQL database.
 *
 * Each test sells, pays, refunds or voids through the same services the API uses and then reads
 * the rows back: order totals, payments, credit entries, the v_credit_balances view, stock and
 * stock movements. Amounts are compared to the cent.
 */
jest.mock('./invoice.service', () => ({
  InvoiceService: class InvoiceService {},
}));
import { ClsService } from 'nestjs-cls';
import type { ModuleRef } from '@nestjs/core';
import { OrderStatus, Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import {
  CLS_KEY_BUSINESS_ID,
  CLS_KEY_ROLE,
} from '../common/tenancy/tenant.constants';
import { PoliciesService } from '../common/policies/policies.service';
import type { CapabilitiesService } from '../common/capabilities/capabilities.service';
import type { CashRegisterService } from '../cash-register/cash-register.service';
import type { SendGateService } from '../messaging/send-gate.service';
import type { LocaleService } from '../common/localization/locale.service';
import { OrdersService } from './orders.service';
import { ReturnsService } from './returns.service';
import { InvoicesService } from './invoices.service';
import { ORDER_ERROR_CODES } from './orders.constants';

class FakeClsService {
  private values: Record<string, unknown> = {};
  get<T>(key: string): T {
    return this.values[key] as T;
  }
  set(key: string, value: unknown) {
    this.values[key] = value;
  }
}

const money = (v: Prisma.Decimal | number | null | undefined) =>
  Number(new Prisma.Decimal(v ?? 0).toFixed(2));

describe('LEDGER money tests (real MySQL)', () => {
  let prisma: PrismaService;
  let cls: FakeClsService;
  let orders: OrdersService;
  let returns: ReturnsService;
  let invoices: InvoicesService;
  const businessIds: string[] = [];
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  let n = 0;

  /** A fresh business per test, so tax rate, stock and balances never leak between tests. */
  async function shop(taxRate: number) {
    n += 1;
    const b = await prisma.business.create({
      data: {
        name: `Ledger money ${n}`,
        slug: `ledger-money-${suffix}-${n}`,
        currency: 'USD',
        taxRate,
      },
    });
    businessIds.push(b.id);
    cls.set(CLS_KEY_BUSINESS_ID, b.id);
    return b.id;
  }
  const product = (
    businessId: string,
    sellingPrice: number,
    stockQty = 10,
    name = 'Item',
  ) =>
    prisma.product.create({
      data: { businessId, name, sellingPrice, costPrice: 1, stockQty },
    });
  const customer = (businessId: string, creditLimit?: number) =>
    prisma.customer.create({
      data: {
        businessId,
        name: 'Credit Customer',
        phone: `+1555${Math.floor(Math.random() * 1e7)
          .toString()
          .padStart(7, '0')}`,
        creditLimit: creditLimit ?? null,
      },
    });
  const balance = async (businessId: string, customerId: string) => {
    const rows = await prisma.$queryRaw<
      { balance: Prisma.Decimal | null; days_outstanding: number | null }[]
    >`SELECT balance, days_outstanding FROM v_credit_balances
      WHERE business_id = ${businessId} AND customer_id = ${customerId}`;
    return {
      balance: money(rows[0]?.balance),
      days:
        rows[0]?.days_outstanding == null
          ? null
          : Number(rows[0].days_outstanding),
    };
  };
  const invoiceRow = async (businessId: string, orderId: string) =>
    (await invoices.list(businessId, Role.owner, null, {})).find(
      (r) => r.id === orderId,
    );
  const stockOf = async (productId: string) =>
    (await prisma.product.findUniqueOrThrow({ where: { id: productId } }))
      .stockQty;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    cls = new FakeClsService();
    // Staff, not owner: owner-only overrides (credit limit, refund limit) must not kick in.
    cls.set(CLS_KEY_ROLE, Role.staff);
    const tenant = new TenantPrismaService(
      prisma,
      cls as unknown as ClsService,
    );
    const sendGate = {
      send: jest.fn().mockResolvedValue({ ok: true }),
    } as unknown as SendGateService;
    const cashRegister = {
      recordSaleMovement: jest.fn().mockResolvedValue(undefined),
      recordRefundMovement: jest.fn().mockResolvedValue(undefined),
    } as unknown as CashRegisterService;
    const noModules = {
      get: () => {
        throw new Error('not registered');
      },
    } as unknown as ModuleRef;
    const policies = new PoliciesService(
      prisma,
      cls as unknown as ClsService,
      {} as CapabilitiesService,
    );
    orders = new OrdersService(
      tenant,
      cls as unknown as ClsService,
      sendGate,
      { scheduleSend: jest.fn() } as never,
      { issueRewardIfEligible: jest.fn() } as never,
      {} as never,
      {} as never,
      { issueStampIfEligible: jest.fn() } as never,
      { record: jest.fn().mockResolvedValue(undefined) } as never,
      cashRegister,
      policies,
    );
    returns = new ReturnsService(
      tenant,
      cls as unknown as ClsService,
      cashRegister,
      noModules,
    );
    invoices = new InvoicesService(tenant, {} as LocaleService, sendGate);
  });

  afterAll(async () => {
    if (!prisma) return;
    const where = { businessId: { in: businessIds } };
    await prisma.returnItem.deleteMany({ where: { return: where } });
    await prisma.return.deleteMany({ where });
    await prisma.reviewRequest.deleteMany({ where });
    await prisma.creditEntry.deleteMany({ where });
    await prisma.payment.deleteMany({ where: { order: where } });
    await prisma.orderItem.deleteMany({ where: { order: where } });
    await prisma.stockMovement.deleteMany({ where });
    await prisma.order.deleteMany({ where });
    await prisma.auditLog.deleteMany({ where });
    await prisma.customer.deleteMany({ where });
    await prisma.product.deleteMany({ where });
    await prisma.business.deleteMany({ where: { id: { in: businessIds } } });
    await prisma.$disconnect();
  });

  it('1. a $10 sale at 8.6% tax paid in cash records $10.86, tax $0.86, and takes one unit', async () => {
    const biz = await shop(8.6);
    const p = await product(biz, 10, 5);
    const order = await orders.createSale(biz, {
      items: [{ productId: p.id, qty: 1 }],
      payment: { method: 'cash', amount: 20 },
    });
    expect(money(order.subtotal)).toBe(10);
    expect(money(order.tax)).toBe(0.86);
    expect(money(order.total)).toBe(10.86);
    // $20 tendered: the payment records what was applied, the rest was change.
    expect(order.payments.map((x) => money(x.amount))).toEqual([10.86]);
    expect(await stockOf(p.id)).toBe(4);
    const moves = await prisma.stockMovement.findMany({
      where: { productId: p.id },
    });
    expect(moves.map((m) => m.qty)).toEqual([-1]);
  });

  it('2. 15% off $100 taxes the discounted $85 and rounds once: $92.31', async () => {
    const biz = await shop(8.6);
    const p = await product(biz, 100);
    const order = await orders.createSale(biz, {
      items: [{ productId: p.id, qty: 1 }],
      discount: 15,
      payment: { method: 'card' },
    });
    expect(money(order.discount)).toBe(15);
    expect(money(order.tax)).toBe(7.31); // 85 × 8.6% = 7.31
    expect(money(order.total)).toBe(92.31);
    expect(order.payments.map((x) => money(x.amount))).toEqual([92.31]);

    // Rounded once across lines, not per line: three $0.10 items at 8.6% carry 2.58¢ of tax,
    // which is 3¢ — rounding each line first would give 3 × 1¢ = 3¢ here, so use 7 lines
    // where per-line rounding drifts: 7 × 0.86¢ = 6.02¢ → 6¢, per-line would be 7¢.
    const cheap = await Promise.all(
      Array.from({ length: 7 }, (_, i) => product(biz, 0.1, 10, `Cheap ${i}`)),
    );
    const small = await orders.createSale(biz, {
      items: cheap.map((c) => ({ productId: c.id, qty: 1 })),
      payment: { method: 'card' },
    });
    expect(money(small.subtotal)).toBe(0.7);
    expect(money(small.tax)).toBe(0.06);
    expect(money(small.total)).toBe(0.76);
  });

  it('3. a $75 invoice paid $50 by card and $25 in cash is paid in full, and the books agree', async () => {
    const biz = await shop(0);
    const p = await product(biz, 75);
    const c = await customer(biz);
    const order = await orders.createSale(biz, {
      items: [{ productId: p.id, qty: 1 }],
      customerId: c.id,
      payment: { method: 'credit' },
    });
    expect(money(order.total)).toBe(75);
    await invoices.recordPayment(biz, order.id, { method: 'card', amount: 50 });
    expect(await invoiceRow(biz, order.id)).toMatchObject({
      amountPaid: 50,
      amountDue: 25,
      status: 'unpaid',
    });
    await invoices.recordPayment(biz, order.id, { method: 'cash', amount: 25 });
    expect(await invoiceRow(biz, order.id)).toMatchObject({
      amountPaid: 75,
      amountDue: 0,
      status: 'paid',
    });
    const pays = await prisma.payment.findMany({
      where: { orderId: order.id },
    });
    expect(pays.map((x) => `${x.method}:${money(x.amount)}`).sort()).toEqual([
      'card:50',
      'cash:25',
    ]);
    // Invoices and Customer Credit agree: nothing is owed.
    expect((await balance(biz, c.id)).balance).toBe(0);
    // A third payment is refused, not recorded as extra.
    await expect(
      invoices.recordPayment(biz, order.id, { method: 'cash', amount: 1 }),
    ).rejects.toMatchObject({ response: { code: 'INVOICE_ALREADY_PAID' } });
  });

  it('4. a $200 invoice paid $80 then $120: balance and ageing follow each payment', async () => {
    const biz = await shop(0);
    const p = await product(biz, 200);
    const c = await customer(biz);
    const order = await orders.createSale(biz, {
      items: [{ productId: p.id, qty: 1 }],
      customerId: c.id,
      payment: { method: 'credit' },
    });
    // The debt is 45 days old.
    await prisma.creditEntry.updateMany({
      where: { orderId: order.id },
      data: { createdAt: new Date(Date.now() - 45 * 86_400_000) },
    });
    expect(await balance(biz, c.id)).toEqual({ balance: 200, days: 45 });

    await invoices.recordPayment(biz, order.id, { method: 'cash', amount: 80 });
    expect(await invoiceRow(biz, order.id)).toMatchObject({
      amountPaid: 80,
      amountDue: 120,
    });
    // A part payment lowers the balance but doesn't make the debt look new.
    expect(await balance(biz, c.id)).toEqual({ balance: 120, days: 45 });

    // More than is due is refused.
    await expect(
      invoices.recordPayment(biz, order.id, { method: 'cash', amount: 120.01 }),
    ).rejects.toMatchObject({ response: { code: 'PAYMENT_OVER_BALANCE' } });

    await invoices.recordPayment(biz, order.id, {
      method: 'card',
      amount: 120,
    });
    expect(await invoiceRow(biz, order.id)).toMatchObject({
      amountDue: 0,
      status: 'paid',
    });
    expect((await balance(biz, c.id)).balance).toBe(0);
  });

  it('5. a full refund gives back exactly what was paid, tax and discount included, and restocks', async () => {
    const biz = await shop(8.6);
    const a = await product(biz, 19.99, 10, 'A');
    const b = await product(biz, 5.5, 10, 'B');
    const order = await orders.createSale(biz, {
      items: [
        { productId: a.id, qty: 2 },
        { productId: b.id, qty: 3 },
      ],
      discount: 7,
      payment: { method: 'cash' },
    });
    const ret = await returns.create(biz, {
      orderId: order.id,
      reason: 'Changed mind',
      refundMethod: 'cash',
      items: [
        { productId: a.id, qty: 2 },
        { productId: b.id, qty: 3 },
      ],
    });
    expect(money(ret.refundAmount)).toBe(money(order.total));
    expect(
      ret.items
        .reduce((s, i) => s.plus(i.amount), new Prisma.Decimal(0))
        .toFixed(2),
    ).toBe(new Prisma.Decimal(order.total).toFixed(2));
    await returns.approve(biz, ret.id);
    expect(await stockOf(a.id)).toBe(10);
    expect(await stockOf(b.id)).toBe(10);
    // Nothing more can be returned, and the same return can't be approved twice.
    await expect(
      returns.create(biz, {
        orderId: order.id,
        reason: 'Again',
        refundMethod: 'cash',
        items: [{ productId: a.id, qty: 1 }],
      }),
    ).rejects.toMatchObject({ response: { code: 'returns.qty_exceeds_sold' } });
    await expect(returns.approve(biz, ret.id)).rejects.toBeTruthy();
    expect(await stockOf(a.id)).toBe(10);
  });

  it('6. returning 1 of 3 units refunds a third of what the line cost, with its share of tax', async () => {
    const biz = await shop(8.6);
    const p = await product(biz, 10, 10);
    const order = await orders.createSale(biz, {
      items: [{ productId: p.id, qty: 3 }],
      payment: { method: 'card' },
    });
    expect(money(order.total)).toBe(32.58); // 30 + 2.58
    const first = await returns.create(biz, {
      orderId: order.id,
      reason: 'Damaged',
      refundMethod: 'card',
      items: [{ productId: p.id, qty: 1 }],
    });
    expect(money(first.refundAmount)).toBe(10.86);
    await returns.approve(biz, first.id);
    expect(await stockOf(p.id)).toBe(8);
    // The remaining two refund the rest to the cent, so three returns never exceed the sale.
    const rest = await returns.create(biz, {
      orderId: order.id,
      reason: 'Damaged',
      refundMethod: 'card',
      items: [{ productId: p.id, qty: 2 }],
    });
    expect(money(rest.refundAmount)).toBe(21.72);
    expect(money(first.refundAmount) + money(rest.refundAmount)).toBe(32.58);
  });

  it('7. voiding an unpaid order leaves nothing behind and puts the stock back', async () => {
    const biz = await shop(8.6);
    const p = await product(biz, 12, 4);
    const c = await customer(biz);

    const unpaid = await orders.createOrder(biz, {
      items: [{ productId: p.id, qty: 3 }],
      paymentMethod: 'unpaid',
    });
    expect(await stockOf(p.id)).toBe(1);
    await orders.updateStatus(
      biz,
      unpaid.id,
      OrderStatus.cancelled,
      'Wrong order',
    );
    expect(await stockOf(p.id)).toBe(4);
    const moves = await prisma.stockMovement.findMany({
      where: { productId: p.id },
    });
    expect(moves.reduce((s, m) => s + m.qty, 0)).toBe(0);
    expect(await prisma.payment.count({ where: { orderId: unpaid.id } })).toBe(
      0,
    );
    expect(
      await prisma.creditEntry.count({ where: { orderId: unpaid.id } }),
    ).toBe(0);

    // An order put on the customer's account: the void clears that debt too.
    const onAccount = await orders.createOrder(biz, {
      items: [{ productId: p.id, qty: 1 }],
      customerId: c.id,
      paymentMethod: 'credit',
    });
    expect((await balance(biz, c.id)).balance).toBe(13.03);
    await orders.updateStatus(biz, onAccount.id, OrderStatus.cancelled);
    expect((await balance(biz, c.id)).balance).toBe(0);
    expect(await stockOf(p.id)).toBe(4);

    // Money already taken: refund first, the void is refused and nothing changes.
    const paid = await orders.createOrder(biz, {
      items: [{ productId: p.id, qty: 1 }],
      paymentMethod: 'card',
    });
    await expect(
      orders.updateStatus(biz, paid.id, OrderStatus.cancelled),
    ).rejects.toMatchObject({
      response: { code: ORDER_ERROR_CODES.VOID_HAS_PAYMENTS },
    });
    expect(await stockOf(p.id)).toBe(3);
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: paid.id } })).status,
    ).toBe(OrderStatus.pending);
  });

  it('8. a credit sale respects the limit, shows the balance, takes a part payment and ages', async () => {
    const biz = await shop(0);
    const p = await product(biz, 60, 10);
    const c = await customer(biz, 100);

    const first = await orders.createSale(biz, {
      items: [{ productId: p.id, qty: 1 }],
      customerId: c.id,
      payment: { method: 'credit' },
    });
    expect(await balance(biz, c.id)).toMatchObject({ balance: 60 });

    // 60 owed + 60 more = 120, over the 100 limit: refused, and no stock or debt moves.
    await expect(
      orders.createSale(biz, {
        items: [{ productId: p.id, qty: 1 }],
        customerId: c.id,
        payment: { method: 'credit' },
      }),
    ).rejects.toMatchObject({
      response: { code: ORDER_ERROR_CODES.CREDIT_LIMIT_EXCEEDED },
    });
    expect(await stockOf(p.id)).toBe(9);
    expect((await balance(biz, c.id)).balance).toBe(60);

    await prisma.creditEntry.updateMany({
      where: { orderId: first.id },
      data: { createdAt: new Date(Date.now() - 31 * 86_400_000) },
    });
    await invoices.recordPayment(biz, first.id, { method: 'cash', amount: 25 });
    expect(await balance(biz, c.id)).toEqual({ balance: 35, days: 31 });

    // With 35 owed, a 60 sale fits under the limit again.
    await orders.createSale(biz, {
      items: [{ productId: p.id, qty: 1 }],
      customerId: c.id,
      payment: { method: 'credit' },
    });
    expect((await balance(biz, c.id)).balance).toBe(95);
  });

  it('9. two tills selling the last unit at once: exactly one sale goes through, stock never negative', async () => {
    const biz = await shop(8.6);
    const p = await product(biz, 9.99, 1);
    const sell = () =>
      orders.createSale(biz, {
        items: [{ productId: p.id, qty: 1 }],
        payment: { method: 'cash' },
      });
    for (let round = 0; round < 5; round++) {
      await prisma.product.update({
        where: { id: p.id },
        data: { stockQty: 1 },
      });
      const before = await prisma.order.count({ where: { businessId: biz } });
      const results = await Promise.allSettled([sell(), sell(), sell()]);
      const ok = results.filter((r) => r.status === 'fulfilled');
      const failed = results.filter(
        (r): r is PromiseRejectedResult => r.status === 'rejected',
      );
      expect(ok).toHaveLength(1);
      for (const f of failed)
        expect(f.reason).toMatchObject({
          response: { code: ORDER_ERROR_CODES.INSUFFICIENT_STOCK },
        });
      expect(await stockOf(p.id)).toBe(0);
      // The refused sales left no order, payment or stock movement behind.
      expect(await prisma.order.count({ where: { businessId: biz } })).toBe(
        before + 1,
      );
    }
    const moves = await prisma.stockMovement.findMany({
      where: { productId: p.id },
    });
    expect(moves).toHaveLength(5);
    expect(moves.every((m) => m.qty === -1)).toBe(true);
  });
});
