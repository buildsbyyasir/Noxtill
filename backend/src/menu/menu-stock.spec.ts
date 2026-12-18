import { ClsService } from 'nestjs-cls';
import { Prisma } from '@prisma/client';
import { PoliciesService } from '../common/policies/policies.service';
import { CapabilitiesService } from '../common/capabilities/capabilities.service';
import { PrismaService } from '../prisma/prisma.service';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { CLS_KEY_BUSINESS_ID } from '../common/tenancy/tenant.constants';
import { OrdersService } from '../orders/orders.service';
import { SendGateService } from '../messaging/send-gate.service';
import { ReviewRequestsService } from '../reviews/review-requests.service';
import { ReferralsService } from '../marketing/referrals.service';
import { CouponsService } from '../marketing/coupons.service';
import { VouchersService } from '../marketing/vouchers.service';
import { LoyaltyService } from '../customers/loyalty.service';
import { ActivityService } from '../activity/activity.service';
import { CashRegisterService } from '../cash-register/cash-register.service';
import { MenuService } from './menu.service';
import { MenuStockService, menuUnitPrice } from './menu-stock.service';
import { MENU_ERROR_CODES } from './menu.constants';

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
async function codeFrom(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return codeOf(e);
  }
  return null;
}

describe('menuUnitPrice', () => {
  it('adds option deltas exactly and never goes below zero', () => {
    expect(menuUnitPrice('8.50', new Prisma.Decimal('3.35'))).toBe(11.85);
    expect(menuUnitPrice('0.10', new Prisma.Decimal('0.20'))).toBe(0.3);
    expect(menuUnitPrice('2.00', new Prisma.Decimal('-3.00'))).toBe(0);
    expect(menuUnitPrice('8.50', new Prisma.Decimal('1'), 7)).toBe(7);
  });
});

describe('Recipe stock and menu options on the sale path (real DB)', () => {
  let prisma: PrismaService;
  let orders: OrdersService;
  let menu: MenuService;
  let tenant: TenantPrismaService;
  let businessId: string;
  let burgerId: string;
  let friesId: string;
  const ing: Record<string, string> = {};
  const mod: Record<string, string> = {};

  const onHand = async (name: string) =>
    new Prisma.Decimal(
      (await prisma.ingredient.findUniqueOrThrow({ where: { id: ing[name] } }))
        .onHandQty,
    ).toString();
  const setPolicies = (p: Record<string, unknown>) =>
    prisma.business.update({
      where: { id: businessId },
      data: { policies: p as never },
    });
  const sale = (qty: number, modifierIds?: string[], productId = burgerId) =>
    orders.createSale(businessId, {
      items: [{ productId, qty, modifierIds }],
      payment: { method: 'cash' },
    });

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    const cls = new FakeClsService();
    tenant = new TenantPrismaService(prisma, cls as unknown as ClsService);
    orders = new OrdersService(
      tenant,
      cls as unknown as ClsService,
      { send: jest.fn() } as unknown as SendGateService,
      {
        scheduleSend: jest.fn().mockResolvedValue(undefined),
      } as unknown as ReviewRequestsService,
      {
        issueRewardIfEligible: jest.fn().mockResolvedValue(undefined),
      } as unknown as ReferralsService,
      { validateAndApply: jest.fn() } as unknown as CouponsService,
      { validateAndApply: jest.fn() } as unknown as VouchersService,
      {
        issueStampIfEligible: jest.fn().mockResolvedValue(undefined),
      } as unknown as LoyaltyService,
      {
        record: jest.fn().mockResolvedValue(undefined),
      } as unknown as ActivityService,
      {
        recordSaleMovement: jest.fn().mockResolvedValue(undefined),
      } as unknown as CashRegisterService,
      new PoliciesService(
        prisma,
        cls as unknown as ClsService,
        {} as unknown as CapabilitiesService,
      ),
      new MenuStockService(),
    );
    menu = new MenuService(tenant, cls as unknown as ClsService);

    const business = await prisma.business.create({
      data: {
        name: 'Menu Stock Test Biz',
        slug: `menu-stock-test-${Date.now()}`,
        taxRate: 0,
      },
    });
    businessId = business.id;
    cls.set(CLS_KEY_BUSINESS_ID, businessId);

    // No product stock at all: a recipe item sells from its ingredients.
    burgerId = (
      await prisma.product.create({
        data: {
          businessId,
          kind: 'product',
          name: 'Burger',
          costPrice: 0,
          sellingPrice: '8.50',
          stockQty: 0,
        },
      })
    ).id;
    friesId = (
      await prisma.product.create({
        data: {
          businessId,
          kind: 'product',
          name: 'Fries',
          costPrice: 1,
          sellingPrice: '3.00',
          stockQty: 50,
        },
      })
    ).id;

    for (const [name, unit, qty, cost] of [
      ['Bun', 'pcs', '10', '0.4000'],
      ['Patty', 'pcs', '10', '1.2000'],
      ['Cheese', 'kg', '1.000', '12.5000'],
      ['Onion', 'kg', '0.500', '2.0000'],
    ]) {
      ing[name] = (
        await menu.createIngredient({
          name,
          unit,
          onHandQty: qty,
          costPerUnit: cost,
        })
      ).id;
    }
    await menu.setRecipe(burgerId, {
      lines: [
        { ingredientId: ing.Bun, qty: '1' },
        { ingredientId: ing.Patty, qty: '1' },
        { ingredientId: ing.Cheese, qty: '0.025' },
        { ingredientId: ing.Onion, qty: '0.020' },
      ],
    });
    const saved = await menu.saveModifiers(burgerId, {
      groups: [
        {
          name: 'Size',
          minSelect: 1,
          maxSelect: 1,
          modifiers: [
            { name: 'Regular', priceDelta: '0' },
            {
              name: 'Double',
              priceDelta: '2.75',
              ingredients: [
                { ingredientId: ing.Patty, qtyDelta: '1' },
                { ingredientId: ing.Cheese, qtyDelta: '0.025' },
              ],
            },
          ],
        },
        {
          name: 'Extras',
          minSelect: 0,
          maxSelect: 0,
          modifiers: [
            {
              name: 'Extra cheese',
              priceDelta: '0.60',
              ingredients: [{ ingredientId: ing.Cheese, qtyDelta: '0.025' }],
            },
            {
              name: 'No onion',
              priceDelta: '0',
              ingredients: [{ ingredientId: ing.Onion, qtyDelta: '-0.020' }],
            },
          ],
        },
      ],
    });
    for (const g of saved.groups)
      for (const m of g.modifiers) mod[m.name] = m.id;
    // Fries has its own option, to prove options can't cross items.
    const fries = await menu.saveModifiers(friesId, {
      groups: [
        {
          name: 'Salt',
          minSelect: 0,
          maxSelect: 1,
          modifiers: [{ name: 'Sea salt', priceDelta: '0.10' }],
        },
      ],
    });
    mod['Sea salt'] = fries.groups[0].modifiers[0].id;
  });

  afterAll(async () => {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=0');
      for (const t of [
        'ingredient_movements',
        'modifier_ingredients',
        'modifiers',
        'modifier_groups',
        'recipe_lines',
        'ingredients',
        'stock_movements',
      ]) {
        await tx.$executeRawUnsafe(
          `DELETE FROM ${t} WHERE business_id = ?`,
          businessId,
        );
      }
      await tx.$executeRawUnsafe(
        'DELETE p FROM payments p JOIN orders o ON o.id = p.order_id WHERE o.business_id = ?',
        businessId,
      );
      await tx.$executeRawUnsafe(
        'DELETE oi FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.business_id = ?',
        businessId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM orders WHERE business_id = ?',
        businessId,
      );
      await tx.$executeRawUnsafe(
        'DELETE FROM products WHERE business_id = ?',
        businessId,
      );
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=1');
    });
    await prisma.$disconnect();
  });

  it('sells a recipe item with options: exact price, snapshot, ingredients out in the same sale', async () => {
    const order = await sale(2, [
      mod['No onion'],
      mod['Extra cheese'],
      mod.Double,
    ]);
    const item = order.items[0];
    // 8.50 + 2.75 + 0.60
    expect(Number(item.price)).toBe(11.85);
    expect(Number(order.total)).toBe(23.7);
    expect(item.modifiers).toEqual([
      expect.objectContaining({
        groupName: 'Size',
        name: 'Double',
        priceDelta: '2.75',
      }),
      expect.objectContaining({
        groupName: 'Extras',
        name: 'Extra cheese',
        priceDelta: '0.60',
      }),
      expect.objectContaining({
        groupName: 'Extras',
        name: 'No onion',
        priceDelta: '0.00',
      }),
    ]);
    // Cost of one: bun 0.40 + 2 patties 2.40 + 0.075 kg cheese 0.9375 → 3.74
    expect(Number(item.cost)).toBe(3.74);

    expect(await onHand('Bun')).toBe('8');
    expect(await onHand('Patty')).toBe('6');
    expect(await onHand('Cheese')).toBe('0.85');
    expect(await onHand('Onion')).toBe('0.5');
    const burger = await prisma.product.findUniqueOrThrow({
      where: { id: burgerId },
    });
    expect(burger.stockQty).toBe(0);
    const moves = await prisma.ingredientMovement.findMany({
      where: { orderId: order.id },
    });
    expect(moves).toHaveLength(3);
    expect(
      moves.every(
        (m) => m.kind === 'sale' && new Prisma.Decimal(m.qty).isNeg(),
      ),
    ).toBe(true);
  });

  it('requires the mandatory option and rejects options from another item', async () => {
    expect(await codeFrom(sale(1))).toBe(MENU_ERROR_CODES.MODIFIER_REQUIRED);
    expect(await codeFrom(sale(1, [mod.Regular, mod.Double]))).toBe(
      MENU_ERROR_CODES.TOO_MANY_MODIFIERS,
    );
    expect(await codeFrom(sale(1, [mod.Regular, mod['Sea salt']]))).toBe(
      MENU_ERROR_CODES.MODIFIER_NOT_ALLOWED,
    );
    expect(await codeFrom(sale(1, [mod.Regular, mod.Regular]))).toBe(
      MENU_ERROR_CODES.MODIFIER_NOT_ALLOWED,
    );
    expect(await onHand('Bun')).toBe('8');
  });

  it('plain items keep using product stock, with or without their own options', async () => {
    const order = await sale(2, [mod['Sea salt']], friesId);
    expect(Number(order.items[0].price)).toBe(3.1);
    const fries = await prisma.product.findUniqueOrThrow({
      where: { id: friesId },
    });
    expect(fries.stockQty).toBe(48);
    const plain = await sale(1, undefined, friesId);
    expect(plain.items[0].modifiers).toBeNull();
  });

  it('refuses a sale that would run an ingredient out, and changes nothing', async () => {
    const ordersBefore = await prisma.order.count({ where: { businessId } });
    // 0.5 kg onion at 0.02 kg a burger covers 25; bun stock is 8.
    expect(await codeFrom(sale(9, [mod.Regular]))).toBe('INSUFFICIENT_STOCK');
    expect(await onHand('Bun')).toBe('8');
    expect(await onHand('Patty')).toBe('6');
    expect(await prisma.order.count({ where: { businessId } })).toBe(
      ordersBefore,
    );

    await setPolicies({ 'sales.allowNegativeStock': true });
    try {
      await sale(9, [mod.Regular]);
      expect(await onHand('Bun')).toBe('-1');
    } finally {
      await setPolicies({});
    }
    await menu.adjustIngredient(ing.Bun, { kind: 'count', qty: '20' });
    expect(await onHand('Bun')).toBe('20');
  });

  it('two tills taking the last patties at once: one wins, stock never goes negative', async () => {
    // Exercises the ingredient lock itself. (Two full sales at the same instant can also collide
    // on the order number, which is a separate, existing issue in order numbering.)
    await menu.adjustIngredient(ing.Patty, { kind: 'count', qty: '3' });
    const stock = new MenuStockService();
    const take = () =>
      tenant.client.$transaction(async (tx) => {
        const [prepared] = await stock.prepare(tx, [
          { productId: burgerId, qty: 2, modifierIds: [mod.Regular] },
        ]);
        await new Promise((r) => setTimeout(r, 50));
        return stock.deplete(tx, {
          businessId,
          orderId: 'race-test',
          actorUserId: null,
          allowNegative: false,
          lines: [{ qty: 2, prepared, name: 'Burger' }],
        });
      });
    const results = await Promise.allSettled([take(), take()]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const failed = results.find(
      (r) => r.status === 'rejected',
    ) as PromiseRejectedResult;
    expect(codeOf(failed.reason)).toBe('INSUFFICIENT_STOCK');
    expect(await onHand('Patty')).toBe('1');
    await prisma.ingredientMovement.deleteMany({
      where: { orderId: 'race-test' },
    });
    // Put back what the winning take used so the next tests see a normal kitchen.
    for (const [name, back] of [
      ['Bun', '2'],
      ['Cheese', '0.05'],
      ['Onion', '0.04'],
    ]) {
      await menu.adjustIngredient(ing[name], { kind: 'adjust', qty: back });
    }
  });

  it('a held draft keeps its options and depletes on conversion', async () => {
    await menu.adjustIngredient(ing.Patty, {
      kind: 'receive',
      qty: '10',
      costPerUnit: '1.3000',
    });
    const draft = await orders.createDraft(businessId, {
      items: [{ productId: burgerId, qty: 1, modifierIds: [mod.Double] }],
    });
    expect(Number(draft.items[0].price)).toBe(11.25);
    expect(await onHand('Patty')).toBe('11');
    const order = await orders.convertDraft(businessId, draft.id, {
      payment: { method: 'cash' },
    });
    expect(Number(order.items[0].price)).toBe(11.25);
    expect(order.items[0].modifiers).toEqual([
      expect.objectContaining({ name: 'Double' }),
    ]);
    expect(await onHand('Patty')).toBe('9');
  });

  it('the Orders screen path depletes the same way', async () => {
    const before = await onHand('Bun');
    const order = await orders.createOrder(businessId, {
      items: [{ productId: burgerId, qty: 3, modifierIds: [mod.Regular] }],
      paymentMethod: 'unpaid',
    });
    expect(Number(order.total)).toBe(25.5);
    expect(new Prisma.Decimal(before).sub(await onHand('Bun')).toString()).toBe(
      '3',
    );
  });

  it('keeps a stock ledger and rejects bad adjustments', async () => {
    await menu.adjustIngredient(ing.Onion, {
      kind: 'waste',
      qty: '0.125',
      note: 'Spoiled',
    });
    const moves = await menu.movements(ing.Onion);
    expect(moves[0]).toMatchObject({
      kind: 'waste',
      qty: '-0.125',
      note: 'Spoiled',
    });
    expect(moves.some((m) => m.kind === 'sale' && m.orderNo != null)).toBe(
      true,
    );
    expect(
      await codeFrom(
        menu.adjustIngredient(ing.Onion, { kind: 'receive', qty: '0' }),
      ),
    ).toBe(MENU_ERROR_CODES.INVALID_QTY);
    expect(
      await codeFrom(menu.createIngredient({ name: 'Onion', unit: 'kg' })),
    ).toBe(MENU_ERROR_CODES.INGREDIENT_NAME_TAKEN);
    const list = await menu.listIngredients();
    expect(list.find((i) => i.id === ing.Bun)?.usedIn).toBe(1);
  });

  it('editing options keeps ids for the ones kept and removes the rest', async () => {
    const before = await menu.getModifiers(friesId);
    const keep = before.groups[0];
    const after = await menu.saveModifiers(friesId, {
      groups: [
        {
          id: keep.id,
          name: 'Salt',
          minSelect: 0,
          maxSelect: 1,
          modifiers: [
            { id: keep.modifiers[0].id, name: 'Sea salt', priceDelta: '0.15' },
            { name: 'No salt', priceDelta: '0' },
          ],
        },
      ],
    });
    expect(after.groups[0].id).toBe(keep.id);
    expect(after.groups[0].modifiers[0]).toMatchObject({
      id: keep.modifiers[0].id,
      priceDelta: '0.15',
    });
    expect(after.groups[0].modifiers).toHaveLength(2);
    expect(
      await codeFrom(
        menu.saveModifiers(burgerId, {
          groups: [
            {
              id: keep.id,
              name: 'Stolen',
              minSelect: 0,
              maxSelect: 1,
              modifiers: [],
            },
          ],
        }),
      ),
    ).toBe(MENU_ERROR_CODES.INVALID_GROUP);
    const pos = await menu.posConfig();
    expect(pos.products[burgerId].hasRecipe).toBe(true);
    expect(pos.products[friesId].hasRecipe).toBe(false);
    expect(pos.products[friesId].groups[0].modifiers).toHaveLength(2);
  });
});
