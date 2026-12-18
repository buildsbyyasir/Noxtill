import { HttpStatus, Injectable } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { Prisma } from '@prisma/client';
import { AppException } from '../common/filters/app.exception';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import {
  CLS_KEY_BUSINESS_ID,
  CLS_KEY_USER_ID,
} from '../common/tenancy/tenant.constants';
import { MENU_ERROR_CODES } from './menu.constants';
import type {
  AdjustIngredientDto,
  CreateIngredientDto,
  SaveModifierGroupsDto,
  SetRecipeDto,
  UpdateIngredientDto,
} from './dto/menu.dto';

const Decimal = Prisma.Decimal;
type Decimal = Prisma.Decimal;

const fail = (code: string, message: string, status = HttpStatus.BAD_REQUEST) =>
  new AppException(code, message, status);

type IngredientRow = Prisma.IngredientGetPayload<object>;

/**
 * Ingredients, recipes and menu modifiers. Every quantity and amount is an exact decimal string
 * on the wire; cost figures go out under cost keys so the cost-visibility policy strips them.
 */
@Injectable()
export class MenuService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly cls: ClsService,
  ) {}

  private get db() {
    return this.tenantPrisma.client;
  }

  private businessId(): string {
    return this.cls.get<string>(CLS_KEY_BUSINESS_ID);
  }

  private actor(): string | null {
    return this.cls.get<string>(CLS_KEY_USER_ID) ?? null;
  }

  private ingredientOut(i: IngredientRow, usedIn = 0) {
    const onHand = new Decimal(i.onHandQty);
    const reorder = i.reorderLevel == null ? null : new Decimal(i.reorderLevel);
    return {
      id: i.id,
      name: i.name,
      unit: i.unit,
      onHandQty: onHand.toString(),
      unitCost: new Decimal(i.costPerUnit).toString(),
      reorderLevel: reorder?.toString() ?? null,
      low: reorder != null && onHand.lte(reorder),
      active: i.active,
      usedIn,
    };
  }

  private async product(productId: string) {
    const p = await this.db.product.findFirst({
      where: { id: productId },
      select: { id: true, name: true, sellingPrice: true },
    });
    if (!p) {
      throw fail(
        MENU_ERROR_CODES.PRODUCT_NOT_FOUND,
        'Product not found',
        HttpStatus.NOT_FOUND,
      );
    }
    return p;
  }

  private async ingredient(id: string) {
    const i = await this.db.ingredient.findFirst({ where: { id } });
    if (!i) {
      throw fail(
        MENU_ERROR_CODES.INGREDIENT_NOT_FOUND,
        'Ingredient not found',
        HttpStatus.NOT_FOUND,
      );
    }
    return i;
  }

  private nameTaken(e: unknown): boolean {
    return (
      e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002'
    );
  }

  // ── Ingredients ───────────────────────────────────────────────────────────

  async listIngredients(includeInactive = false) {
    const [rows, uses] = await Promise.all([
      this.db.ingredient.findMany({
        where: includeInactive ? {} : { active: true },
        orderBy: { name: 'asc' },
      }),
      this.db.recipeLine.groupBy({
        by: ['ingredientId'],
        _count: { _all: true },
      }),
    ]);
    const used = new Map(uses.map((u) => [u.ingredientId, u._count._all]));
    return rows.map((r) => this.ingredientOut(r, used.get(r.id) ?? 0));
  }

  async createIngredient(dto: CreateIngredientDto) {
    const businessId = this.businessId();
    const name = dto.name.trim();
    if (!name)
      throw fail(MENU_ERROR_CODES.INVALID_QTY, 'Give the ingredient a name');
    try {
      const created = await this.db.$transaction(async (tx) => {
        const row = await tx.ingredient.create({
          data: {
            businessId,
            name,
            unit: dto.unit.trim(),
            costPerUnit: new Decimal(dto.costPerUnit ?? '0'),
            reorderLevel:
              dto.reorderLevel != null ? new Decimal(dto.reorderLevel) : null,
            onHandQty: new Decimal(dto.onHandQty ?? '0'),
          },
        });
        if (dto.onHandQty && new Decimal(dto.onHandQty).gt(0)) {
          await tx.ingredientMovement.create({
            data: {
              businessId,
              ingredientId: row.id,
              kind: 'count',
              qty: new Decimal(dto.onHandQty),
              note: 'Opening stock',
              actorUserId: this.actor(),
            },
          });
        }
        return row;
      });
      return this.ingredientOut(created);
    } catch (e) {
      if (this.nameTaken(e)) {
        throw fail(
          MENU_ERROR_CODES.INGREDIENT_NAME_TAKEN,
          `An ingredient called "${name}" already exists`,
          HttpStatus.CONFLICT,
        );
      }
      throw e;
    }
  }

  async updateIngredient(id: string, dto: UpdateIngredientDto) {
    await this.ingredient(id);
    try {
      const row = await this.db.ingredient.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.unit !== undefined ? { unit: dto.unit.trim() } : {}),
          ...(dto.costPerUnit !== undefined
            ? { costPerUnit: new Decimal(dto.costPerUnit) }
            : {}),
          ...(dto.reorderLevel !== undefined
            ? {
                reorderLevel:
                  dto.reorderLevel === null
                    ? null
                    : new Decimal(dto.reorderLevel),
              }
            : {}),
          ...(dto.active !== undefined ? { active: dto.active } : {}),
        },
      });
      return this.ingredientOut(row);
    } catch (e) {
      if (this.nameTaken(e)) {
        throw fail(
          MENU_ERROR_CODES.INGREDIENT_NAME_TAKEN,
          'Another ingredient already has that name',
          HttpStatus.CONFLICT,
        );
      }
      throw e;
    }
  }

  /** Receive, waste, adjust or count stock. The row is locked so concurrent sales stay exact. */
  async adjustIngredient(id: string, dto: AdjustIngredientDto) {
    const businessId = this.businessId();
    await this.ingredient(id);
    const qty = new Decimal(dto.qty);
    if (dto.kind !== 'count' && qty.isZero()) {
      throw fail(
        MENU_ERROR_CODES.INVALID_QTY,
        'Enter a quantity other than zero',
      );
    }
    if (
      (dto.kind === 'receive' ||
        dto.kind === 'waste' ||
        dto.kind === 'count') &&
      qty.isNeg()
    ) {
      throw fail(
        MENU_ERROR_CODES.INVALID_QTY,
        'Enter a quantity of zero or more',
      );
    }
    const row = await this.db.$transaction(async (tx) => {
      const [locked] = await tx.$queryRaw<
        { on_hand_qty: Prisma.Decimal | string }[]
      >`
        SELECT on_hand_qty FROM ingredients WHERE id = ${id} AND business_id = ${businessId} FOR UPDATE`;
      const current = new Decimal(locked.on_hand_qty);
      const delta =
        dto.kind === 'receive'
          ? qty
          : dto.kind === 'waste'
            ? qty.neg()
            : dto.kind === 'count'
              ? qty.sub(current)
              : qty;
      const updated = await tx.ingredient.update({
        where: { id },
        data: {
          onHandQty: { increment: delta },
          ...(dto.kind === 'receive' && dto.costPerUnit !== undefined
            ? { costPerUnit: new Decimal(dto.costPerUnit) }
            : {}),
        },
      });
      if (!delta.isZero()) {
        await tx.ingredientMovement.create({
          data: {
            businessId,
            ingredientId: id,
            kind: dto.kind,
            qty: delta,
            note: dto.note?.trim() || null,
            actorUserId: this.actor(),
          },
        });
      }
      return updated;
    });
    return this.ingredientOut(row);
  }

  async movements(id: string) {
    await this.ingredient(id);
    const rows = await this.db.ingredientMovement.findMany({
      where: { ingredientId: id },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    const orderIds = [
      ...new Set(rows.map((r) => r.orderId).filter((x): x is string => !!x)),
    ];
    const orders = orderIds.length
      ? await this.db.order.findMany({
          where: { id: { in: orderIds } },
          select: { id: true, orderNo: true },
        })
      : [];
    const orderNo = new Map(orders.map((o) => [o.id, o.orderNo]));
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      qty: new Decimal(r.qty).toString(),
      orderId: r.orderId,
      orderNo: r.orderId ? (orderNo.get(r.orderId) ?? null) : null,
      note: r.note,
      createdAt: r.createdAt,
    }));
  }

  // ── Recipes ───────────────────────────────────────────────────────────────

  async getRecipe(productId: string) {
    const product = await this.product(productId);
    const lines = await this.db.recipeLine.findMany({
      where: { productId },
      include: { ingredient: true },
      orderBy: { ingredient: { name: 'asc' } },
    });
    const cost = lines.reduce(
      (s, l) => s.add(new Decimal(l.qty).mul(l.ingredient.costPerUnit)),
      new Decimal(0),
    );
    return {
      productId,
      productName: product.name,
      sellingPrice: new Decimal(product.sellingPrice).toFixed(2),
      lines: lines.map((l) => ({
        ingredientId: l.ingredientId,
        name: l.ingredient.name,
        unit: l.ingredient.unit,
        qty: new Decimal(l.qty).toString(),
        unitCost: new Decimal(l.ingredient.costPerUnit).toString(),
        active: l.ingredient.active,
      })),
      /** Ingredient cost of one portion, to 4 places. */
      cost: cost.toDecimalPlaces(4).toString(),
    };
  }

  private async assertIngredients(ids: string[]) {
    const unique = [...new Set(ids)];
    if (!unique.length) return;
    const found = await this.db.ingredient.findMany({
      where: { id: { in: unique } },
      select: { id: true },
    });
    if (found.length !== unique.length) {
      throw fail(
        MENU_ERROR_CODES.INGREDIENT_NOT_FOUND,
        'One of the ingredients no longer exists. Reload and try again.',
      );
    }
  }

  async setRecipe(productId: string, dto: SetRecipeDto) {
    await this.product(productId);
    const ids = dto.lines.map((l) => l.ingredientId);
    if (new Set(ids).size !== ids.length) {
      throw fail(
        MENU_ERROR_CODES.INVALID_QTY,
        'Each ingredient can appear once in a recipe',
      );
    }
    for (const l of dto.lines) {
      if (new Decimal(l.qty).lte(0)) {
        throw fail(
          MENU_ERROR_CODES.INVALID_QTY,
          'Every recipe quantity must be more than zero',
        );
      }
    }
    await this.assertIngredients(ids);
    const businessId = this.businessId();
    await this.db.$transaction(async (tx) => {
      await tx.recipeLine.deleteMany({ where: { productId } });
      if (dto.lines.length) {
        await tx.recipeLine.createMany({
          data: dto.lines.map((l) => ({
            businessId,
            productId,
            ingredientId: l.ingredientId,
            qty: new Decimal(l.qty),
          })),
        });
      }
    });
    return this.getRecipe(productId);
  }

  // ── Modifiers ─────────────────────────────────────────────────────────────

  private groupsOut(
    groups: Prisma.ModifierGroupGetPayload<{
      include: {
        modifiers: {
          include: { ingredients: { include: { ingredient: true } } };
        };
      };
    }>[],
    activeOnly: boolean,
  ) {
    return groups.map((g) => ({
      id: g.id,
      productId: g.productId,
      name: g.name,
      minSelect: g.minSelect,
      maxSelect: g.maxSelect,
      modifiers: g.modifiers
        .filter((m) => !activeOnly || m.active)
        .map((m) => ({
          id: m.id,
          name: m.name,
          priceDelta: new Decimal(m.priceDelta).toFixed(2),
          active: m.active,
          ingredients: m.ingredients.map((mi) => ({
            ingredientId: mi.ingredientId,
            name: mi.ingredient.name,
            unit: mi.ingredient.unit,
            qtyDelta: new Decimal(mi.qtyDelta).toString(),
          })),
        })),
    }));
  }

  private loadGroups(where: Prisma.ModifierGroupWhereInput) {
    return this.db.modifierGroup.findMany({
      where,
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      include: {
        modifiers: {
          orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
          include: { ingredients: { include: { ingredient: true } } },
        },
      },
    });
  }

  async getModifiers(productId: string) {
    await this.product(productId);
    return {
      productId,
      groups: this.groupsOut(await this.loadGroups({ productId }), false),
    };
  }

  /**
   * Saves a product's whole option setup. Groups and options with an id are updated in place (so
   * held carts keep working); ones without an id are added; ones left out are removed.
   */
  async saveModifiers(productId: string, dto: SaveModifierGroupsDto) {
    await this.product(productId);
    for (const g of dto.groups) {
      if (!g.name.trim())
        throw fail(
          MENU_ERROR_CODES.INVALID_GROUP,
          'Every option group needs a name',
        );
      if (g.maxSelect > 0 && g.minSelect > g.maxSelect) {
        throw fail(
          MENU_ERROR_CODES.INVALID_GROUP,
          `"${g.name}": the minimum can't be more than the maximum`,
        );
      }
      if (g.minSelect > g.modifiers.filter((m) => m.active !== false).length) {
        throw fail(
          MENU_ERROR_CODES.INVALID_GROUP,
          `"${g.name}" needs at least ${g.minSelect} available option${g.minSelect === 1 ? '' : 's'}`,
        );
      }
      for (const m of g.modifiers) {
        const ids = (m.ingredients ?? []).map((i) => i.ingredientId);
        if (new Set(ids).size !== ids.length) {
          throw fail(
            MENU_ERROR_CODES.INVALID_QTY,
            `"${m.name}" lists the same ingredient twice`,
          );
        }
        if (
          (m.ingredients ?? []).some((i) => new Decimal(i.qtyDelta).isZero())
        ) {
          throw fail(
            MENU_ERROR_CODES.INVALID_QTY,
            `"${m.name}": ingredient changes can't be zero`,
          );
        }
      }
    }
    await this.assertIngredients(
      dto.groups.flatMap((g) =>
        g.modifiers.flatMap((m) =>
          (m.ingredients ?? []).map((i) => i.ingredientId),
        ),
      ),
    );
    const businessId = this.businessId();

    await this.db.$transaction(async (tx) => {
      const existing = await tx.modifierGroup.findMany({
        where: { productId },
        include: { modifiers: { select: { id: true } } },
      });
      const existingGroups = new Map(
        existing.map((g) => [g.id, new Set(g.modifiers.map((m) => m.id))]),
      );
      const keptGroups = new Set<string>();

      for (const [gi, g] of dto.groups.entries()) {
        if (g.id && !existingGroups.has(g.id)) {
          throw fail(
            MENU_ERROR_CODES.INVALID_GROUP,
            'One of these option groups belongs to another item. Reload and try again.',
          );
        }
        const groupData = {
          name: g.name.trim(),
          minSelect: g.minSelect,
          maxSelect: g.maxSelect,
          position: gi,
        };
        const group = g.id
          ? await tx.modifierGroup.update({
              where: { id: g.id },
              data: groupData,
            })
          : await tx.modifierGroup.create({
              data: { businessId, productId, ...groupData },
            });
        keptGroups.add(group.id);
        const known = existingGroups.get(group.id) ?? new Set<string>();
        const keptMods = new Set<string>();

        for (const [mi, m] of g.modifiers.entries()) {
          if (m.id && !known.has(m.id)) {
            throw fail(
              MENU_ERROR_CODES.INVALID_GROUP,
              'One of these options belongs to another group. Reload and try again.',
            );
          }
          const modData = {
            name: m.name.trim(),
            priceDelta: new Decimal(m.priceDelta),
            active: m.active ?? true,
            position: mi,
          };
          const mod = m.id
            ? await tx.modifier.update({ where: { id: m.id }, data: modData })
            : await tx.modifier.create({
                data: { businessId, groupId: group.id, ...modData },
              });
          keptMods.add(mod.id);
          await tx.modifierIngredient.deleteMany({
            where: { modifierId: mod.id },
          });
          if (m.ingredients?.length) {
            await tx.modifierIngredient.createMany({
              data: m.ingredients.map((i) => ({
                businessId,
                modifierId: mod.id,
                ingredientId: i.ingredientId,
                qtyDelta: new Decimal(i.qtyDelta),
              })),
            });
          }
        }
        const dropMods = [...known].filter((id) => !keptMods.has(id));
        if (dropMods.length)
          await tx.modifier.deleteMany({ where: { id: { in: dropMods } } });
      }
      const dropGroups = [...existingGroups.keys()].filter(
        (id) => !keptGroups.has(id),
      );
      if (dropGroups.length)
        await tx.modifierGroup.deleteMany({
          where: { id: { in: dropGroups } },
        });
    });
    return this.getModifiers(productId);
  }

  /** What the till needs: which items have recipes, and each item's available options. */
  async posConfig() {
    const [groups, recipes] = await Promise.all([
      this.loadGroups({}),
      this.db.recipeLine.groupBy({ by: ['productId'], _count: { _all: true } }),
    ]);
    const products: Record<
      string,
      { hasRecipe: boolean; groups: ReturnType<MenuService['groupsOut']> }
    > = {};
    for (const r of recipes)
      products[r.productId] = { hasRecipe: true, groups: [] };
    for (const g of this.groupsOut(groups, true)) {
      if (!g.modifiers.length) continue;
      const entry = (products[g.productId] ??= {
        hasRecipe: false,
        groups: [],
      });
      entry.groups.push(g);
    }
    return { products };
  }

  /** Every product that has a recipe or options, for the Menu screen's item list. */
  async summary() {
    const [recipes, groups] = await Promise.all([
      this.db.recipeLine.groupBy({ by: ['productId'], _count: { _all: true } }),
      this.db.modifierGroup.groupBy({
        by: ['productId'],
        _count: { _all: true },
      }),
    ]);
    const out = new Map<
      string,
      { productId: string; recipeLines: number; optionGroups: number }
    >();
    for (const r of recipes)
      out.set(r.productId, {
        productId: r.productId,
        recipeLines: r._count._all,
        optionGroups: 0,
      });
    for (const g of groups) {
      const e = out.get(g.productId) ?? {
        productId: g.productId,
        recipeLines: 0,
        optionGroups: 0,
      };
      e.optionGroups = g._count._all;
      out.set(g.productId, e);
    }
    return [...out.values()];
  }
}
