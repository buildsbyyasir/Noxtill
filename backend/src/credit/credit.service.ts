import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { AuditService } from '../common/audit/audit.service';
import { ActivityService } from '../activity/activity.service';
import { AppException } from '../common/filters/app.exception';
import { CLS_KEY_BUSINESS_ID } from '../common/tenancy/tenant.constants';
import { RecordPaymentDto } from './dto/record-payment.dto';
import { CreateInstallmentPlanDto } from './dto/create-installment-plan.dto';
import { WriteOffCreditDto } from './dto/write-off-credit.dto';
import {
  DebtorRow,
  buildLedgerRows,
  allocateFifoForCustomer,
} from './credit.types';
import {
  CREDIT_ERROR_CODES,
  OVERDUE_BUCKETS,
  WRITE_OFF_CONFIRM_PHRASE,
} from './credit.constants';
import { generateReviewToken } from '../reviews/review-token.util';
import { resolvePolicies } from '../common/policies/policies.service';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Credit ledger (BE-030): debtors list from v_credit_balances + record-payment. */
@Injectable()
export class CreditService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly cls: ClsService,
    private readonly auditService: AuditService,
    private readonly activity: ActivityService,
  ) {}

  /** Outstanding view (UPD-BE-093) — `sort=overdue` is a thin sort param on this same real query, no new model. Two literal tagged-template queries (never string-built SQL) since ORDER BY can't be parameterized. */
  async listDebtors(sort: 'balance' | 'overdue' = 'balance') {
    const businessId = this.cls.get<string>(CLS_KEY_BUSINESS_ID);
    const rows =
      sort === 'overdue'
        ? await this.tenantPrisma.client.$queryRaw<DebtorRow[]>`
            SELECT v.customer_id, c.name, c.phone, v.balance, v.last_entry_at, v.days_outstanding, c.opted_out
            FROM v_credit_balances v
            JOIN customers c ON c.id = v.customer_id
            WHERE v.business_id = ${businessId} AND v.balance > 0
            ORDER BY v.days_outstanding DESC
          `
        : await this.tenantPrisma.client.$queryRaw<DebtorRow[]>`
            SELECT v.customer_id, c.name, c.phone, v.balance, v.last_entry_at, v.days_outstanding, c.opted_out
            FROM v_credit_balances v
            JOIN customers c ON c.id = v.customer_id
            WHERE v.business_id = ${businessId} AND v.balance > 0
            ORDER BY v.balance DESC
          `;

    return rows.map((row) => ({
      customerId: row.customer_id,
      name: row.name,
      phone: row.phone,
      balance: Number(row.balance),
      lastEntryAt: row.last_entry_at,
      // Credit aging fix (UPD-INT-006) — MySQL reports days_outstanding as BIGINT through the
      // window-function-based v_credit_balances view, which mysql2 decodes as a JS bigint.
      daysOutstanding: Number(row.days_outstanding),
      optedOutOfReminders: Boolean(row.opted_out),
    }));
  }

  /**
   * Credit Sales screen — every real credit-creating entry, cross-customer, with the originating
   * order (if any) and a FIFO-allocated paid/remaining per sale. See `allocateFifoForCustomer`'s
   * doc comment: the paid/remaining split is a display-only convention, not a stored fact.
   */
  async listCreditSales() {
    const businessId = this.cls.get<string>(CLS_KEY_BUSINESS_ID);
    const creditEntries = await this.tenantPrisma.client.creditEntry.findMany({
      where: { businessId, kind: 'credit' },
      include: {
        customer: true,
        order: {
          include: {
            staffUser: {
              include: { user: { select: { id: true, name: true } } },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (creditEntries.length === 0) return [];

    const customerIds = [...new Set(creditEntries.map((e) => e.customerId))];
    const allEntries = await this.tenantPrisma.client.creditEntry.findMany({
      where: { businessId, customerId: { in: customerIds } },
      orderBy: { createdAt: 'asc' },
    });
    const byCustomer = new Map<string, typeof allEntries>();
    for (const entry of allEntries) {
      const list = byCustomer.get(entry.customerId) ?? [];
      list.push(entry);
      byCustomer.set(entry.customerId, list);
    }
    const allocationByCustomer = new Map<
      string,
      Map<string, { paid: number; remaining: number }>
    >();
    for (const [customerId, list] of byCustomer) {
      allocationByCustomer.set(
        customerId,
        allocateFifoForCustomer(
          list.map((e) => ({
            id: e.id,
            kind: e.kind,
            amount: Number(e.amount),
            createdAt: e.createdAt,
          })),
        ),
      );
    }

    return creditEntries.map((e) => {
      const alloc = allocationByCustomer.get(e.customerId)?.get(e.id) ?? {
        paid: 0,
        remaining: Number(e.amount),
      };
      return {
        id: e.id,
        customerId: e.customerId,
        customerName: e.customer.name,
        customerPhone: e.customer.phone,
        createdAt: e.createdAt,
        amount: Number(e.amount),
        paid: round2(alloc.paid),
        remaining: round2(alloc.remaining),
        orderNo: e.order?.orderNo ?? null,
        staffName: e.order?.staffUser?.user.name ?? null,
      };
    });
  }

  /** Payments screen — every real payment entry, cross-customer, with the customer's own running
   * balance immediately after that payment (from the same `buildLedgerRows` math the statement uses). */
  async listPayments() {
    const businessId = this.cls.get<string>(CLS_KEY_BUSINESS_ID);
    const payments = await this.tenantPrisma.client.creditEntry.findMany({
      where: { businessId, kind: 'payment' },
      include: { customer: true },
      orderBy: { createdAt: 'desc' },
    });
    if (payments.length === 0) return [];

    const customerIds = [...new Set(payments.map((p) => p.customerId))];
    const allEntries = await this.tenantPrisma.client.creditEntry.findMany({
      where: { businessId, customerId: { in: customerIds } },
      orderBy: { createdAt: 'asc' },
    });
    const byCustomer = new Map<string, typeof allEntries>();
    for (const entry of allEntries) {
      const list = byCustomer.get(entry.customerId) ?? [];
      list.push(entry);
      byCustomer.set(entry.customerId, list);
    }
    const balanceAfterById = new Map<string, number>();
    for (const [, list] of byCustomer) {
      for (const row of buildLedgerRows(list)) {
        balanceAfterById.set(row.id, row.runningBalance);
      }
    }

    return payments.map((p) => ({
      id: p.id,
      customerId: p.customerId,
      customerName: p.customer.name,
      customerPhone: p.customer.phone,
      createdAt: p.createdAt,
      amount: round2(Number(p.amount)),
      method: p.method,
      note: p.note,
      balanceAfter: round2(balanceAfterById.get(p.id) ?? 0),
    }));
  }

  /** Same rows the PDF statement (BE-032) renders, as JSON — powers the credit screen's inline statement preview. */
  async getLedger(customerId: string) {
    const customer = await this.tenantPrisma.client.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    const entries = await this.tenantPrisma.client.creditEntry.findMany({
      where: { customerId },
      orderBy: { createdAt: 'asc' },
    });

    const rows = buildLedgerRows(entries);

    return {
      customerId,
      name: customer.name,
      phone: customer.phone,
      balance: rows.length ? rows[rows.length - 1].runningBalance : 0,
      entries: rows,
    };
  }

  /**
   * Statements screen KPIs — real counts from the `Message` audit trail every statement send
   * creates (`credit_statement_ready`). There's no persisted `Statement` record at all (every PDF
   * is generated fresh on demand), so there's no "opened"/"pending"/"failed" status to surface —
   * only "sent this period" and how many of those were actually delivered.
   */
  async statementStats(days: number) {
    const businessId = this.cls.get<string>(CLS_KEY_BUSINESS_ID);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const [sent, delivered] = await Promise.all([
      this.tenantPrisma.client.message.count({
        where: {
          businessId,
          templateKey: 'credit_statement_ready',
          createdAt: { gte: since },
        },
      }),
      this.tenantPrisma.client.message.count({
        where: {
          businessId,
          templateKey: 'credit_statement_ready',
          createdAt: { gte: since },
          status: { in: ['delivered', 'read'] },
        },
      }),
    ]);
    return { days, sent, delivered };
  }

  /** Due Today screen's "collected-today" card (UPD-FE-076) — real payments received today, from any source (direct record-payment or a paid instalment, both write `CreditEntry.kind = 'payment'`). */
  async collectedToday(): Promise<number> {
    const businessId = this.cls.get<string>(CLS_KEY_BUSINESS_ID);
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);

    const result = await this.tenantPrisma.client.creditEntry.aggregate({
      where: { businessId, kind: 'payment', createdAt: { gte: todayStart } },
      _sum: { amount: true },
    });
    return round2(Number(result._sum.amount ?? 0));
  }

  /** Credit Outstanding KPI drawer fix-it: a real day-over-day history from the nightly
   * `CreditBalanceSnapshot` job, so the drawer can show a genuine delta instead of only ever a
   * current value. Returns oldest-to-newest; a business younger than `days` just gets fewer rows. */
  async balanceHistory(days = 8): Promise<{ date: string; balance: number }[]> {
    const businessId = this.cls.get<string>(CLS_KEY_BUSINESS_ID);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const rows = await this.tenantPrisma.client.creditBalanceSnapshot.findMany({
      where: { businessId, snapshotDate: { gte: since } },
      orderBy: { snapshotDate: 'asc' },
    });
    return rows.map((r) => ({
      date: r.snapshotDate.toISOString().slice(0, 10),
      balance: round2(Number(r.balance)),
    }));
  }

  async getBalance(customerId: string): Promise<number> {
    const businessId = this.cls.get<string>(CLS_KEY_BUSINESS_ID);
    const rows = await this.tenantPrisma.client.$queryRaw<
      { balance: string }[]
    >`
      SELECT balance FROM v_credit_balances WHERE business_id = ${businessId} AND customer_id = ${customerId}
    `;
    return rows[0] ? Number(rows[0].balance) : 0;
  }

  /**
   * Credit Limits screen (C-4). The limit that `enforceCreditLimit` applies on every credit sale is
   * the customer's own `creditLimit` when set, otherwise the business default policy
   * `credit.defaultLimit` (null = no limit). Lists everyone who owes something or has their own
   * limit, with used / available against the effective limit.
   */
  async listLimits() {
    const businessId = this.cls.get<string>(CLS_KEY_BUSINESS_ID);
    const business = await this.tenantPrisma.client.business.findUnique({
      where: { id: businessId },
      select: { policies: true },
    });
    const defaultLimit = resolvePolicies(business).num('credit.defaultLimit');
    const balanceRows = await this.tenantPrisma.client.$queryRaw<
      { customer_id: string; balance: string }[]
    >`
      SELECT customer_id, balance FROM v_credit_balances WHERE business_id = ${businessId} AND balance > 0
    `;
    const balances = new Map(
      balanceRows.map((r) => [r.customer_id, round2(Number(r.balance))]),
    );
    const customers = await this.tenantPrisma.client.customer.findMany({
      where: {
        businessId,
        OR: [
          { creditLimit: { not: null } },
          { id: { in: [...balances.keys()] } },
        ],
      },
      select: { id: true, name: true, phone: true, creditLimit: true },
    });
    const rows = customers.map((c) => {
      const ownLimit = c.creditLimit === null ? null : Number(c.creditLimit);
      const limit = ownLimit ?? defaultLimit;
      const balance = balances.get(c.id) ?? 0;
      return {
        customerId: c.id,
        name: c.name,
        phone: c.phone,
        balance,
        creditLimit: ownLimit,
        effectiveLimit: limit,
        limitSource:
          ownLimit !== null ? 'customer' : limit !== null ? 'default' : 'none',
        available: limit === null ? null : round2(Math.max(0, limit - balance)),
        utilisation:
          limit === null || limit <= 0 ? null : round2(balance / limit),
        overLimit: limit !== null && balance > limit + 1e-9,
      };
    });
    rows.sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
    return { defaultLimit, rows };
  }

  async setLimit(customerId: string, creditLimit: number | null) {
    const customer = await this.tenantPrisma.client.customer.findUnique({
      where: { id: customerId },
      select: { id: true, name: true, creditLimit: true },
    });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }
    const value = creditLimit === null ? null : round2(creditLimit);
    await this.tenantPrisma.client.customer.update({
      where: { id: customerId },
      data: { creditLimit: value },
    });
    await this.auditService.log({
      entity: 'Customer',
      entityId: customerId,
      action: 'credit.limit_set',
      before: {
        creditLimit:
          customer.creditLimit === null ? null : Number(customer.creditLimit),
      },
      after: { creditLimit: value },
    });
    return { customerId, creditLimit: value };
  }

  async recordPayment(dto: RecordPaymentDto) {
    const customer = await this.tenantPrisma.client.customer.findUnique({
      where: { id: dto.customerId },
    });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    const businessId = customer.businessId;
    // C-1: a payment may not exceed what the customer owes (it would push the balance negative and
    // inflate "collected today"). Read + insert run in one transaction with the customer row locked,
    // so two tills recording at once can't both pass the check.
    const { entry, before } = await this.tenantPrisma.client.$transaction(
      async (tx) => {
        await tx.$queryRaw`
          SELECT id FROM customers WHERE id = ${dto.customerId} AND business_id = ${businessId} FOR UPDATE
        `;
        const rows = await tx.$queryRaw<{ balance: string }[]>`
          SELECT balance FROM v_credit_balances WHERE business_id = ${businessId} AND customer_id = ${dto.customerId}
        `;
        const balance = rows[0] ? round2(Number(rows[0].balance)) : 0;
        if (dto.amount > balance + 0.004) {
          throw new AppException(
            CREDIT_ERROR_CODES.PAYMENT_EXCEEDS_BALANCE,
            balance > 0
              ? `Cannot record ${dto.amount}: the outstanding balance is only ${balance}`
              : 'This customer has no outstanding credit balance to pay',
            HttpStatus.BAD_REQUEST,
          );
        }
        const created = await tx.creditEntry.create({
          data: {
            businessId,
            customerId: dto.customerId,
            kind: 'payment',
            amount: dto.amount,
            method: dto.method,
            note: dto.note,
          },
        });
        return { entry: created, before: balance };
      },
    );

    const after = await this.getBalance(dto.customerId);

    await this.auditService.log({
      entity: 'CreditEntry',
      entityId: entry.id,
      action: 'credit.payment',
      before: { balance: before },
      after: { balance: after, entry },
    });

    await this.activity.record(businessId, {
      type: 'payment',
      description: `Credit payment from ${customer.name} — ${dto.amount}`,
      amount: dto.amount,
      entityType: 'CreditEntry',
      entityId: entry.id,
    });

    return { entry, balanceBefore: before, balanceAfter: after };
  }

  /**
   * Instalment plans (UPD-BE-021). Deliberately writes NO `CreditEntry` here — a plan only
   * schedules how an existing balance gets paid down; each line becomes a real ledger entry only
   * once `InstallmentsService.pay()` actually marks it paid. `totalAmount` must equal the sum of
   * the line amounts, which catches data-entry mistakes without needing to also cross-check the
   * live balance (a plan may legitimately be created ahead of the debt it covers).
   */
  async createInstallmentPlan(
    customerId: string,
    dto: CreateInstallmentPlanDto,
  ) {
    const customer = await this.tenantPrisma.client.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    const sum = round2(dto.installments.reduce((s, i) => s + i.amount, 0));
    if (sum !== round2(dto.totalAmount)) {
      throw new AppException(
        CREDIT_ERROR_CODES.PLAN_AMOUNT_MISMATCH,
        `Instalment amounts sum to ${sum}, which doesn't match totalAmount ${dto.totalAmount}`,
        HttpStatus.BAD_REQUEST,
      );
    }

    return this.tenantPrisma.client.installmentPlan.create({
      data: {
        businessId: customer.businessId,
        customerId,
        totalAmount: dto.totalAmount,
        note: dto.note,
        installments: {
          create: dto.installments.map((line, i) => ({
            businessId: customer.businessId,
            seq: i + 1,
            amount: line.amount,
            dueDate: new Date(line.dueDate),
          })),
        },
      },
      include: { installments: { orderBy: { seq: 'asc' } } },
    });
  }

  listInstallmentPlans(customerId: string) {
    return this.tenantPrisma.client.installmentPlan.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      include: { installments: { orderBy: { seq: 'asc' } } },
    });
  }

  /**
   * Write-off (UPD-BE-023) — owner-only (enforced at the controller), irreversible, capped at the
   * customer's current real balance, and gated behind a typed confirmation phrase. Reuses the
   * exact same before/after-balance + audit-log + activity-record shape as `recordPayment`, just
   * with `kind: 'write_off'` so it's never confused with a real payment received.
   */
  async writeOff(customerId: string, dto: WriteOffCreditDto) {
    if (dto.confirm !== WRITE_OFF_CONFIRM_PHRASE) {
      throw new AppException(
        CREDIT_ERROR_CODES.WRITE_OFF_CONFIRMATION_MISMATCH,
        `Type "${WRITE_OFF_CONFIRM_PHRASE}" exactly to confirm this irreversible action`,
        HttpStatus.BAD_REQUEST,
      );
    }

    const customer = await this.tenantPrisma.client.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    const before = await this.getBalance(customerId);
    if (dto.amount > before) {
      throw new AppException(
        CREDIT_ERROR_CODES.WRITE_OFF_EXCEEDS_BALANCE,
        `Cannot write off ${dto.amount} — outstanding balance is only ${before}`,
        HttpStatus.BAD_REQUEST,
      );
    }

    const businessId = customer.businessId;
    const entry = await this.tenantPrisma.client.creditEntry.create({
      data: {
        businessId,
        customerId,
        kind: 'write_off',
        amount: dto.amount,
        note: dto.reason,
      },
    });

    const after = await this.getBalance(customerId);

    await this.auditService.log({
      entity: 'CreditEntry',
      entityId: entry.id,
      action: 'credit.write_off',
      before: { balance: before },
      after: { balance: after, entry, reason: dto.reason },
    });

    await this.activity.record(businessId, {
      type: 'payment',
      description: `Wrote off ${dto.amount} for ${customer.name}: ${dto.reason}`,
      amount: dto.amount,
      entityType: 'CreditEntry',
      entityId: entry.id,
    });

    return { entry, balanceBefore: before, balanceAfter: after };
  }

  /** Transparent ledger links (UPD-BE-022) — reuses one active link per customer rather than minting a new one on every call. */
  async createShareLink(customerId: string) {
    const customer = await this.tenantPrisma.client.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    const existing = await this.tenantPrisma.client.creditShareLink.findFirst({
      where: { customerId, revoked: false },
    });
    if (existing) {
      return existing;
    }

    return this.tenantPrisma.client.creditShareLink.create({
      data: {
        businessId: customer.businessId,
        customerId,
        token: generateReviewToken(),
      },
    });
  }

  listShareLinks(customerId: string) {
    return this.tenantPrisma.client.creditShareLink.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokeShareLink(id: string) {
    const link = await this.tenantPrisma.client.creditShareLink.findUnique({
      where: { id },
    });
    if (!link) {
      throw new NotFoundException('Share link not found');
    }
    return this.tenantPrisma.client.creditShareLink.update({
      where: { id },
      data: { revoked: true },
    });
  }

  /**
   * Overdue ageing (UPD-BE-094) — buckets every real debtor by `days_outstanding`. "At-risk"
   * (a real, computed signal, not a fabricated score) is 90+ days overdue AND no active
   * `InstallmentPlan` — i.e. overdue with no repayment plan in place.
   */
  async overdueAgeing() {
    const debtors = await this.listDebtors('overdue');
    const buckets = OVERDUE_BUCKETS.map((bucket) => ({
      key: bucket.key,
      count: 0,
      total: 0,
    }));

    for (const debtor of debtors) {
      const bucket = OVERDUE_BUCKETS.find(
        (b) =>
          debtor.daysOutstanding >= b.min && debtor.daysOutstanding <= b.max,
      );
      const target = buckets.find((b) => b.key === bucket?.key);
      if (target) {
        target.count += 1;
        target.total = round2(target.total + debtor.balance);
      }
    }

    const ninetyPlusDebtors = debtors.filter((d) => d.daysOutstanding >= 90);
    const atRiskDebtors = await Promise.all(
      ninetyPlusDebtors.map(async (d) => {
        const activePlan =
          await this.tenantPrisma.client.installmentPlan.findFirst({
            where: { customerId: d.customerId, status: 'active' },
          });
        return activePlan ? null : d;
      }),
    );
    const atRisk = atRiskDebtors.filter(
      (d): d is (typeof debtors)[number] => d !== null,
    );

    return {
      buckets,
      atRisk: {
        count: atRisk.length,
        total: round2(atRisk.reduce((sum, d) => sum + d.balance, 0)),
        debtors: atRisk,
      },
    };
  }

  /**
   * Recovery Reports (UPD-BE-096) — real `CreditEntry` aggregates over the trailing `months`, plus
   * `netExposure`, a current snapshot (not period-scoped) of every real outstanding balance.
   */
  async recoveryReport(months = 6) {
    const businessId = this.cls.get<string>(CLS_KEY_BUSINESS_ID);
    const since = new Date();
    since.setUTCMonth(since.getUTCMonth() - months);
    since.setUTCDate(1);
    since.setUTCHours(0, 0, 0, 0);

    const rows = await this.tenantPrisma.client.$queryRaw<
      { month: string; kind: string; total: string }[]
    >`
      SELECT DATE_FORMAT(created_at, '%Y-%m') AS month, kind, SUM(amount) AS total
      FROM credit_entries
      WHERE business_id = ${businessId} AND created_at >= ${since}
      GROUP BY month, kind
      ORDER BY month
    `;

    const months_ = new Map<
      string,
      { extended: number; recovered: number; writtenOff: number }
    >();
    for (const row of rows) {
      const entry = months_.get(row.month) ?? {
        extended: 0,
        recovered: 0,
        writtenOff: 0,
      };
      const amount = round2(Number(row.total));
      if (row.kind === 'credit') entry.extended = amount;
      else if (row.kind === 'payment') entry.recovered = amount;
      else if (row.kind === 'write_off') entry.writtenOff = amount;
      months_.set(row.month, entry);
    }

    const trend = Array.from(months_.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, values]) => ({
        month,
        ...values,
        recoveryRate:
          values.extended > 0
            ? round2((values.recovered / values.extended) * 100)
            : 0,
      }));

    const extended = round2(trend.reduce((sum, r) => sum + r.extended, 0));
    const recovered = round2(trend.reduce((sum, r) => sum + r.recovered, 0));
    const writtenOff = round2(trend.reduce((sum, r) => sum + r.writtenOff, 0));

    const [{ total: netExposureRaw } = { total: null }] = await this
      .tenantPrisma.client.$queryRaw<{ total: string | null }[]>`
        SELECT SUM(balance) AS total FROM v_credit_balances
        WHERE business_id = ${businessId} AND balance > 0
      `;

    return {
      months,
      extended,
      recovered,
      recoveryRate: extended > 0 ? round2((recovered / extended) * 100) : 0,
      writtenOff,
      netExposure: netExposureRaw ? round2(Number(netExposureRaw)) : 0,
      trend,
    };
  }
}
