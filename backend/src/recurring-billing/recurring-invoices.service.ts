import {
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, RecurringInvoiceStatus } from '@prisma/client';
import { AppException } from '../common/filters/app.exception';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { InvoiceBuilder } from '../orders/invoice-builder';
import {
  CreateRecurringInvoiceDto,
  RecurringInvoiceLineDto,
  UpdateRecurringInvoiceDto,
} from './dto/recurring-invoice.dto';
import {
  dateOnly,
  localDateString,
  periodDate,
  toDateString,
} from './recurring-period.util';

export const RECURRING_INVOICE_ERROR_CODES = {
  NOT_FOUND: 'RECURRING_INVOICE_NOT_FOUND',
  INVALID: 'RECURRING_INVOICE_INVALID',
  NOT_ACTIVE: 'RECURRING_INVOICE_NOT_ACTIVE',
  ENDED: 'RECURRING_INVOICE_ENDED',
} as const;

/** Never issue more than this many missed periods for one template in one run. */
export const MAX_CATCH_UP_CYCLES = 24;

const TX_OPTIONS = { timeout: 30_000, maxWait: 10_000 };

const DETAIL_INCLUDE = {
  customer: { select: { id: true, name: true, phone: true } },
  lines: { orderBy: { position: 'asc' } },
  runs: { orderBy: { periodDate: 'desc' }, take: 24 },
} satisfies Prisma.RecurringInvoiceInclude;

export interface IssueOutcome {
  recurringInvoiceId: string;
  issued: {
    periodDate: string;
    orderId: string;
    orderNo: number;
    total: string;
  }[];
  error?: string;
}

@Injectable()
export class RecurringInvoicesService {
  private readonly logger = new Logger(RecurringInvoicesService.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly invoices: InvoiceBuilder,
  ) {}

  private async businessToday(businessId: string, now: Date): Promise<Date> {
    const business = await this.tenantPrisma.client.business.findUniqueOrThrow({
      where: { id: businessId },
      select: { timezone: true },
    });
    return dateOnly(localDateString(now, business.timezone));
  }

  private async assertLines(
    businessId: string,
    lines: RecurringInvoiceLineDto[],
  ) {
    const productIds = [
      ...new Set(
        lines.map((l) => l.productId).filter((id): id is string => !!id),
      ),
    ];
    if (productIds.length === 0) return;
    const found = await this.tenantPrisma.client.product.count({
      where: { id: { in: productIds }, businessId },
    });
    if (found !== productIds.length) {
      throw new AppException(
        RECURRING_INVOICE_ERROR_CODES.INVALID,
        'One of the lines points to a product that does not exist',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private lineRows(businessId: string, lines: RecurringInvoiceLineDto[]) {
    return lines.map((line, position) => ({
      businessId,
      productId: line.productId ?? null,
      description: line.description.trim(),
      qty: line.qty,
      unitPrice: new Prisma.Decimal(line.unitPrice),
      position,
    }));
  }

  /** Total of one cycle before tax, exact. */
  private cycleSubtotal(lines: { qty: number; unitPrice: Prisma.Decimal }[]) {
    return lines
      .reduce(
        (sum, l) => sum.add(new Prisma.Decimal(l.unitPrice).mul(l.qty)),
        new Prisma.Decimal(0),
      )
      .toFixed(2);
  }

  private present<
    T extends { lines: { qty: number; unitPrice: Prisma.Decimal }[] },
  >(row: T) {
    return { ...row, cycleSubtotal: this.cycleSubtotal(row.lines) };
  }

  async create(
    businessId: string,
    actorUserId: string | null,
    dto: CreateRecurringInvoiceDto,
  ) {
    const customer = await this.tenantPrisma.client.customer.findFirst({
      where: { id: dto.customerId, businessId },
      select: { id: true },
    });
    if (!customer) {
      throw new AppException(
        RECURRING_INVOICE_ERROR_CODES.INVALID,
        'Customer not found',
        HttpStatus.BAD_REQUEST,
      );
    }
    const startDate = dateOnly(dto.startDate);
    const endDate = dto.endDate ? dateOnly(dto.endDate) : null;
    if (endDate && endDate < startDate) {
      throw new AppException(
        RECURRING_INVOICE_ERROR_CODES.INVALID,
        'The end date is before the first invoice date',
        HttpStatus.BAD_REQUEST,
      );
    }
    await this.assertLines(businessId, dto.lines);
    const created = await this.tenantPrisma.client.recurringInvoice.create({
      data: {
        businessId,
        customerId: dto.customerId,
        title: dto.title.trim(),
        frequency: dto.frequency,
        intervalCount: dto.intervalCount ?? 1,
        startDate,
        nextRunDate: startDate,
        endDate,
        maxCycles: dto.maxCycles ?? null,
        notes: dto.notes ?? null,
        createdById: actorUserId,
        lines: { create: this.lineRows(businessId, dto.lines) },
      },
      include: DETAIL_INCLUDE,
    });
    return this.present(created);
  }

  async list(businessId: string, status?: RecurringInvoiceStatus) {
    const rows = await this.tenantPrisma.client.recurringInvoice.findMany({
      where: { businessId, ...(status ? { status } : {}) },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        lines: { orderBy: { position: 'asc' } },
      },
      orderBy: [{ status: 'asc' }, { nextRunDate: 'asc' }],
      take: 500,
    });
    return rows.map((row) => this.present(row));
  }

  async findOne(businessId: string, id: string) {
    const row = await this.tenantPrisma.client.recurringInvoice.findFirst({
      where: { id, businessId },
      include: DETAIL_INCLUDE,
    });
    if (!row) {
      throw new NotFoundException({
        code: RECURRING_INVOICE_ERROR_CODES.NOT_FOUND,
        message: 'Recurring invoice not found',
      });
    }
    const orderIds = row.runs.map((r) => r.orderId);
    const orders = orderIds.length
      ? await this.tenantPrisma.client.order.findMany({
          where: { id: { in: orderIds } },
          select: {
            id: true,
            orderNo: true,
            total: true,
            payments: { select: { amount: true } },
          },
        })
      : [];
    const orderMap = new Map(orders.map((o) => [o.id, o]));
    return {
      ...this.present(row),
      runs: row.runs.map((run) => {
        const order = orderMap.get(run.orderId);
        const paid = (order?.payments ?? []).reduce(
          (sum, p) => sum.add(p.amount),
          new Prisma.Decimal(0),
        );
        return {
          ...run,
          orderNo: order?.orderNo ?? null,
          total: order ? order.total.toFixed(2) : null,
          paid: order ? paid.gte(order.total) : false,
        };
      }),
    };
  }

  async update(businessId: string, id: string, dto: UpdateRecurringInvoiceDto) {
    const existing = await this.findOne(businessId, id);
    if (existing.status === RecurringInvoiceStatus.ended) {
      throw new AppException(
        RECURRING_INVOICE_ERROR_CODES.ENDED,
        'This recurring invoice has ended and cannot be changed',
        HttpStatus.CONFLICT,
      );
    }
    if (dto.lines) await this.assertLines(businessId, dto.lines);
    const endDate =
      dto.endDate === undefined
        ? undefined
        : dto.endDate === null
          ? null
          : dateOnly(dto.endDate);
    if (endDate && endDate < existing.startDate) {
      throw new AppException(
        RECURRING_INVOICE_ERROR_CODES.INVALID,
        'The end date is before the first invoice date',
        HttpStatus.BAD_REQUEST,
      );
    }
    await this.tenantPrisma.client.$transaction(async (tx) => {
      await tx.recurringInvoice.update({
        where: { id },
        data: {
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(endDate !== undefined ? { endDate } : {}),
          ...(dto.maxCycles !== undefined ? { maxCycles: dto.maxCycles } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        },
      });
      if (dto.lines) {
        await tx.recurringInvoiceLine.deleteMany({
          where: { recurringInvoiceId: id },
        });
        await tx.recurringInvoiceLine.createMany({
          data: this.lineRows(businessId, dto.lines).map((l) => ({
            ...l,
            recurringInvoiceId: id,
          })),
        });
      }
    }, TX_OPTIONS);
    return this.findOne(businessId, id);
  }

  async setStatus(
    businessId: string,
    id: string,
    status: 'active' | 'paused' | 'ended',
  ) {
    const existing = await this.findOne(businessId, id);
    if (
      existing.status === RecurringInvoiceStatus.ended &&
      status !== 'ended'
    ) {
      throw new AppException(
        RECURRING_INVOICE_ERROR_CODES.ENDED,
        'This recurring invoice has ended. Create a new one to start billing again.',
        HttpStatus.CONFLICT,
      );
    }
    await this.tenantPrisma.client.recurringInvoice.update({
      where: { id },
      data: { status },
    });
    return this.findOne(businessId, id);
  }

  /**
   * Issues one cycle: locks the template row, re-checks it, writes the invoice and the run claim in
   * one transaction, and moves the schedule on. `early` issues the next period before its date.
   * Returns null when there is nothing to issue (paused, ended, or not yet due).
   */
  private async issueOne(
    businessId: string,
    id: string,
    today: Date,
    actorUserId: string | null,
    early: boolean,
  ) {
    return this.tenantPrisma.client.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM recurring_invoices WHERE id = ${id} AND business_id = ${businessId} FOR UPDATE`;
      const template = await tx.recurringInvoice.findFirst({
        where: { id, businessId },
        include: { lines: { orderBy: { position: 'asc' } } },
      });
      if (!template || template.status !== RecurringInvoiceStatus.active)
        return null;
      if (!early && template.nextRunDate > today) return null;
      const period = template.nextRunDate;
      if (template.endDate && period > template.endDate) {
        await tx.recurringInvoice.update({
          where: { id },
          data: { status: RecurringInvoiceStatus.ended },
        });
        return null;
      }
      if (
        template.maxCycles !== null &&
        template.cyclesIssued >= template.maxCycles
      ) {
        await tx.recurringInvoice.update({
          where: { id },
          data: { status: RecurringInvoiceStatus.ended },
        });
        return null;
      }

      const { order, totals } = await this.invoices.issueInTx(tx, {
        businessId,
        customerId: template.customerId,
        lines: template.lines.map((line) => ({
          productId: line.productId,
          name: line.description,
          qty: line.qty,
          unitPrice: line.unitPrice,
        })),
        notes: `${template.title} (period starting ${toDateString(period)})`,
        actorUserId,
        auditAction: 'recurring_invoice.issue',
        auditMeta: { recurringInvoiceId: id, periodDate: toDateString(period) },
      });
      await tx.recurringInvoiceRun.create({
        data: {
          businessId,
          recurringInvoiceId: id,
          periodDate: period,
          orderId: order.id,
          issuedById: actorUserId,
        },
      });
      const cyclesIssued = template.cyclesIssued + 1;
      const next = periodDate(
        template.startDate,
        template.frequency,
        template.intervalCount,
        cyclesIssued,
      );
      const finished =
        (template.maxCycles !== null && cyclesIssued >= template.maxCycles) ||
        (template.endDate !== null && next > template.endDate);
      await tx.recurringInvoice.update({
        where: { id },
        data: {
          cyclesIssued,
          nextRunDate: next,
          lastError: null,
          lastErrorAt: null,
          ...(finished ? { status: RecurringInvoiceStatus.ended } : {}),
        },
      });
      return {
        periodDate: toDateString(period),
        orderId: order.id,
        orderNo: order.orderNo,
        total: totals.total.toFixed(2),
      };
    }, TX_OPTIONS);
  }

  private async recordFailure(id: string, error: unknown) {
    const message = (
      error instanceof Error ? error.message : String(error)
    ).slice(0, 500);
    await this.tenantPrisma.client.recurringInvoice
      .update({
        where: { id },
        data: { lastError: message, lastErrorAt: new Date() },
      })
      .catch(() => undefined);
    return message;
  }

  /** Issues every period that is due, catching up missed ones (capped). */
  async issueDueFor(
    businessId: string,
    id: string,
    actorUserId: string | null,
    now = new Date(),
  ): Promise<IssueOutcome> {
    const today = await this.businessToday(businessId, now);
    const outcome: IssueOutcome = { recurringInvoiceId: id, issued: [] };
    try {
      for (let i = 0; i < MAX_CATCH_UP_CYCLES; i += 1) {
        const issued = await this.issueOne(
          businessId,
          id,
          today,
          actorUserId,
          false,
        );
        if (!issued) break;
        outcome.issued.push(issued);
      }
    } catch (error) {
      outcome.error = await this.recordFailure(id, error);
      this.logger.warn(`Recurring invoice ${id} failed: ${outcome.error}`);
    }
    return outcome;
  }

  /** "Send the next one now": issues the next period immediately, even before its date. */
  async issueNext(
    businessId: string,
    id: string,
    actorUserId: string | null,
    now = new Date(),
  ) {
    const existing = await this.findOne(businessId, id);
    if (existing.status !== RecurringInvoiceStatus.active) {
      throw new AppException(
        RECURRING_INVOICE_ERROR_CODES.NOT_ACTIVE,
        'Only an active recurring invoice can issue an invoice',
        HttpStatus.CONFLICT,
      );
    }
    const today = await this.businessToday(businessId, now);
    let issued: Awaited<ReturnType<typeof this.issueOne>>;
    try {
      issued = await this.issueOne(businessId, id, today, actorUserId, true);
    } catch (error) {
      await this.recordFailure(id, error);
      throw error;
    }
    if (!issued) {
      throw new AppException(
        RECURRING_INVOICE_ERROR_CODES.ENDED,
        'This recurring invoice has no more periods to bill',
        HttpStatus.CONFLICT,
      );
    }
    return { issued, recurringInvoice: await this.findOne(businessId, id) };
  }

  /** Runs every due template of one business. Used by the scheduler and by "Run due now". */
  async issueAllDue(
    businessId: string,
    actorUserId: string | null,
    now = new Date(),
  ) {
    const today = await this.businessToday(businessId, now);
    const due = await this.tenantPrisma.client.recurringInvoice.findMany({
      where: {
        businessId,
        status: RecurringInvoiceStatus.active,
        nextRunDate: { lte: today },
      },
      select: { id: true },
      orderBy: { nextRunDate: 'asc' },
      take: 500,
    });
    const results: IssueOutcome[] = [];
    for (const row of due) {
      results.push(
        await this.issueDueFor(businessId, row.id, actorUserId, now),
      );
    }
    return {
      templates: results.length,
      invoicesIssued: results.reduce((n, r) => n + r.issued.length, 0),
      failed: results.filter((r) => r.error).length,
      results,
    };
  }
}
