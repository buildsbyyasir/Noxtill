import { ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PoliciesService } from '../common/policies/policies.service';
import { CAPABILITIES } from '../common/capabilities/capabilities.constants';
import { ASSISTANT_TOOLS } from '../assistant/assistant-tools';
import { WidgetsController } from './widgets.controller';
import { WidgetsService } from './widgets.service';
import { WIDGET_REGISTRY } from './widget-registry';

describe('WidgetsController', () => {
  let controller: WidgetsController;
  let service: { listRegistry: jest.Mock; getWidgetData: jest.Mock };
  let granted: Set<string>;

  beforeEach(async () => {
    service = {
      listRegistry: jest.fn(() =>
        WIDGET_REGISTRY.map((w) => ({
          key: w.key,
          title: w.title,
          category: w.category,
        })),
      ),
      getWidgetData: jest.fn().mockResolvedValue({ ok: true }),
    };
    granted = new Set(Object.values(CAPABILITIES));
    const policies = {
      actorCan: jest.fn((c: string) => Promise.resolve(granted.has(c))),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [WidgetsController],
      providers: [
        { provide: WidgetsService, useValue: service },
        { provide: PoliciesService, useValue: policies },
      ],
    }).compile();

    controller = module.get<WidgetsController>(WidgetsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('passes no days through when the query param is absent', async () => {
    await controller.data('revenue_today');
    expect(service.getWidgetData).toHaveBeenCalledWith(
      'revenue_today',
      undefined,
    );
  });

  it('parses a numeric days query param before delegating', async () => {
    await controller.data('new_customers_month', '30');
    expect(service.getWidgetData).toHaveBeenCalledWith(
      'new_customers_month',
      30,
    );
  });

  it('passes garbage days values through as NaN, leaving validation to the service', async () => {
    await controller.data('new_customers_month', 'not-a-number');
    const [, days] = service.getWidgetData.mock.calls[0] as [string, number];
    expect(Number.isNaN(days)).toBe(true);
  });

  describe('capability gate', () => {
    beforeEach(() => {
      granted = new Set(); // a staff member with none of the gated capabilities
    });

    it.each([
      ['revenue_today'],
      ['revenue_this_month'],
      ['expenses_this_month'],
      ['top_products_month'],
      ['avg_order_value_month'],
      ['credit_outstanding'],
      ['staff_leaderboard_month'],
      ['campaign_performance_month'],
      ['message_quota_usage'],
    ])('refuses %s to a role without its capability', async (key) => {
      await expect(controller.data(key)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(service.getWidgetData).not.toHaveBeenCalled();
    });

    it('still serves ungated widgets such as the order count', async () => {
      await expect(controller.data('orders_today')).resolves.toEqual({
        ok: true,
      });
    });

    it('serves profit widgets once the role holds profit.view', async () => {
      granted.add(CAPABILITIES.PROFIT_VIEW);
      await expect(controller.data('revenue_this_month')).resolves.toEqual({
        ok: true,
      });
      await expect(controller.data('credit_outstanding')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('fails closed when the capability check itself errors', async () => {
      (
        controller as unknown as { policies: { actorCan: jest.Mock } }
      ).policies.actorCan.mockRejectedValueOnce(new Error('db down'));
      await expect(controller.data('revenue_today')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('leaves gated widgets out of the registry for that role', async () => {
      const keys = (await controller.registry()).map((w) => w.key);
      expect(keys).toContain('orders_today');
      expect(keys).not.toContain('revenue_today');
      expect(keys).not.toContain('staff_leaderboard_month');
    });
  });

  it('gates every widget the AI Assistant reuses with the same capability as its tool', () => {
    const pairs: Array<[string, string]> = [
      ['revenue_today', 'get_revenue_today'],
      ['revenue_this_month', 'get_revenue_this_month'],
      ['expenses_this_month', 'get_expenses_this_month'],
      ['top_products_month', 'get_top_products_month'],
      ['credit_outstanding', 'get_credit_outstanding'],
      ['campaign_performance_month', 'get_campaign_performance'],
      ['staff_leaderboard_month', 'get_staff_leaderboard'],
      ['message_quota_usage', 'get_message_quota_usage'],
    ];
    for (const [widgetKey, toolName] of pairs) {
      const widget = WIDGET_REGISTRY.find((w) => w.key === widgetKey);
      const tool = ASSISTANT_TOOLS.find((t) => t.name === toolName);
      expect({ widgetKey, requires: widget?.requires }).toEqual({
        widgetKey,
        requires: tool?.requires,
      });
    }
  });
});
