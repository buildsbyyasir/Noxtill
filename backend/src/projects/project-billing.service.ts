import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppException } from '../common/filters/app.exception';
import type { AuthenticatedUser } from '../common/tenancy/auth-context';
import { InvoiceBuilder, type InvoiceTx } from '../orders/invoice-builder';
import { ProjectsContextService, isoDay } from './projects-context.service';
import { ProjectsLoaderService } from './projects-loader.service';
import { ProjectsPermissionsService } from './projects-permissions.service';
import { PROJECT_ERRORS } from './projects.constants';

const Decimal = Prisma.Decimal;
type Decimal = Prisma.Decimal;

export const PROJECT_BILLING_ERRORS = {
  NO_CUSTOMER: 'PROJECT_BILLING_NO_CUSTOMER',
  NOTHING_TO_BILL: 'PROJECT_BILLING_NOTHING_TO_BILL',
  ALREADY_BILLED: 'PROJECT_BILLING_ALREADY_BILLED',
} as const;

interface EntryRow {
  id: string;
  number: string;
  taskId: string | null;
  businessUserId: string;
  date: Date;
  minutes: number;
  billRateSnapshot: Decimal | null;
}

export interface BillingLine {
  key: string;
  taskId: string | null;
  label: string;
  minutes: number;
  rate: string;
  /** minutes × rate ÷ 60, rounded half-up to cents once per line. */
  amount: string;
  entryIds: string[];
}

/** Hours to money: exact decimals, one rounding per invoice line. */
export function amountForMinutes(minutes: number, rate: Decimal): Decimal {
  return rate.mul(minutes).div(60).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

function hoursLabel(minutes: number): string {
  const hours = new Decimal(minutes)
    .div(60)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  return `${hours.toString()} h`;
}

/**
 * Approved billable hours become a real invoice. Lines group entries by task and bill rate; the
 * invoice and the "billed on" mark on every entry are written in one transaction, with the entry
 * rows locked first, so two people pressing the button never bill the same hour twice.
 */
@Injectable()
export class ProjectBillingService {
  constructor(
    private readonly ctx: ProjectsContextService,
    private readonly loader: ProjectsLoaderService,
    private readonly perms: ProjectsPermissionsService,
    private readonly invoices: InvoiceBuilder,
  ) {}

  private async visibleProject(actor: AuthenticatedUser, projectId: string) {
    await this.perms.assert(actor, 'View financials');
    const L = await this.loader.load(actor);
    if (!L.projects.some((p) => p.id === projectId)) {
      throw new AppException(
        PROJECT_ERRORS.NOT_FOUND,
        'Project not found',
        HttpStatus.NOT_FOUND,
      );
    }
    const project = await this.ctx.db.project.findFirst({
      where: { id: projectId, businessId: this.ctx.businessId() },
      select: { id: true, number: true, name: true, customerId: true },
    });
    if (!project) {
      throw new AppException(
        PROJECT_ERRORS.NOT_FOUND,
        'Project not found',
        HttpStatus.NOT_FOUND,
      );
    }
    const people = new Map(L.people.map((p) => [p.id, p.name]));
    const tasks = new Map(L.tasks.map((t) => [t.id, t]));
    return { project, people, tasks };
  }

  private unbilledWhere(projectId: string, upTo?: string) {
    return {
      businessId: this.ctx.businessId(),
      projectId,
      status: 'approved',
      billable: true,
      invoiceOrderId: null,
      ...(upTo ? { date: { lte: new Date(`${upTo}T00:00:00.000Z`) } } : {}),
    } satisfies Prisma.ProjectTimeEntryWhereInput;
  }

  private group(
    entries: EntryRow[],
    tasks: Map<string, { number: string; title?: string; name?: string }>,
  ): { lines: BillingLine[]; missingRate: EntryRow[] } {
    const missingRate = entries.filter((e) => e.billRateSnapshot == null);
    const groups = new Map<
      string,
      { taskId: string | null; rate: Decimal; entries: EntryRow[] }
    >();
    for (const e of entries) {
      if (e.billRateSnapshot == null) continue;
      const rate = new Decimal(e.billRateSnapshot);
      const key = `${e.taskId ?? '-'}|${rate.toFixed(2)}`;
      const g = groups.get(key) ?? { taskId: e.taskId, rate, entries: [] };
      g.entries.push(e);
      groups.set(key, g);
    }
    const lines = [...groups.entries()].map(([key, g]) => {
      const minutes = g.entries.reduce((a, e) => a + e.minutes, 0);
      const task = g.taskId ? tasks.get(g.taskId) : undefined;
      const taskName = task
        ? `${task.number} ${task.title ?? task.name ?? ''}`.trim()
        : 'General work';
      return {
        key,
        taskId: g.taskId,
        label: `${taskName}: ${hoursLabel(minutes)} at ${g.rate.toFixed(2)}/h`,
        minutes,
        rate: g.rate.toFixed(2),
        amount: amountForMinutes(minutes, g.rate).toFixed(2),
        entryIds: g.entries.map((e) => e.id),
      };
    });
    lines.sort((a, b) => a.label.localeCompare(b.label));
    return { lines, missingRate };
  }

  /** What would be billed now, without writing anything. */
  async preview(actor: AuthenticatedUser, projectId: string, upTo?: string) {
    const { project, people, tasks } = await this.visibleProject(
      actor,
      projectId,
    );
    const entries = await this.ctx.db.projectTimeEntry.findMany({
      where: this.unbilledWhere(projectId, upTo),
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    });
    const { lines, missingRate } = this.group(entries, tasks);
    const subtotal = lines.reduce((s, l) => s.add(l.amount), new Decimal(0));
    const billedOrders = await this.ctx.db.projectTimeEntry.groupBy({
      by: ['invoiceOrderId'],
      where: {
        businessId: this.ctx.businessId(),
        projectId,
        invoiceOrderId: { not: null },
      },
      _sum: { minutes: true },
    });
    return {
      project: {
        id: project.id,
        number: project.number,
        name: project.name,
        hasCustomer: !!project.customerId,
      },
      lines,
      subtotal: subtotal.toFixed(2),
      entries: entries.map((e) => ({
        id: e.id,
        number: e.number,
        who: people.get(e.businessUserId) ?? 'Former staff',
        date: isoDay(e.date)!,
        minutes: e.minutes,
        rate: e.billRateSnapshot
          ? new Decimal(e.billRateSnapshot).toFixed(2)
          : null,
      })),
      missingRate: missingRate.map((e) => ({
        id: e.id,
        number: e.number,
        minutes: e.minutes,
      })),
      invoices: billedOrders.map((b) => ({
        orderId: b.invoiceOrderId!,
        minutes: b._sum.minutes ?? 0,
      })),
    };
  }

  async invoice(
    actor: AuthenticatedUser,
    projectId: string,
    opts: { entryIds?: string[]; upTo?: string; notes?: string },
  ) {
    const { project, tasks } = await this.visibleProject(actor, projectId);
    if (!project.customerId) {
      throw new AppException(
        PROJECT_BILLING_ERRORS.NO_CUSTOMER,
        'Link this project to a customer before billing its hours',
        HttpStatus.BAD_REQUEST,
      );
    }
    const businessId = this.ctx.businessId();
    const customerId = project.customerId;
    const result = await this.ctx.db.$transaction(
      async (tx: InvoiceTx) => {
        const ids = opts.entryIds?.length ? opts.entryIds : null;
        // The locking read comes first: under REPEATABLE READ it reads the latest rows and takes
        // their locks, so a second biller waits here and then finds these hours already billed.
        const upTo = opts.upTo ? new Date(`${opts.upTo}T00:00:00.000Z`) : null;
        const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM project_time_entries
        WHERE business_id = ${businessId} AND project_id = ${projectId}
          AND status = 'approved' AND billable = 1 AND invoice_order_id IS NULL
          ${upTo ? Prisma.sql`AND date <= ${upTo}` : Prisma.empty}
          ${ids ? Prisma.sql`AND id IN (${Prisma.join(ids)})` : Prisma.empty}
        FOR UPDATE`;
        if (locked.length === 0) {
          throw new AppException(
            PROJECT_BILLING_ERRORS.NOTHING_TO_BILL,
            ids
              ? 'These hours were already billed, are not approved or are not billable. Reload and try again.'
              : 'There are no approved billable hours left to bill on this project',
            HttpStatus.CONFLICT,
          );
        }
        const candidateIds = locked.map((c) => c.id);
        const entries = await tx.projectTimeEntry.findMany({
          where: {
            ...this.unbilledWhere(projectId, opts.upTo),
            id: { in: candidateIds },
          },
          orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
        });
        if (ids && entries.length !== ids.length) {
          throw new AppException(
            PROJECT_BILLING_ERRORS.ALREADY_BILLED,
            'Some of these hours were already billed, are not approved or are not billable. Reload and try again.',
            HttpStatus.CONFLICT,
          );
        }
        const { lines } = this.group(entries, tasks);
        if (lines.length === 0) {
          throw new AppException(
            PROJECT_BILLING_ERRORS.NOTHING_TO_BILL,
            'None of these hours has a bill rate yet. Set a rate for the people involved first.',
            HttpStatus.CONFLICT,
          );
        }
        const billedIds = lines.flatMap((l) => l.entryIds);
        const { order, totals } = await this.invoices.issueInTx(tx, {
          businessId,
          customerId,
          lines: lines.map((l) => ({
            name: l.label,
            qty: 1,
            unitPrice: l.amount,
          })),
          notes:
            opts.notes?.trim() || `Hours for ${project.number} ${project.name}`,
          actorUserId: actor.sub,
          auditAction: 'project_time.invoice',
          auditMeta: { projectId, entries: billedIds.length },
        });
        const marked = await tx.projectTimeEntry.updateMany({
          where: { id: { in: billedIds }, invoiceOrderId: null },
          data: { invoiceOrderId: order.id, invoicedAt: new Date() },
        });
        if (marked.count !== billedIds.length) {
          throw new AppException(
            PROJECT_BILLING_ERRORS.ALREADY_BILLED,
            'Some of these hours were billed at the same moment. Nothing was billed; try again.',
            HttpStatus.CONFLICT,
          );
        }
        return {
          orderId: order.id,
          orderNo: order.orderNo,
          total: totals.total.toFixed(2),
          entriesBilled: billedIds.length,
          minutesBilled: lines.reduce((a, l) => a + l.minutes, 0),
          skippedWithoutRate: entries.length - billedIds.length,
        };
      },
      { timeout: 30_000, maxWait: 10_000 },
    );
    await this.ctx.activity(
      actor,
      'time.invoiced',
      `billed ${result.entriesBilled} time ${result.entriesBilled === 1 ? 'entry' : 'entries'} on invoice #${result.orderNo}`,
      { projectId },
    );
    return result;
  }
}
