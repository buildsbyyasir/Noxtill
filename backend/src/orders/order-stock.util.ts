import { HttpStatus } from '@nestjs/common';
import { Prisma, ProductKind, StockMovementKind } from '@prisma/client';
import { AppException } from '../common/filters/app.exception';
import { ORDER_ERROR_CODES } from './orders.constants';

/**
 * Stock that a sale takes, in the same transaction as the sale (LEDGER L1.5 / S2-10, S2-11, S2-12).
 *
 * The old pattern read `stockQty`, checked it in JS, then decremented. Under MySQL's default
 * isolation two tills selling the last unit both passed the check and stock went to −1. Here the
 * decrement itself carries the check (`UPDATE … WHERE stock_qty >= qty`), so the row lock decides:
 * exactly one sale gets the unit and the other fails cleanly with INSUFFICIENT_STOCK.
 *
 * Every movement is tagged `order:<orderId>` in `reason`, which is how a void finds exactly what
 * this order took out (StockMovement has no order column; see the migration request in the PR).
 */
export const orderStockTag = (orderId: string) => `order:${orderId}`;
export const orderVoidTag = (orderId: string) => `void:order:${orderId}`;

/** The narrow slice of a Prisma transaction client these helpers use. */
export interface StockTx {
  product: {
    findMany(args: {
      where: { id: { in: string[] }; businessId?: string };
      select: { id: true; name: true; kind: true; stockQty: true };
    }): Promise<
      { id: string; name: string; kind: ProductKind; stockQty: number }[]
    >;
    updateMany(args: {
      where: { id: string; businessId?: string; stockQty?: { gte: number } };
      data: { stockQty: { decrement: number } | { increment: number } };
    }): Promise<{ count: number }>;
  };
  stockMovement: {
    create(args: {
      data: {
        businessId: string;
        productId: string;
        kind: StockMovementKind;
        qty: number;
        unitCost?: number | Prisma.Decimal | null;
        reason?: string;
      };
    }): Promise<unknown>;
    findMany(args: {
      where: {
        businessId?: string;
        reason: { in: string[] };
      };
      select: { productId: true; qty: true; unitCost: true; reason: true };
    }): Promise<
      {
        productId: string;
        qty: number;
        unitCost: Prisma.Decimal | null;
        reason: string | null;
      }[]
    >;
  };
}

export interface StockLine {
  productId: string;
  qty: number;
  unitCost: number | Prisma.Decimal;
}

/**
 * Takes the sold quantities out of stock for `orderId`. Services and anything that isn't a
 * stocked product are skipped. Lines for the same product are combined before the check, so a
 * cart with the same item twice can't slip past it.
 */
export async function takeStockForOrder(
  tx: StockTx,
  args: {
    businessId: string;
    orderId: string;
    lines: StockLine[];
    allowNegativeStock: boolean;
  },
): Promise<void> {
  const ids = [...new Set(args.lines.map((l) => l.productId))];
  if (!ids.length) return;
  const products = await tx.product.findMany({
    where: { id: { in: ids }, businessId: args.businessId },
    select: { id: true, name: true, kind: true, stockQty: true },
  });
  const byId = new Map(products.map((p) => [p.id, p]));
  const wanted = new Map<
    string,
    { qty: number; unitCost: StockLine['unitCost'] }
  >();
  for (const l of args.lines) {
    const p = byId.get(l.productId);
    if (!p || p.kind !== ProductKind.product || l.qty <= 0) continue;
    const prev = wanted.get(l.productId);
    wanted.set(l.productId, {
      qty: (prev?.qty ?? 0) + l.qty,
      unitCost: prev?.unitCost ?? l.unitCost,
    });
  }
  // Fixed order (by id) so two carts holding the same products can't deadlock each other.
  for (const productId of [...wanted.keys()].sort()) {
    const { qty, unitCost } = wanted.get(productId)!;
    const res = await tx.product.updateMany({
      where: {
        id: productId,
        businessId: args.businessId,
        ...(args.allowNegativeStock ? {} : { stockQty: { gte: qty } }),
      },
      data: { stockQty: { decrement: qty } },
    });
    if (res.count !== 1) {
      const p = byId.get(productId)!;
      const [now] = await tx.product.findMany({
        where: { id: { in: [productId] }, businessId: args.businessId },
        select: { id: true, name: true, kind: true, stockQty: true },
      });
      throw new AppException(
        ORDER_ERROR_CODES.INSUFFICIENT_STOCK,
        `Not enough stock for "${p.name}": ${Math.max(0, now?.stockQty ?? 0)} left, ${qty} needed. Nothing was charged.`,
        HttpStatus.BAD_REQUEST,
      );
    }
    await tx.stockMovement.create({
      data: {
        businessId: args.businessId,
        productId,
        kind: StockMovementKind.sale,
        qty: -qty,
        unitCost: unitCost,
        reason: orderStockTag(args.orderId),
      },
    });
  }
}

/**
 * Puts back everything `takeStockForOrder` took for this order and hasn't already been put back.
 * Recorded as a positive `sale` movement tagged `void:order:<id>` so the order's sale movements
 * net to zero (the ledger sweep excludes `sale` movements; a voided order never posted COGS).
 * Returns how many units went back, per product.
 */
export async function restockVoidedOrder(
  tx: StockTx,
  args: { businessId: string; orderId: string },
): Promise<Map<string, number>> {
  const moves = await tx.stockMovement.findMany({
    where: {
      businessId: args.businessId,
      reason: { in: [orderStockTag(args.orderId), orderVoidTag(args.orderId)] },
    },
    select: { productId: true, qty: true, unitCost: true, reason: true },
  });
  const net = new Map<
    string,
    { qty: number; unitCost: Prisma.Decimal | null }
  >();
  for (const m of moves) {
    const prev = net.get(m.productId);
    net.set(m.productId, {
      qty: (prev?.qty ?? 0) + m.qty,
      unitCost: prev?.unitCost ?? m.unitCost,
    });
  }
  const restored = new Map<string, number>();
  for (const productId of [...net.keys()].sort()) {
    const { qty, unitCost } = net.get(productId)!;
    if (qty >= 0) continue; // nothing outstanding
    const back = -qty;
    await tx.product.updateMany({
      where: { id: productId, businessId: args.businessId },
      data: { stockQty: { increment: back } },
    });
    await tx.stockMovement.create({
      data: {
        businessId: args.businessId,
        productId,
        kind: StockMovementKind.sale,
        qty: back,
        unitCost,
        reason: orderVoidTag(args.orderId),
      },
    });
    restored.set(productId, back);
  }
  return restored;
}
