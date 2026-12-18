import {
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { AppException } from '../common/filters/app.exception';
import {
  CLS_KEY_BUSINESS_ID,
  CLS_KEY_ROLE,
  CLS_KEY_USER_ID,
} from '../common/tenancy/tenant.constants';
import { resolvePolicies } from '../common/policies/policies.service';
import { CashRegisterService } from '../cash-register/cash-register.service';
import { ModuleRef } from '@nestjs/core';
import { PayRefundsService } from '../payments/pay-refunds.service';
import { CreateReturnDto } from './dto/create-return.dto';
import { RETURN_ERROR_CODES } from './returns.constants';
import { computeLineAmounts } from './order-totals.util';
import {
  allocateCents,
  dec,
  fromCents,
  toCents,
} from '../common/utils/money.util';
import {
  OrderStatus,
  Prisma,
  ProductKind,
  Return,
  ReturnStatus,
  Role,
  StockMovementKind,
} from '@prisma/client';

/**
 * Returns & Refunds (UPD-BE-011). A return is raised (any role) then approved/rejected
 * (owner/manager only, enforced by @Roles at the controller). Approval is the one moment real
 * stock and money move — everything before that is just a proposal, and the refund amount is
 * always recomputed server-side from the order's own recorded item prices, never trusted from
 * the client.
 */
@Injectable()
export class ReturnsService {
  private readonly logger = new Logger(ReturnsService.name);
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly cls: ClsService,
    private readonly cashRegister: CashRegisterService,
    private readonly moduleRef: ModuleRef,
  ) {}

  async create(businessId: string, dto: CreateReturnDto) {
    const actorUserId = this.cls.get<string>(CLS_KEY_USER_ID);
    const refundToOriginal = (await this.policies(businessId)).bool(
      'returns.refundToOriginalMethod',
    );

    // LEDGER S3-3: the returnable quantity is checked and the return written under a lock on the
    // order row, so two returns raised at once can't give back more than was sold.
    return this.tenantPrisma.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM orders WHERE id = ${dto.orderId} FOR UPDATE`;
      const order = await tx.order.findUnique({
        where: { id: dto.orderId },
        include: {
          items: true,
          payments: true,
          creditEntries: true,
          returns: {
            where: { status: { not: ReturnStatus.rejected } },
            include: { items: true },
          },
        },
      });
      if (!order || order.businessId !== businessId) {
        throw new NotFoundException('Order not found');
      }
      if (
        order.status === OrderStatus.cancelled ||
        order.status === OrderStatus.draft ||
        order.isQuotation
      ) {
        throw new AppException(
          RETURN_ERROR_CODES.ORDER_NOT_RETURNABLE,
          `Order #${order.orderNo} is ${order.isQuotation ? 'a quotation' : order.status}, so nothing on it can be returned.`,
          HttpStatus.BAD_REQUEST,
        );
      }

      // Owner policy: refund the way the customer paid. An order with no recorded payment
      // (e.g. still unpaid) has no "original method" to hold the refund to.
      if (refundToOriginal) {
        const original = new Set<string>(order.payments.map((p) => p.method));
        if (order.creditEntries.some((e) => e.kind === 'credit'))
          original.add('credit');
        if (original.size > 0 && !original.has(dto.refundMethod)) {
          throw new AppException(
            RETURN_ERROR_CODES.METHOD_NOT_ORIGINAL,
            `This order was paid by ${[...original].join(' / ')}; refunds must go back the same way`,
            HttpStatus.BAD_REQUEST,
          );
        }
      }

      if (
        (dto.refundMethod === 'credit' ||
          dto.refundMethod === 'store_credit') &&
        !order.customerId
      ) {
        throw new AppException(
          RETURN_ERROR_CODES.CUSTOMER_REQUIRED,
          'A credit/store-credit refund requires the order to have a customer',
          HttpStatus.BAD_REQUEST,
        );
      }

      const business = await tx.business.findUnique({
        where: { id: order.businessId },
        select: { taxRate: true },
      });
      const shares = refundSharesByProduct(
        order,
        Number(business?.taxRate ?? 0),
      );

      const alreadyReturned = new Map<string, { qty: number; cents: number }>();
      for (const ret of order.returns) {
        for (const item of ret.items) {
          const prev = alreadyReturned.get(item.productId) ?? {
            qty: 0,
            cents: 0,
          };
          alreadyReturned.set(item.productId, {
            qty: prev.qty + item.qty,
            cents: prev.cents + toCents(item.amount),
          });
        }
      }

      // Same product twice in one request is combined, so the returnable check sees the total.
      const requested = new Map<string, number>();
      for (const item of dto.items) {
        requested.set(
          item.productId,
          (requested.get(item.productId) ?? 0) + item.qty,
        );
      }

      let refundCents = 0;
      const itemsData = [...requested].map(([productId, qty]) => {
        const share = shares.get(productId);
        if (!share) {
          throw new AppException(
            RETURN_ERROR_CODES.ITEM_NOT_IN_ORDER,
            `Product ${productId} was not part of order ${order.id}`,
            HttpStatus.BAD_REQUEST,
          );
        }
        const before = alreadyReturned.get(productId) ?? { qty: 0, cents: 0 };
        if (before.qty + qty > share.qty) {
          throw new AppException(
            RETURN_ERROR_CODES.QTY_EXCEEDS_SOLD,
            `Cannot return ${qty} of "${share.name}" — only ${share.qty - before.qty} left returnable`,
            HttpStatus.BAD_REQUEST,
          );
        }
        // LEDGER S1-1: the refund is this unit range's share of what the customer actually paid
        // for the line (after the order discount, with its tax), not list price × qty. Shares are
        // cumulative, so returning every unit gives back exactly what was paid, to the cent.
        const upTo = (q: number) =>
          new Prisma.Decimal(share.cents)
            .times(q)
            .dividedBy(share.qty)
            .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
            .toNumber();
        const cents = Math.max(
          0,
          Math.min(
            upTo(before.qty + qty) - upTo(before.qty),
            share.cents - before.cents,
          ),
        );
        refundCents += cents;
        return { productId, qty, amount: fromCents(cents) };
      });

      return tx.return.create({
        data: {
          businessId,
          orderId: order.id,
          customerId: order.customerId,
          reason: dto.reason,
          refundMethod: dto.refundMethod,
          refundAmount: fromCents(refundCents),
          restock: dto.restock ?? true,
          requestedByUserId: actorUserId,
          items: { create: itemsData },
        },
        include: { items: true },
      });
    });
  }

  async list(businessId: string, status?: ReturnStatus) {
    return this.tenantPrisma.client.return.findMany({
      where: { businessId, status },
      orderBy: { createdAt: 'desc' },
      include: { items: true, order: true, customer: true },
    });
  }

  async approve(businessId: string, id: string) {
    const actorUserId = this.cls.get<string>(CLS_KEY_USER_ID);
    const ret = await this.findPending(businessId, id);

    // Owner policy: a refund above the limit is the owner's call, whoever holds returns.approve.
    const refundLimit = (await this.policies(businessId)).num(
      'returns.refundLimit',
    );
    if (
      refundLimit !== null &&
      Number(ret.refundAmount) > refundLimit &&
      this.cls.get<Role | undefined>(CLS_KEY_ROLE) !== Role.owner
    ) {
      throw new AppException(
        RETURN_ERROR_CODES.ABOVE_REFUND_LIMIT,
        `Refunds above ${refundLimit.toFixed(2)} need the owner's approval (this one is ${Number(ret.refundAmount).toFixed(2)})`,
        HttpStatus.FORBIDDEN,
      );
    }

    const updated = await this.tenantPrisma.client.$transaction(async (tx) => {
      // Claim the return first: two approvals of the same return can't both restock and refund.
      const claimed = await tx.return.updateMany({
        where: { id: ret.id, businessId, status: ReturnStatus.pending },
        data: { status: ReturnStatus.approved, approvedByUserId: actorUserId },
      });
      if (claimed.count !== 1) {
        throw new AppException(
          RETURN_ERROR_CODES.ALREADY_DECIDED,
          'This return was already approved or rejected.',
          HttpStatus.CONFLICT,
        );
      }
      if (ret.restock) {
        for (const item of ret.items) {
          const product = await tx.product.findUnique({
            where: { id: item.productId },
          });
          if (product && product.kind === ProductKind.product) {
            await tx.product.update({
              where: { id: product.id },
              data: { stockQty: { increment: item.qty } },
            });
            await tx.stockMovement.create({
              data: {
                businessId,
                productId: product.id,
                kind: StockMovementKind.return,
                qty: item.qty,
                unitCost: product.costPrice,
              },
            });
          }
        }
      }

      if (
        ret.refundMethod === 'credit' ||
        ret.refundMethod === 'store_credit'
      ) {
        await tx.creditEntry.create({
          data: {
            businessId,
            customerId: ret.customerId!,
            kind: 'payment',
            amount: ret.refundAmount,
            note: `Return ${ret.id}${ret.refundMethod === 'store_credit' ? ' — store credit' : ''}`,
            orderId: ret.orderId,
          },
        });
      }

      const row = await tx.return.findUniqueOrThrow({
        where: { id: ret.id },
        include: { items: true },
      });

      await tx.auditLog.create({
        data: {
          businessId,
          actorUserId,
          action: 'return.approve',
          entity: 'Return',
          entityId: ret.id,
          after: {
            ...row,
          } as unknown as Prisma.InputJsonValue,
        },
      });

      return row;
    });

    // Card/online refunds are executed by Payments & Billing on the business's own connected
    // provider account (never decided there): the approval hands it a refund execution, which is
    // Ready, Approval Required (above the Owner threshold) or Manual Review when the sale wasn't
    // taken through a connected provider. The return itself is approved either way.
    if (ret.refundMethod === 'card' || ret.refundMethod === 'online') {
      const pay = this.payRefunds();
      if (pay) {
        const biz = await this.tenantPrisma.client.business.findUnique({
          where: { id: businessId },
          select: { id: true, parentId: true },
        });
        try {
          await pay.createFromReturn(
            updated,
            biz?.parentId ?? businessId,
            actorUserId ?? null,
          );
        } catch (e) {
          // The return is already approved; Payments' projector picks it up as Manual Review.
          this.logger.warn(
            `refund execution hand-off failed for ${ret.id}: ${(e as Error).message}`,
          );
        }
      }
    }

    // Best-effort, outside the transaction — same convention as OrdersService.createSale's
    // post-commit cash-register hook: not every business runs a cash register at all.
    if (ret.refundMethod === 'cash') {
      await this.cashRegister.recordRefundMovement(
        businessId,
        Number(ret.refundAmount),
        `Return ${ret.id}`,
      );
    }

    return updated;
  }

  async reject(businessId: string, id: string, reason?: string) {
    const actorUserId = this.cls.get<string>(CLS_KEY_USER_ID);
    const ret = await this.findPending(businessId, id);

    return this.tenantPrisma.client.return.update({
      where: { id: ret.id },
      data: {
        status: ReturnStatus.rejected,
        // No separate reviewer field exists — reused here to mean "who reviewed it", not just "who approved it".
        approvedByUserId: actorUserId,
        reason: reason ? `${ret.reason}\n\nRejected: ${reason}` : ret.reason,
      },
    });
  }

  private async policies(businessId: string) {
    const activeId = this.cls.get<string>(CLS_KEY_BUSINESS_ID) ?? businessId;
    return resolvePolicies(
      await this.tenantPrisma.client.business.findUnique({
        where: { id: activeId },
        select: { policies: true },
      }),
    );
  }

  private async findPending(businessId: string, id: string) {
    const ret = await this.tenantPrisma.client.return.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!ret || ret.businessId !== businessId) {
      throw new NotFoundException('Return not found');
    }
    if (ret.status !== ReturnStatus.pending) {
      throw new AppException(
        RETURN_ERROR_CODES.NOT_PENDING,
        `Return is already "${ret.status}"`,
        HttpStatus.CONFLICT,
      );
    }
    return ret;
  }

  /** Resolved lazily so Orders doesn't import the Payments module graph. */
  private payRefunds(): {
    createFromReturn: (
      r: Return,
      rootId: string,
      by: string | null,
    ) => Promise<unknown>;
  } | null {
    try {
      return this.moduleRef.get(PayRefundsService, { strict: false });
    } catch {
      return null;
    }
  }
}

/**
 * What the customer paid for each product on the order, in cents, plus how many units that covers.
 * The order's stored total (less any voucher, which is not cash and is not refunded as cash) is
 * split across lines by their exact discounted, taxed value, so the shares add up to the total.
 */
export function refundSharesByProduct(
  order: {
    total: Prisma.Decimal;
    discount: Prisma.Decimal;
    taxInclusive: boolean;
    voucherAmountApplied: Prisma.Decimal | null;
    items: {
      productId: string | null;
      name: string;
      price: Prisma.Decimal;
      qty: number;
      taxRatePercent: Prisma.Decimal | null;
    }[];
  },
  fallbackTaxRatePercent: number,
): Map<string, { qty: number; cents: number; name: string }> {
  const lines = computeLineAmounts(
    order.items.map((i) => ({
      price: i.price,
      qty: i.qty,
      taxRatePercent: i.taxRatePercent,
    })),
    order.discount,
    fallbackTaxRatePercent,
    order.taxInclusive,
  );
  const refundable = Math.max(
    0,
    toCents(dec(order.total).minus(dec(order.voucherAmountApplied))),
  );
  const cents = allocateCents(
    refundable,
    lines.map((l) => l.paid),
  );
  const out = new Map<string, { qty: number; cents: number; name: string }>();
  order.items.forEach((item, idx) => {
    if (!item.productId) return;
    const prev = out.get(item.productId);
    out.set(item.productId, {
      qty: (prev?.qty ?? 0) + item.qty,
      cents: (prev?.cents ?? 0) + cents[idx],
      name: prev?.name ?? item.name,
    });
  });
  return out;
}
