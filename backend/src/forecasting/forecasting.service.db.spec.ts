import { OrderStatus, OrderType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BranchScopeService } from '../common/tenancy/branch-scope.service';
import type { AiInfraService } from '../ai/ai-infra.service';
import { ForecastingService } from './forecasting.service';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Real-database check that the forecast only ever reads the caller's own sales: another
 * business's orders, quotations and open orders never enter a range, and a branch outside the
 * caller's group is refused.
 */
describe('ForecastingService against the database (SIGNAL module 16)', () => {
  let prisma: PrismaService;
  let service: ForecastingService;
  let businessId: string;
  let otherBusinessId: string;
  let productId: string;
  const now = new Date();

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    service = new ForecastingService(prisma, new BranchScopeService(prisma), {
      completeWithData: jest.fn(),
    } as unknown as AiInfraService);
    const stamp = Date.now();
    const business = await prisma.business.create({
      data: { name: 'Forecast Test Biz', slug: `forecast-test-${stamp}` },
    });
    businessId = business.id;
    const other = await prisma.business.create({
      data: { name: 'Forecast Other Biz', slug: `forecast-other-${stamp}` },
    });
    otherBusinessId = other.id;
    const product = await prisma.product.create({
      data: { businessId, name: 'Forecast Test Coffee', stockQty: 3 },
    });
    productId = product.id;

    // 40 days of completed sales for the business under test, at midday UTC.
    for (let i = 1; i <= 40; i++) {
      const at = new Date(now.getTime() - i * DAY_MS);
      at.setUTCHours(12, 0, 0, 0);
      await prisma.order.create({
        data: {
          businessId,
          orderNo: i,
          orderType: OrderType.counter,
          status: OrderStatus.completed,
          total: 100,
          createdAt: at,
          items: {
            create: [
              { productId, name: 'Coffee', price: 50, cost: 10, qty: 2 },
            ],
          },
        },
      });
    }
    // Noise that must never be counted: a quotation and an open order here, big sales elsewhere.
    await prisma.order.create({
      data: {
        businessId,
        orderNo: 900,
        status: OrderStatus.completed,
        isQuotation: true,
        total: 99999,
        createdAt: new Date(now.getTime() - 2 * DAY_MS),
      },
    });
    await prisma.order.create({
      data: {
        businessId,
        orderNo: 901,
        status: OrderStatus.pending,
        total: 99999,
        createdAt: new Date(now.getTime() - 2 * DAY_MS),
      },
    });
    for (let i = 1; i <= 30; i++) {
      await prisma.order.create({
        data: {
          businessId: otherBusinessId,
          orderNo: i,
          status: OrderStatus.completed,
          total: 50000,
          createdAt: new Date(now.getTime() - i * DAY_MS),
        },
      });
    }
  });

  afterAll(async () => {
    const ids = [businessId, otherBusinessId];
    await prisma.orderItem.deleteMany({
      where: { order: { businessId: { in: ids } } },
    });
    await prisma.order.deleteMany({ where: { businessId: { in: ids } } });
    await prisma.product.deleteMany({ where: { businessId: { in: ids } } });
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=0');
      await tx.business.deleteMany({ where: { id: { in: ids } } });
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=1');
    });
    await prisma.$disconnect();
  });

  it('forecasts from the business’s own completed sales only', async () => {
    const result = await service.overview(businessId, 7, undefined, now);
    expect(result.revenue.reliable).toBe(true);
    // Every recorded day was exactly 100, so the middle of each day is 100 and nothing from the
    // quotation, the open order or the other business (thousands) can appear.
    for (const day of result.revenue.days) {
      expect(day.high!).toBeLessThan(1000);
      expect(day.low!).toBeGreaterThanOrEqual(0);
    }
    expect(result.orders.total.high!).toBeLessThan(50);
    expect(result.products).toHaveLength(1);
    expect(result.products[0]).toMatchObject({
      productId,
      stockQty: 3,
    });
    expect(result.products[0].forecast.reliable).toBe(true);
    // Weekly units are [0, 0, 10, 14, 14, 14, 14, 14]: the low end of the range is under the 3
    // on hand but the high end is well over it.
    expect(result.products[0].stockStatus).toBe('may_run_short');
  });

  it('refuses a branch outside the caller’s group', async () => {
    await expect(
      service.overview(businessId, 7, otherBusinessId, now),
    ).rejects.toThrow(/not part of your business group/);
  });
});
