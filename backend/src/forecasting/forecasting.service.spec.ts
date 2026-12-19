import { HttpException } from '@nestjs/common';
import { OrderStatus, ProductKind } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import type { BranchScopeService } from '../common/tenancy/branch-scope.service';
import type { AiInfraService } from '../ai/ai-infra.service';
import type { CreateMessageResult } from '../ai/ai-message.types';
import { resolveRoute } from '../ai/routing/ai-operations';
import { KIND_TO_OPERATION } from '../usage/usage.constants';
import { KIND_TO_FEATURE } from '../ai/ai-infra.constants';
import { gatedModuleForApiPath } from '../business-modules/business-modules.constants';
import { addDays } from './forecast-math.util';
import { FORECAST_EXPLAIN_KIND } from './forecasting.constants';
import {
  ForecastingService,
  extractNumbers,
  unsourcedNumbers,
} from './forecasting.service';

const NOW = new Date('2026-12-19T15:00:00Z'); // Saturday, 10:00 in New York

interface FakeOrder {
  total: number;
  createdAt: Date;
  items: { productId: string | null; name: string; qty: number }[];
}

/** One completed sale a day for 56 days before NOW, busier on Saturdays, each selling a coffee. */
function steadyOrders(): FakeOrder[] {
  const orders: FakeOrder[] = [];
  for (let i = 1; i <= 56; i++) {
    const at = new Date(NOW.getTime() - i * 24 * 60 * 60 * 1000);
    const saturday = at.getUTCDay() === 6;
    orders.push({
      total: (saturday ? 240 : 80) + (i % 5) * 4,
      createdAt: at,
      items: [{ productId: 'p-coffee', name: 'Coffee', qty: 2 + (i % 3) }],
    });
  }
  return orders;
}

interface OrderQuery {
  where: {
    businessId: unknown;
    status: unknown;
    isQuotation: unknown;
    createdAt: { gte: Date; lt: Date };
  };
}

function build(
  orders: FakeOrder[],
  opts: { stockQty?: number; aiText?: string | Error } = {},
) {
  const orderFindMany = jest.fn((_query: OrderQuery) =>
    Promise.resolve(orders),
  );
  const prisma = {
    business: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { id: 'biz-1', currency: 'USD', timezone: 'America/New_York' },
        ]),
    },
    order: { findMany: orderFindMany },
    product: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'p-coffee',
          name: 'Coffee',
          kind: ProductKind.product,
          stockQty: opts.stockQty ?? 1000,
        },
      ]),
    },
  } as unknown as PrismaService;
  const branchScope = {
    resolveIds: jest.fn().mockResolvedValue(['biz-1']),
  } as unknown as BranchScopeService;
  const completeWithData = jest.fn(
    (
      _businessId: string,
      _kind: string,
      _instructions: string,
      _data: Record<string, unknown>,
      options: { validate?: (r: CreateMessageResult) => void },
    ): Promise<string> => {
      if (opts.aiText instanceof Error) return Promise.reject(opts.aiText);
      const text = opts.aiText ?? '{"summary":"ok","points":[]}';
      // The real router runs the validator before returning a model's answer.
      try {
        options.validate?.({
          content: [{ type: 'text', text }],
        } as unknown as CreateMessageResult);
      } catch (error) {
        return Promise.reject(
          error instanceof Error ? error : new Error('invalid'),
        );
      }
      return Promise.resolve(text);
    },
  );
  const aiInfra = { completeWithData } as unknown as AiInfraService;
  return {
    service: new ForecastingService(prisma, branchScope, aiInfra),
    orderFindMany,
    completeWithData,
  };
}

describe('ForecastingService (SIGNAL module 16)', () => {
  it('is gated by its own module switch and billed as its own credit operation', () => {
    expect(gatedModuleForApiPath('/api/v1/forecasting/overview')).toBe(
      'forecasting',
    );
    expect(gatedModuleForApiPath('/api/v1/forecasting/explain')).toBe(
      'forecasting',
    );
    expect(KIND_TO_OPERATION[FORECAST_EXPLAIN_KIND]).toMatchObject({
      code: 'forecasting.explanation',
      module: 'AI Forecasting',
    });
    expect(KIND_TO_FEATURE[FORECAST_EXPLAIN_KIND]).toBe('insights');
    // Putting ranges into words is not Hard-tier reasoning.
    expect(resolveRoute(FORECAST_EXPLAIN_KIND).route).toBe('medium');
  });

  it('reads only completed, non-quotation sales of the resolved scope', async () => {
    const { service, orderFindMany } = build(steadyOrders());
    await service.overview('biz-1', 7, undefined, NOW);
    const where = orderFindMany.mock.calls[0][0].where;
    expect(where.businessId).toEqual({ in: ['biz-1'] });
    expect(where.status).toBe(OrderStatus.completed);
    expect(where.isQuotation).toBe(false);
    expect(where.createdAt.lt).toEqual(NOW);
  });

  it('returns sales, orders and product demand as ranges, starting today in the business’s time zone', async () => {
    const { service } = build(steadyOrders());
    const result = await service.overview('biz-1', 14, undefined, NOW);
    expect(result.firstDay).toBe('2026-12-19');
    expect(result.lastDay).toBe(addDays('2026-12-19', 13));
    expect(result.revenue.reliable).toBe(true);
    expect(result.revenue.days).toHaveLength(14);
    for (const range of [result.revenue.total, result.orders.total]) {
      expect(range.low).not.toBeNull();
      expect(range.high).not.toBeNull();
      expect(range.low!).toBeLessThanOrEqual(range.expected!);
      expect(range.high!).toBeGreaterThanOrEqual(range.expected!);
    }
    expect(result.products).toHaveLength(1);
    expect(result.products[0]).toMatchObject({
      productId: 'p-coffee',
      stockQty: 1000,
      stockStatus: 'covered',
    });
    expect(result.products[0].forecast.reliable).toBe(true);
    expect(result.disclosures.join(' ')).toContain('America/New_York');
  });

  it('flags stock that may not cover the demand range', async () => {
    const { service } = build(steadyOrders(), { stockQty: 1 });
    const result = await service.overview('biz-1', 14, undefined, NOW);
    expect(result.products[0].stockStatus).toBe('likely_short');
  });

  it('shows no figures for a business with too little history', async () => {
    const { service } = build(steadyOrders().slice(0, 5));
    const result = await service.overview('biz-1', 7, undefined, NOW);
    expect(result.revenue.reliable).toBe(false);
    expect(result.revenue.total.expected).toBeNull();
    expect(result.orders.total.low).toBeNull();
    expect(result.products[0].forecast.reliable).toBe(false);
    expect(result.products[0].stockStatus).toBeNull();
  });

  it('does not call the AI or spend credits when there is nothing reliable to explain', async () => {
    const { service, completeWithData } = build(steadyOrders().slice(0, 5));
    const result = await service.explain('biz-1', 7, undefined, NOW);
    expect(result.available).toBe(false);
    expect(result.reason).toMatch(/No AI credits were used/);
    expect(completeWithData).not.toHaveBeenCalled();
  });

  it('sends the model only ranges, never a middle value, as quoted data', async () => {
    const { service, completeWithData } = build(steadyOrders());
    const overview = await service.overview('biz-1', 7, undefined, NOW);
    await service.explain('biz-1', 7, undefined, NOW);
    const [, kind, instructions, data] = completeWithData.mock.calls[0];
    expect(kind).toBe('forecast_explain');
    expect(instructions).toMatch(/Never state a single expected value/);
    const serialized = JSON.stringify(data);
    expect(serialized).not.toContain('expected');
    expect(data).toMatchObject({
      forecast: {
        salesTotal: {
          low: overview.revenue.total.low,
          high: overview.revenue.total.high,
        },
      },
    });
  });

  it('returns an explanation that quotes only the forecast’s own figures', async () => {
    const probe = build(steadyOrders());
    const ov = await probe.service.overview('biz-1', 7, undefined, NOW);
    const text = JSON.stringify({
      summary: `Sales over the next 7 days should land between ${ov.revenue.total.low} and ${ov.revenue.total.high}.`,
      points: ['Each range holds about 8 in 10 outcomes.'],
    });
    const { service } = build(steadyOrders(), { aiText: text });
    const result = await service.explain('biz-1', 7, undefined, NOW);
    expect(result.available).toBe(true);
    expect(result.summary).toContain(String(ov.revenue.total.low));
    expect(result.points).toEqual(['Each range holds about 8 in 10 outcomes.']);
  });

  it('refuses an explanation that invents a number', async () => {
    const text = JSON.stringify({
      summary: 'You will make about 123456 next week.',
      points: [],
    });
    const { service } = build(steadyOrders(), { aiText: text });
    await expect(
      service.explain('biz-1', 7, undefined, NOW),
    ).rejects.toMatchObject({
      response: { code: 'FORECAST_AI_UNAVAILABLE' },
    });
  });

  it('turns a provider failure into an honest error that leaves the ranges alone', async () => {
    const { service } = build(steadyOrders(), {
      aiText: new Error('upstream timeout'),
    });
    const error = await service
      .explain('biz-1', 7, undefined, NOW)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(503);
    expect(JSON.stringify((error as HttpException).getResponse())).toContain(
      'The ranges above are unaffected',
    );
  });

  it('matches numbers with thousands separators and dates against the source', () => {
    expect(extractNumbers('between 1,234.5 and 2,000')).toEqual([1234.5, 2000]);
    expect(
      unsourcedNumbers(
        'From December 19 to 2026-12-25, between 1,234.5 and 9',
        {
          firstDay: '2026-12-19',
          lastDay: '2026-12-25',
          low: 1234.5,
        },
      ),
    ).toEqual([9]);
  });
});
