import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppException } from '../common/filters/app.exception';
import type { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { MENU_ERROR_CODES } from './menu.constants';

const Decimal = Prisma.Decimal;
type Decimal = Prisma.Decimal;

export type MenuTx = Parameters<
  Parameters<TenantPrismaService['client']['$transaction']>[0]
>[0];

export interface MenuLineInput {
  productId: string;
  qty: number;
  modifierIds?: string[];
}

/** What the order line remembers about the options chosen (stored on `order_items.modifiers`). */
export interface ModifierSnapshot {
  modifierId: string;
  groupName: string;
  name: string;
  priceDelta: string;
}

export interface PreparedMenuLine {
  /** Sum of the chosen modifiers' price deltas, exact. */
  priceDelta: Decimal;
  /** Null when the line has no modifiers, so plain items keep `modifiers` empty. */
  modifiers: ModifierSnapshot[] | null;
  /** True when the product has a recipe: its stock is its ingredients, not `products.stock_qty`. */
  hasRecipe: boolean;
  /** Ingredient cost of one unit (recipe plus modifiers), or null when there is no recipe. */
  unitCost: Decimal | null;
  /** Ingredient quantity used by ONE unit of this line, by ingredient id (never negative). */
  perUnit: Map<string, Decimal>;
}

/**
 * Recipe-level stock for menu items. `prepare` prices and validates the chosen modifiers and
 * works out what one unit of each line uses; `deplete` takes those quantities out of ingredient
 * stock. Both run inside the caller's sale transaction, so a sale and its stock change commit or
 * roll back together.
 */
@Injectable()
export class MenuStockService {
  async prepare(
    tx: MenuTx,
    items: MenuLineInput[],
  ): Promise<PreparedMenuLine[]> {
    const productIds = [...new Set(items.map((i) => i.productId))];
    const wantsModifiers = items.some((i) => i.modifierIds?.length);
    const [recipeLines, groups] = await Promise.all([
      tx.recipeLine.findMany({
        where: { productId: { in: productIds } },
        include: { ingredient: { select: { id: true, costPerUnit: true } } },
      }),
      tx.modifierGroup.findMany({
        where: { productId: { in: productIds } },
        include: {
          modifiers: {
            include: {
              ingredients: {
                include: {
                  ingredient: { select: { id: true, costPerUnit: true } },
                },
              },
            },
          },
        },
        orderBy: { position: 'asc' },
      }),
    ]);
    if (!recipeLines.length && !groups.length && !wantsModifiers) {
      return items.map(() => ({
        priceDelta: new Decimal(0),
        modifiers: null,
        hasRecipe: false,
        unitCost: null,
        perUnit: new Map(),
      }));
    }

    const recipeBy = new Map<string, typeof recipeLines>();
    for (const r of recipeLines) {
      recipeBy.set(r.productId, [...(recipeBy.get(r.productId) ?? []), r]);
    }
    const groupsBy = new Map<string, typeof groups>();
    for (const g of groups) {
      groupsBy.set(g.productId, [...(groupsBy.get(g.productId) ?? []), g]);
    }

    return items.map((item) => {
      const recipe = recipeBy.get(item.productId) ?? [];
      const productGroups = groupsBy.get(item.productId) ?? [];
      const chosen = [...new Set(item.modifierIds ?? [])];
      if (chosen.length !== (item.modifierIds ?? []).length) {
        throw new AppException(
          MENU_ERROR_CODES.MODIFIER_NOT_ALLOWED,
          'The same option was chosen twice on one item',
          HttpStatus.BAD_REQUEST,
        );
      }

      const byId = new Map(
        productGroups.flatMap((g) =>
          g.modifiers.map((m) => [m.id, { m, g }] as const),
        ),
      );
      const picked = chosen.map((id) => {
        const hit = byId.get(id);
        if (!hit || !hit.m.active) {
          throw new AppException(
            MENU_ERROR_CODES.MODIFIER_NOT_ALLOWED,
            'One of the chosen options is not available for this item. Reload the menu and try again.',
            HttpStatus.BAD_REQUEST,
          );
        }
        return hit;
      });
      for (const g of productGroups) {
        const count = picked.filter((p) => p.g.id === g.id).length;
        if (count < g.minSelect) {
          throw new AppException(
            MENU_ERROR_CODES.MODIFIER_REQUIRED,
            g.minSelect === 1
              ? `Choose a ${g.name} option`
              : `Choose at least ${g.minSelect} ${g.name} options`,
            HttpStatus.BAD_REQUEST,
          );
        }
        if (g.maxSelect > 0 && count > g.maxSelect) {
          throw new AppException(
            MENU_ERROR_CODES.TOO_MANY_MODIFIERS,
            `Choose at most ${g.maxSelect} ${g.name} option${g.maxSelect === 1 ? '' : 's'}`,
            HttpStatus.BAD_REQUEST,
          );
        }
      }
      // Snapshot in menu order, so the receipt reads the same way the menu does.
      picked.sort(
        (a, b) => a.g.position - b.g.position || a.m.position - b.m.position,
      );

      const perUnit = new Map<string, Decimal>();
      const costOf = new Map<string, Decimal>();
      for (const r of recipe) {
        perUnit.set(
          r.ingredientId,
          (perUnit.get(r.ingredientId) ?? new Decimal(0)).add(r.qty),
        );
        costOf.set(r.ingredientId, new Decimal(r.ingredient.costPerUnit));
      }
      for (const { m } of picked) {
        for (const mi of m.ingredients) {
          perUnit.set(
            mi.ingredientId,
            (perUnit.get(mi.ingredientId) ?? new Decimal(0)).add(mi.qtyDelta),
          );
          costOf.set(mi.ingredientId, new Decimal(mi.ingredient.costPerUnit));
        }
      }
      // "No onion" can't give onion back: an ingredient's use per unit never goes below zero.
      for (const [id, q] of perUnit) {
        if (q.lte(0)) perUnit.delete(id);
      }
      const hasRecipe = recipe.length > 0;
      const unitCost = hasRecipe
        ? [...perUnit].reduce(
            (s, [id, q]) => s.add(q.mul(costOf.get(id) ?? 0)),
            new Decimal(0),
          )
        : null;

      return {
        priceDelta: picked.reduce(
          (s, p) => s.add(p.m.priceDelta),
          new Decimal(0),
        ),
        modifiers: picked.length
          ? picked.map(({ m, g }) => ({
              modifierId: m.id,
              groupName: g.name,
              name: m.name,
              priceDelta: new Decimal(m.priceDelta).toFixed(2),
            }))
          : null,
        hasRecipe,
        unitCost,
        perUnit,
      };
    });
  }

  /**
   * Takes the ingredients of every line out of stock. Rows are locked in id order (so two tills
   * never deadlock), checked against what is on hand unless the business allows negative stock,
   * then decremented, with one `sale` movement per ingredient tied to the order.
   */
  async deplete(
    tx: MenuTx,
    args: {
      businessId: string;
      orderId: string;
      actorUserId: string | null;
      allowNegative: boolean;
      lines: Array<{ qty: number; prepared: PreparedMenuLine; name: string }>;
    },
  ) {
    const need = new Map<string, Decimal>();
    for (const l of args.lines) {
      for (const [id, q] of l.prepared.perUnit) {
        need.set(id, (need.get(id) ?? new Decimal(0)).add(q.mul(l.qty)));
      }
    }
    if (!need.size) return [];
    const ids = [...need.keys()].sort();
    const rows = await tx.$queryRaw<
      {
        id: string;
        name: string;
        unit: string;
        on_hand_qty: Prisma.Decimal | string;
      }[]
    >`SELECT id, name, unit, on_hand_qty FROM ingredients
      WHERE business_id = ${args.businessId} AND id IN (${Prisma.join(ids)})
      ORDER BY id FOR UPDATE`;
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const id of ids) {
      const row = byId.get(id);
      if (!row) {
        throw new AppException(
          MENU_ERROR_CODES.INGREDIENT_NOT_FOUND,
          'An ingredient in this recipe no longer exists. Update the recipe and try again.',
          HttpStatus.CONFLICT,
        );
      }
      const have = new Decimal(row.on_hand_qty);
      const want = need.get(id)!;
      if (!args.allowNegative && have.lt(want)) {
        throw new AppException(
          MENU_ERROR_CODES.INSUFFICIENT_INGREDIENT,
          `Not enough ${row.name} (have ${have.toString()} ${row.unit}, need ${want.toString()} ${row.unit})`,
          HttpStatus.BAD_REQUEST,
        );
      }
    }
    const used: Array<{ ingredientId: string; qty: string }> = [];
    for (const id of ids) {
      const qty = need.get(id)!;
      await tx.ingredient.update({
        where: { id },
        data: { onHandQty: { decrement: qty } },
      });
      await tx.ingredientMovement.create({
        data: {
          businessId: args.businessId,
          ingredientId: id,
          kind: 'sale',
          qty: qty.neg(),
          orderId: args.orderId,
          actorUserId: args.actorUserId,
        },
      });
      used.push({ ingredientId: id, qty: qty.toString() });
    }
    return used;
  }
}

/** Unit price of a menu line: the override as given, else the list price plus option deltas. */
export function menuUnitPrice(
  sellingPrice: Prisma.Decimal | number | string,
  priceDelta: Decimal,
  priceOverride?: number,
): number {
  if (priceOverride !== undefined) return priceOverride;
  // A discounting option can't take a line below zero.
  return Number(
    Decimal.max(0, new Decimal(sellingPrice).add(priceDelta)).toFixed(2),
  );
}
