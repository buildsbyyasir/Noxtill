import { ClsService } from 'nestjs-cls';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import {
  CLS_KEY_BUSINESS_ID,
  CLS_KEY_USER_ID,
} from '../common/tenancy/tenant.constants';
import { AuditService } from '../common/audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { AuthenticatedUser } from '../common/tenancy/auth-context';
import type { AiInfraService } from '../ai/ai-infra.service';
import type { ReviewRequestsService } from '../reviews/review-requests.service';
import { InvoiceBuilder } from '../orders/invoice-builder';
import { ProjectsContextService, todayIn } from './projects-context.service';
import { ProjectsPermissionsService } from './projects-permissions.service';
import { ProjectsLoaderService } from './projects-loader.service';
import { ProjectsService } from './projects.service';
import { ProjectTimeService } from './project-time.service';
import { ProjectSettingsService } from './project-settings.service';
import { ProjectHooksService } from './project-hooks.service';
import {
  PROJECT_BILLING_ERRORS,
  ProjectBillingService,
  amountForMinutes,
} from './project-billing.service';

class FakeClsService {
  private store: Record<string, unknown> = {};
  get<T>(key: string): T {
    return this.store[key] as T;
  }
  set(key: string, value: unknown) {
    this.store[key] = value;
  }
}

const codeOf = (e: unknown) =>
  ((e as { getResponse?: () => { code?: string } }).getResponse?.() ?? {}).code;

describe('amountForMinutes', () => {
  it('rounds half-up to cents once, on the whole line', () => {
    const rate = new Prisma.Decimal('75.50');
    // 50 min = 62.9166… → 62.92; 70 min = 88.0833… → 88.08 (not 62.92 + 25.17)
    expect(amountForMinutes(50, rate).toFixed(2)).toBe('62.92');
    expect(amountForMinutes(70, rate).toFixed(2)).toBe('88.08');
    expect(amountForMinutes(1, new Prisma.Decimal('0.30')).toFixed(2)).toBe(
      '0.01',
    );
    expect(amountForMinutes(90, new Prisma.Decimal('100')).toFixed(2)).toBe(
      '150.00',
    );
  });
});

describe('Project hours to invoice (real DB)', () => {
  let prisma: PrismaService;
  let cls: FakeClsService;
  let businessId: string;
  let owner: AuthenticatedUser;
  let ownerBu: string;
  let customerId: string;
  let projects: ProjectsService;
  let time: ProjectTimeService;
  let settings: ProjectSettingsService;
  let billing: ProjectBillingService;
  let today: string;
  let seq = 0;
  const stamp = Date.now();

  const as = () => {
    cls.set(CLS_KEY_BUSINESS_ID, businessId);
    cls.set(CLS_KEY_USER_ID, owner.sub);
  };

  /** Approved entry written directly, for setups the workflow can't make (no bill rate). */
  const rawEntry = (
    projectId: string,
    minutes: number,
    extra: Partial<Prisma.ProjectTimeEntryUncheckedCreateInput> = {},
  ) =>
    prisma.projectTimeEntry.create({
      data: {
        businessId,
        number: `TB-${stamp}-${++seq}`,
        businessUserId: ownerBu,
        projectId,
        date: new Date(`${today}T00:00:00.000Z`),
        minutes,
        billable: true,
        billRateSnapshot: new Prisma.Decimal('75.50'),
        status: 'approved',
        ...extra,
      },
    });

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    cls = new FakeClsService();
    const tenant = new TenantPrismaService(
      prisma,
      cls as unknown as ClsService,
    );
    const business = await prisma.business.create({
      data: {
        name: 'Billing Test Biz',
        slug: `billing-test-${stamp}`,
        currency: 'USD',
        timezone: 'UTC',
      },
    });
    businessId = business.id;
    const u = await prisma.user.create({
      data: {
        name: 'Bea Owner',
        email: `bill-owner-${stamp}@example.com`,
        passwordHash: 'x',
      },
    });
    ownerBu = (
      await prisma.businessUser.create({
        data: { businessId, userId: u.id, role: Role.owner, hourlyRate: 40 },
      })
    ).id;
    customerId = (
      await prisma.customer.create({
        data: {
          businessId,
          name: 'Acme Client',
          phone: `+1556${String(stamp).slice(-7)}`,
        },
      })
    ).id;
    owner = { sub: u.id, businessId, role: Role.owner, capabilities: [] };
    today = todayIn('UTC');
    as();

    const audit = new AuditService(tenant, cls as unknown as ClsService);
    const ctx = new ProjectsContextService(
      prisma,
      tenant,
      cls as unknown as ClsService,
      audit,
      new NotificationsService(tenant),
    );
    const perms = new ProjectsPermissionsService(prisma, ctx);
    const loader = new ProjectsLoaderService(prisma, ctx, perms);
    const hooks = new ProjectHooksService(prisma, ctx, {
      create: jest.fn(() => Promise.resolve({ id: 'r1' })),
    } as unknown as ReviewRequestsService);
    projects = new ProjectsService(prisma, ctx, loader, perms, hooks, {
      createMessage: jest.fn(),
    } as unknown as AiInfraService);
    time = new ProjectTimeService(prisma, ctx, loader, perms);
    settings = new ProjectSettingsService(prisma, ctx, perms);
    billing = new ProjectBillingService(
      ctx,
      loader,
      perms,
      new InvoiceBuilder(),
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('bills only approved, billable, unbilled hours, one rounding per line, and never twice', async () => {
    as();
    await settings.setBillRate(owner, ownerBu, 75.5);
    const p = await projects.create(owner, {
      name: 'Website rebuild',
      status: 'Active',
      customerId,
    });
    const approved: string[] = [];
    for (const hours of [0.5, 0.5]) {
      const e = await time.add(owner, {
        projectId: p.id,
        date: today,
        hours,
        billable: true,
      });
      await time.submit(owner, e.id);
      await time.decide(owner, [e.id], 'approved');
      approved.push(e.id);
    }
    // Not billable, still submitted, and a draft: none of these may be billed.
    const nb = await time.add(owner, {
      projectId: p.id,
      date: today,
      hours: 3,
      billable: false,
    });
    await time.submit(owner, nb.id);
    await time.decide(owner, [nb.id], 'approved');
    const pending = await time.add(owner, {
      projectId: p.id,
      date: today,
      hours: 2,
      billable: true,
    });
    await time.submit(owner, pending.id);
    await time.add(owner, {
      projectId: p.id,
      date: today,
      hours: 4,
      billable: true,
    });
    // One approved entry without a bill rate is reported, not billed.
    const noRate = await rawEntry(p.id, 45, { billRateSnapshot: null });

    const preview = await billing.preview(owner, p.id);
    expect(preview.project.hasCustomer).toBe(true);
    expect(preview.lines).toHaveLength(1);
    expect(preview.lines[0].minutes).toBe(60);
    expect(preview.lines[0].rate).toBe('75.50');
    expect(preview.lines[0].amount).toBe('75.50');
    expect(preview.subtotal).toBe('75.50');
    expect(preview.missingRate.map((m) => m.id)).toEqual([noRate.id]);
    expect(preview.entries.map((e) => e.id).sort()).toEqual(
      [...approved, noRate.id].sort(),
    );

    const res = await billing.invoice(owner, p.id, {});
    expect(res.total).toBe('75.50');
    expect(res.entriesBilled).toBe(2);
    expect(res.minutesBilled).toBe(60);
    expect(res.skippedWithoutRate).toBe(1);

    const order = await prisma.order.findUniqueOrThrow({
      where: { id: res.orderId },
      include: { items: true, payments: true },
    });
    expect(order.customerId).toBe(customerId);
    expect(order.status).toBe('completed');
    expect(order.payments).toHaveLength(0);
    expect(Number(order.total)).toBe(75.5);
    expect(order.items).toHaveLength(1);

    const rows = await prisma.projectTimeEntry.findMany({
      where: { id: { in: [...approved, nb.id, pending.id, noRate.id] } },
    });
    for (const r of rows) {
      expect(r.invoiceOrderId).toBe(
        approved.includes(r.id) ? res.orderId : null,
      );
    }

    // Second press: nothing left with a rate, so nothing is billed again.
    let caught: unknown = null;
    try {
      await billing.invoice(owner, p.id, {});
    } catch (e) {
      caught = e;
    }
    expect(codeOf(caught)).toBe(PROJECT_BILLING_ERRORS.NOTHING_TO_BILL);
    const after = await billing.preview(owner, p.id);
    expect(after.lines).toHaveLength(0);
    expect(after.invoices).toEqual([{ orderId: res.orderId, minutes: 60 }]);
  });

  it('rounds each grouped line once', async () => {
    as();
    const p = await projects.create(owner, {
      name: 'Rounding',
      status: 'Active',
      customerId,
    });
    await rawEntry(p.id, 50);
    await rawEntry(p.id, 20);
    await rawEntry(p.id, 30, { billRateSnapshot: new Prisma.Decimal('120') });
    const res = await billing.invoice(owner, p.id, {});
    // 70 min × 75.50 = 88.08 and 30 min × 120 = 60.00 → 148.08
    expect(res.total).toBe('148.08');
    const items = await prisma.orderItem.findMany({
      where: { orderId: res.orderId },
    });
    expect(items.map((i) => Number(i.price)).sort((a, b) => a - b)).toEqual([
      60, 88.08,
    ]);
  });

  it('bills only the chosen entries and refuses ones already billed', async () => {
    as();
    const p = await projects.create(owner, {
      name: 'Pick',
      status: 'Active',
      customerId,
    });
    const a = await rawEntry(p.id, 60);
    const b = await rawEntry(p.id, 60);
    const first = await billing.invoice(owner, p.id, { entryIds: [a.id] });
    expect(first.entriesBilled).toBe(1);
    let caught: unknown = null;
    try {
      await billing.invoice(owner, p.id, { entryIds: [a.id, b.id] });
    } catch (e) {
      caught = e;
    }
    expect(codeOf(caught)).toBe(PROJECT_BILLING_ERRORS.ALREADY_BILLED);
    const still = await prisma.projectTimeEntry.findUniqueOrThrow({
      where: { id: b.id },
    });
    expect(still.invoiceOrderId).toBeNull();
  });

  it('needs a customer on the project', async () => {
    as();
    const p = await projects.create(owner, {
      name: 'No client',
      status: 'Active',
    });
    await rawEntry(p.id, 60);
    let caught: unknown = null;
    try {
      await billing.invoice(owner, p.id, {});
    } catch (e) {
      caught = e;
    }
    expect(codeOf(caught)).toBe(PROJECT_BILLING_ERRORS.NO_CUSTOMER);
  });

  it('two people billing at once produce exactly one invoice', async () => {
    as();
    const p = await projects.create(owner, {
      name: 'Race',
      status: 'Active',
      customerId,
    });
    for (let i = 0; i < 4; i++) await rawEntry(p.id, 30);
    const results = await Promise.allSettled([
      billing.invoice(owner, p.id, {}),
      billing.invoice(owner, p.id, {}),
    ]);
    const ok = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r) => r.status === 'rejected');
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect([
      PROJECT_BILLING_ERRORS.NOTHING_TO_BILL,
      PROJECT_BILLING_ERRORS.ALREADY_BILLED,
    ]).toContain(codeOf(failed[0].reason));
    const orderIds = new Set(
      (
        await prisma.projectTimeEntry.findMany({ where: { projectId: p.id } })
      ).map((e) => e.invoiceOrderId),
    );
    expect(orderIds.size).toBe(1);
    expect([...orderIds][0]).toBe(
      (ok[0] as PromiseFulfilledResult<{ orderId: string }>).value.orderId,
    );
  });
});
