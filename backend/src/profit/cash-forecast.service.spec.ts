import { ClsService } from 'nestjs-cls';
import { PrismaService } from '../prisma/prisma.service';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { BranchScopeService } from '../common/tenancy/branch-scope.service';
import { CLS_KEY_BUSINESS_ID } from '../common/tenancy/tenant.constants';
import { CashForecastService } from './cash-forecast.service';
import { RecurringObligationsService } from './recurring-obligations.service';
import {
  OrderStatus,
  OrderType,
  RecurringObligationFrequency,
} from '@prisma/client';

class FakeClsService {
  private store: Record<string, unknown> = {};
  get<T>(key: string): T {
    return this.store[key] as T;
  }
  set(key: string, value: unknown) {
    this.store[key] = value;
  }
}

describe('CashForecastService (UPD-BE-078)', () => {
  let prisma: PrismaService;
  let forecast: CashForecastService;
  let obligations: RecurringObligationsService;
  let businessId: string;
  let branchBusinessId: string;
  let unrelatedBusinessId: string;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();

    const cls = new FakeClsService();
    const tenantPrisma = new TenantPrismaService(
      prisma,
      cls as unknown as ClsService,
    );
    forecast = new CashForecastService(prisma, new BranchScopeService(prisma));
    obligations = new RecurringObligationsService(tenantPrisma);

    const business = await prisma.business.create({
      data: {
        name: 'Cash Forecast Test Biz',
        slug: `cash-forecast-test-${Date.now()}`,
      },
    });
    businessId = business.id;
    cls.set(CLS_KEY_BUSINESS_ID, businessId);

    const branch = await prisma.business.create({
      data: {
        name: 'Cash Forecast Test Branch',
        slug: `cash-forecast-branch-${Date.now()}`,
        parentId: businessId,
      },
    });
    branchBusinessId = branch.id;
    const unrelated = await prisma.business.create({
      data: {
        name: 'Cash Forecast Unrelated Business',
        slug: `cash-forecast-unrelated-${Date.now()}`,
      },
    });
    unrelatedBusinessId = unrelated.id;
  });

  afterAll(async () => {
    const fixtureBusinessIds = [
      businessId,
      branchBusinessId,
      unrelatedBusinessId,
    ];
    await prisma.recurringObligation.deleteMany({
      where: { businessId: { in: fixtureBusinessIds } },
    });
    await prisma.order.deleteMany({
      where: { businessId: { in: fixtureBusinessIds } },
    });
    await prisma.expense.deleteMany({
      where: { businessId: { in: fixtureBusinessIds } },
    });
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=0');
      await tx.business.deleteMany({
        where: { id: { in: fixtureBusinessIds } },
      });
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=1');
    });
    await prisma.$disconnect();
  });

  it('projects real average daily revenue/expense and places a real recurring obligation on its exact due date', async () => {
    // Real trailing revenue: 3000 total over the last 30 days -> 100/day average.
    await prisma.order.create({
      data: {
        businessId,
        orderNo: 1,
        orderType: OrderType.counter,
        status: OrderStatus.completed,
        total: 3000,
        createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      },
    });
    // Real trailing expense: 600 total -> 20/day average.
    await prisma.expense.create({
      data: {
        businessId,
        description: 'Rent-adjacent test expense',
        category: 'utilities',
        amount: 600,
        incurredOn: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      },
    });

    const inThreeDays = new Date();
    inThreeDays.setUTCDate(inThreeDays.getUTCDate() + 3);
    await obligations.create(businessId, {
      name: 'Software subscription',
      amount: 500,
      frequency: RecurringObligationFrequency.monthly,
      nextDueDate: inThreeDays.toISOString().slice(0, 10),
    });

    const result = await forecast.forecast(businessId, 10);
    expect(result.dailyAvgRevenue).toBe(100);
    expect(result.dailyAvgExpense).toBe(20);

    const dueDay = result.projection[3];
    expect(dueDay.obligationsDue).toBe(500);
    expect(dueDay.netFlow).toBe(100 - (20 + 500));

    const notDueDay = result.projection[1];
    expect(notDueDay.obligationsDue).toBe(0);
  });

  it('flags a real shortfall date once cumulative net flow goes negative', async () => {
    const result = await forecast.forecast(businessId, 10);
    expect(result.shortfallDates.length).toBeGreaterThan(0);
    expect(result.shortfallDates).toContain(result.projection[3].date);
  });

  it('says the range cannot be sized when only a few days have any recorded money', async () => {
    const result = await forecast.forecast(businessId, 10);
    expect(result.uncertainty.reliable).toBe(false);
    expect(result.uncertainty.activeDays).toBeLessThan(7);
    expect(result.uncertainty.basis).toMatch(/too few/);
    expect(result.projection[0].cumulativeLow).toBeNull();
    expect(result.projection[0].cumulativeHigh).toBeNull();
    expect(result.possibleShortfallDates).toEqual([]);
  });

  it('draws a range around the projection that widens with distance once there is enough history', async () => {
    const day = 24 * 60 * 60 * 1000;
    const amounts = [80, 220, 50, 300, 120, 90, 260, 140];
    for (let i = 0; i < amounts.length; i++) {
      await prisma.order.create({
        data: {
          businessId,
          orderNo: 100 + i,
          orderType: OrderType.counter,
          status: OrderStatus.completed,
          total: amounts[i],
          createdAt: new Date(Date.now() - (i + 8) * day),
        },
      });
    }

    const result = await forecast.forecast(businessId, 10);
    expect(result.uncertainty.reliable).toBe(true);
    expect(result.uncertainty.coverage).toBe(0.8);
    expect(result.uncertainty.dailyNetStdDev).toBeGreaterThan(0);

    const first = result.projection[0];
    const last = result.projection[9];
    expect(first.cumulativeLow!).toBeLessThan(first.cumulativeNet);
    expect(first.cumulativeHigh!).toBeGreaterThan(first.cumulativeNet);
    const firstWidth = first.cumulativeHigh! - first.cumulativeLow!;
    const lastWidth = last.cumulativeHigh! - last.cumulativeLow!;
    expect(lastWidth).toBeGreaterThan(firstWidth);
    // Every certain shortfall is also a possible one.
    for (const d of result.shortfallDates) {
      expect(result.possibleShortfallDates).toContain(d);
    }

    // Later tests average this business's history, so take these orders back out.
    await prisma.order.deleteMany({
      where: {
        businessId,
        orderNo: { gte: 100, lt: 100 + amounts.length },
      },
    });
  });

  it('aggregates a validated same-currency branch group without including unrelated businesses', async () => {
    const recordedAt = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);
    await prisma.order.create({
      data: {
        businessId: branchBusinessId,
        orderNo: 2001,
        orderType: OrderType.counter,
        status: OrderStatus.completed,
        total: 600,
        createdAt: recordedAt,
      },
    });
    await prisma.expense.create({
      data: {
        businessId: branchBusinessId,
        description: 'Branch test expense',
        category: 'utilities',
        amount: 300,
        incurredOn: recordedAt,
      },
    });
    await prisma.order.create({
      data: {
        businessId: unrelatedBusinessId,
        orderNo: 3001,
        orderType: OrderType.counter,
        status: OrderStatus.completed,
        total: 30_000,
        createdAt: recordedAt,
      },
    });

    const result = await forecast.forecast(businessId, 10, 'all');
    expect(result.dailyAvgRevenue).toBe(120);
    expect(result.dailyAvgExpense).toBe(30);
  });

  it('refuses a branch group whose currencies differ', async () => {
    const foreignCurrencyBranch = await prisma.business.create({
      data: {
        name: 'Cash Forecast Foreign Currency Branch',
        slug: `cash-forecast-foreign-${Date.now()}`,
        parentId: businessId,
        currency: 'EUR',
      },
    });

    await expect(
      forecast.forecast(businessId, 10, 'all'),
    ).rejects.toMatchObject({
      response: { code: 'CASH_FORECAST_CURRENCY_SCOPE_UNSUPPORTED' },
      status: 422,
    });

    await prisma.business.delete({ where: { id: foreignCurrencyBranch.id } });
  });

  it('an inactive obligation is excluded from the projection', async () => {
    const inTwoDays = new Date();
    inTwoDays.setUTCDate(inTwoDays.getUTCDate() + 2);
    const inactive = await obligations.create(businessId, {
      name: 'Cancelled obligation',
      amount: 9999,
      frequency: RecurringObligationFrequency.weekly,
      nextDueDate: inTwoDays.toISOString().slice(0, 10),
    });
    await obligations.update(inactive.id, { active: false });

    const result = await forecast.forecast(businessId, 10);
    const day = result.projection[2];
    expect(day.obligationsDue).toBeLessThan(9999);
  });
});
