import { ClsService } from 'nestjs-cls';
import { PrismaService } from '../prisma/prisma.service';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { CLS_KEY_BUSINESS_ID } from '../common/tenancy/tenant.constants';
import { InvoiceBuilder } from '../orders/invoice-builder';
import { RecurringInvoicesService } from './recurring-invoices.service';
import { RecurringBillingProcessor } from './recurring-billing.processor';
import type { CommerceSubscriptionsService } from '../commerce/commerce-subscriptions.service';

class FakeClsService {
  private store: Record<string, unknown> = {};
  get<T>(key: string): T {
    return this.store[key] as T;
  }
  set(key: string, value: unknown) {
    this.store[key] = value;
  }
  run<T>(fn: () => T): T {
    return fn();
  }
}

describe('RecurringInvoicesService (LEDGER recurring invoices)', () => {
  let prisma: PrismaService;
  let service: RecurringInvoicesService;
  let cls: FakeClsService;
  let businessId: string;
  let customerId: string;
  let productId: string;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    cls = new FakeClsService();
    const tenantPrisma = new TenantPrismaService(
      prisma,
      cls as unknown as ClsService,
    );
    service = new RecurringInvoicesService(tenantPrisma, new InvoiceBuilder());
    const business = await prisma.business.create({
      data: {
        name: 'Recurring Invoice Biz',
        slug: `recurring-inv-${Date.now()}`,
        timezone: 'America/New_York',
        taxRate: '17.00',
      },
    });
    businessId = business.id;
    cls.set(CLS_KEY_BUSINESS_ID, businessId);
    customerId = (
      await prisma.customer.create({
        data: { businessId, phone: `+1${Date.now()}`, name: 'Acme Clinic' },
      })
    ).id;
    productId = (
      await prisma.product.create({
        data: {
          businessId,
          kind: 'service',
          name: 'Monthly cleaning',
          sellingPrice: '100.00',
          stockQty: 0,
        },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=0');
      const orderIds = (
        await tx.order.findMany({ where: { businessId }, select: { id: true } })
      ).map((o) => o.id);
      await tx.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
      await tx.payment.deleteMany({ where: { orderId: { in: orderIds } } });
      await tx.order.deleteMany({ where: { businessId } });
      await tx.recurringInvoiceRun.deleteMany({ where: { businessId } });
      await tx.recurringInvoiceLine.deleteMany({ where: { businessId } });
      await tx.recurringInvoice.deleteMany({ where: { businessId } });
      await tx.auditLog.deleteMany({ where: { businessId } });
      await tx.product.deleteMany({ where: { businessId } });
      await tx.customer.deleteMany({ where: { businessId } });
      await tx.business.delete({ where: { id: businessId } });
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=1');
    });
    await prisma.$disconnect();
  });

  const base = (overrides: Record<string, unknown> = {}) => ({
    customerId,
    title: 'Clinic retainer',
    frequency: 'monthly' as const,
    startDate: '2027-01-31',
    lines: [
      {
        productId,
        description: 'Monthly cleaning',
        qty: 1,
        unitPrice: '100.00',
      },
      { description: 'Supplies', qty: 3, unitPrice: '0.10' },
    ],
    ...overrides,
  });

  it('issues a real unpaid invoice with exact totals and moves the schedule on', async () => {
    const template = await service.create(businessId, null, base());
    expect(template.cycleSubtotal).toBe('100.30');
    const outcome = await service.issueDueFor(
      businessId,
      template.id,
      null,
      new Date('2027-01-31T15:00:00Z'),
    );
    expect(outcome.error).toBeUndefined();
    expect(outcome.issued).toHaveLength(1);
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: outcome.issued[0].orderId },
      include: { items: true, payments: true },
    });
    expect(order.status).toBe('completed');
    expect(order.payments).toHaveLength(0);
    expect(order.subtotal.toFixed(2)).toBe('100.30');
    // 17% of 100.30 = 17.051 -> 17.05 once, never per line.
    expect(order.tax.toFixed(2)).toBe('17.05');
    expect(order.total.toFixed(2)).toBe('117.35');
    expect(order.items).toHaveLength(2);
    const after = await service.findOne(businessId, template.id);
    expect(after.cyclesIssued).toBe(1);
    expect(after.nextRunDate.toISOString().slice(0, 10)).toBe('2027-02-28');
    expect(after.runs[0].paid).toBe(false);
  });

  it('never issues before the local date, and catches up missed months', async () => {
    const template = await service.create(
      businessId,
      null,
      base({ startDate: '2027-03-01' }),
    );
    // 2027-03-01 02:00 UTC is still Feb 28 in New York.
    const early = await service.issueDueFor(
      businessId,
      template.id,
      null,
      new Date('2027-03-01T02:00:00Z'),
    );
    expect(early.issued).toHaveLength(0);
    const late = await service.issueDueFor(
      businessId,
      template.id,
      null,
      new Date('2027-05-15T12:00:00Z'),
    );
    expect(late.issued.map((i) => i.periodDate)).toEqual([
      '2027-03-01',
      '2027-04-01',
      '2027-05-01',
    ]);
  });

  it('stops after the last cycle and marks itself ended', async () => {
    const template = await service.create(
      businessId,
      null,
      base({ startDate: '2027-01-10', maxCycles: 2 }),
    );
    const outcome = await service.issueDueFor(
      businessId,
      template.id,
      null,
      new Date('2027-12-01T12:00:00Z'),
    );
    expect(outcome.issued).toHaveLength(2);
    expect((await service.findOne(businessId, template.id)).status).toBe(
      'ended',
    );
  });

  it('concurrent runs never issue the same period twice', async () => {
    const template = await service.create(
      businessId,
      null,
      base({ startDate: '2027-02-02' }),
    );
    const now = new Date('2027-02-02T18:00:00Z');
    await Promise.all([
      service.issueDueFor(businessId, template.id, null, now),
      service.issueDueFor(businessId, template.id, null, now),
      service.issueDueFor(businessId, template.id, null, now),
    ]);
    const runs = await prisma.recurringInvoiceRun.count({
      where: { recurringInvoiceId: template.id },
    });
    expect(runs).toBe(1);
  });

  it('paused templates are skipped; issue-next works early on active ones', async () => {
    const template = await service.create(
      businessId,
      null,
      base({ startDate: '2027-06-01' }),
    );
    await service.setStatus(businessId, template.id, 'paused');
    const skipped = await service.issueDueFor(
      businessId,
      template.id,
      null,
      new Date('2027-07-01T12:00:00Z'),
    );
    expect(skipped.issued).toHaveLength(0);
    await expect(
      service.issueNext(businessId, template.id, null),
    ).rejects.toMatchObject({
      response: { code: 'RECURRING_INVOICE_NOT_ACTIVE' },
    });
    await service.setStatus(businessId, template.id, 'active');
    const early = await service.issueNext(
      businessId,
      template.id,
      null,
      new Date('2027-05-01T12:00:00Z'),
    );
    expect(early.issued.periodDate).toBe('2027-06-01');
  });

  it('rejects an unknown product and an end date before the start', async () => {
    await expect(
      service.create(
        businessId,
        null,
        base({
          lines: [
            { productId: 'nope', description: 'x', qty: 1, unitPrice: '1' },
          ],
        }),
      ),
    ).rejects.toMatchObject({
      response: { code: 'RECURRING_INVOICE_INVALID' },
    });
    await expect(
      service.create(businessId, null, base({ endDate: '2026-01-01' })),
    ).rejects.toMatchObject({
      response: { code: 'RECURRING_INVOICE_INVALID' },
    });
  });

  it('the hourly tick issues due invoices and renews due product subscriptions', async () => {
    const template = await service.create(
      businessId,
      null,
      base({ startDate: '2027-08-01' }),
    );
    const subscriptions = {
      processDueRenewals: jest
        .fn()
        .mockResolvedValue({ processed: 0, failed: 0, results: [] }),
    };
    const processor = new RecurringBillingProcessor(
      prisma,
      cls as unknown as ClsService,
      service,
      subscriptions as unknown as CommerceSubscriptionsService,
    );
    await processor.runTick(new Date('2027-08-01T16:00:00Z'));
    const runs = await prisma.recurringInvoiceRun.count({
      where: { recurringInvoiceId: template.id },
    });
    expect(runs).toBe(1);
  });
});
