import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import {
  AppointmentSeriesStatus,
  AppointmentSource,
  AppointmentStatus,
  ProductKind,
} from '@prisma/client';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { AppException } from '../common/filters/app.exception';
import { assertSlotAvailable, lockBusinessBookings } from './booking-lock.util';
import { assertBufferAvailable } from './booking-buffer.util';
import { nextBookingNo } from './booking-number.util';
import { BOOKING_ERROR_CODES } from './bookings.constants';
import {
  AppointmentsService,
  assertEligibleStaff,
} from './appointments.service';
import {
  addToWall,
  fromWallClock,
  generateOccurrences,
  toWallClock,
  wallDayDiff,
} from './recurrence.util';
import type {
  CreateAppointmentSeriesDto,
  SeriesEditScope,
  UpdateSeriesOccurrenceDto,
} from './dto/appointment-series.dto';

export const SERIES_ERROR_CODES = {
  NOT_FOUND: 'BOOKING_SERIES_NOT_FOUND',
  NOT_IN_SERIES: 'BOOKING_NOT_IN_SERIES',
  RULE_INVALID: 'BOOKING_SERIES_RULE_INVALID',
  CONFLICTS: 'BOOKING_SERIES_CONFLICTS',
  NOTHING_TO_CHANGE: 'BOOKING_SERIES_NOTHING_TO_CHANGE',
} as const;

/** Statuses an occurrence can still be moved or cancelled from. */
const OPEN_STATUSES: AppointmentStatus[] = [
  AppointmentStatus.requested,
  AppointmentStatus.booked,
  AppointmentStatus.confirmed,
];

const TX_OPTIONS = { timeout: 60_000, maxWait: 10_000 };

type Tx = Parameters<
  Parameters<TenantPrismaService['client']['$transaction']>[0]
>[0];

export interface SeriesConflict {
  startsAt: string;
  reason: string;
}

/** 409 that also lists which dates clash, rendered by the global filter as `details.conflicts`. */
export class SeriesConflictException extends HttpException {
  constructor(message: string, conflicts: SeriesConflict[]) {
    super(
      { code: SERIES_ERROR_CODES.CONFLICTS, message, details: { conflicts } },
      HttpStatus.CONFLICT,
    );
  }
}

function conflictReason(error: unknown): string | null {
  if (!(error instanceof AppException)) return null;
  const body = error.getResponse() as { code?: string; message?: string };
  if (body.code !== BOOKING_ERROR_CODES.SLOT_UNAVAILABLE) return null;
  return body.message ?? 'Slot unavailable';
}

/**
 * LEDGER recurring appointments. A series books every occurrence up front as a real Appointment,
 * each inside the same transaction and through the same slot lock + buffer checks as a single
 * booking, so a series can never double-book a staff member. Edits follow calendar-app semantics:
 * "this" changes one occurrence (and detaches it), "following" splits the series at that
 * occurrence, "all" changes every open occurrence from today on.
 */
@Injectable()
export class AppointmentSeriesService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly appointments: AppointmentsService,
  ) {}

  private async loadService(businessId: string, serviceId: string) {
    const service = await this.tenantPrisma.client.product.findFirst({
      where: { id: serviceId, businessId, kind: ProductKind.service },
    });
    if (!service) {
      throw new AppException(
        BOOKING_ERROR_CODES.SERVICE_NOT_FOUND,
        'Service not found',
        HttpStatus.NOT_FOUND,
      );
    }
    return service;
  }

  private async businessTimezone(businessId: string): Promise<string> {
    const business = await this.tenantPrisma.client.business.findFirst({
      where: { id: businessId },
      select: { timezone: true },
    });
    return business?.timezone || 'UTC';
  }

  private rule(dto: CreateAppointmentSeriesDto, timeZone: string) {
    if (!dto.count && !dto.until) {
      throw new AppException(
        SERIES_ERROR_CODES.RULE_INVALID,
        'Say how many times the appointment repeats, or the date it ends.',
        HttpStatus.BAD_REQUEST,
      );
    }
    const anchor = new Date(dto.startsAt);
    const until = dto.until ? new Date(dto.until) : null;
    if (until && until.getTime() < anchor.getTime()) {
      throw new AppException(
        SERIES_ERROR_CODES.RULE_INVALID,
        'The end date is before the first appointment.',
        HttpStatus.BAD_REQUEST,
      );
    }
    const starts = generateOccurrences({
      anchor,
      timeZone,
      frequency: dto.frequency,
      interval: dto.interval ?? 1,
      count: dto.count ?? null,
      until,
    });
    if (starts.length < 2) {
      throw new AppException(
        SERIES_ERROR_CODES.RULE_INVALID,
        'This rule only produces one appointment. Book it as a single appointment instead.',
        HttpStatus.BAD_REQUEST,
      );
    }
    return { anchor, until, starts };
  }

  /** Runs the canonical slot + buffer checks for one occurrence; returns a reason when taken. */
  private async checkSlot(
    tx: Tx,
    params: {
      businessId: string;
      staffId: string | null;
      serviceId: string;
      startsAt: Date;
      endsAt: Date;
      bufferBeforeMin: number | null;
      bufferAfterMin: number | null;
      excludeAppointmentIds?: string[];
    },
  ): Promise<string | null> {
    try {
      await assertSlotAvailable(tx, {
        businessId: params.businessId,
        staffId: params.staffId,
        serviceId: params.serviceId,
        startsAt: params.startsAt,
        endsAt: params.endsAt,
        excludeAppointmentIds: params.excludeAppointmentIds,
      });
      await assertBufferAvailable(tx, {
        businessId: params.businessId,
        staffId: params.staffId,
        startsAt: params.startsAt,
        endsAt: params.endsAt,
        bufferBeforeMin: params.bufferBeforeMin,
        bufferAfterMin: params.bufferAfterMin,
        excludeAppointmentIds: params.excludeAppointmentIds,
      });
      return null;
    } catch (error) {
      const reason = conflictReason(error);
      if (reason === null) throw error;
      return reason;
    }
  }

  /** Dates the rule produces and which are already taken, without booking anything. */
  async preview(businessId: string, dto: CreateAppointmentSeriesDto) {
    const service = await this.loadService(businessId, dto.serviceId);
    assertEligibleStaff(service, dto.staffId);
    const timeZone = await this.businessTimezone(businessId);
    const { starts } = this.rule(dto, timeZone);
    const durationMs = (service.durationMin ?? 30) * 60_000;
    const staffId = dto.staffId ?? null;
    // A read-only pass: the transaction is rolled back so the slot locks it takes are released.
    const occurrences: {
      startsAt: string;
      endsAt: string;
      conflict: string | null;
    }[] = [];
    await this.tenantPrisma.client
      .$transaction(async (tx) => {
        await lockBusinessBookings(tx, businessId);
        for (const startsAt of starts) {
          const endsAt = new Date(startsAt.getTime() + durationMs);
          const conflict = await this.checkSlot(tx, {
            businessId,
            staffId,
            serviceId: service.id,
            startsAt,
            endsAt,
            bufferBeforeMin: service.bufferBeforeMin,
            bufferAfterMin: service.bufferAfterMin,
          });
          occurrences.push({
            startsAt: startsAt.toISOString(),
            endsAt: endsAt.toISOString(),
            conflict,
          });
        }
        throw new PreviewRollback();
      }, TX_OPTIONS)
      .catch((error: unknown) => {
        if (!(error instanceof PreviewRollback)) throw error;
      });
    return {
      timeZone,
      occurrences,
      conflicts: occurrences.filter((o) => o.conflict).length,
    };
  }

  async create(
    businessId: string,
    actorUserId: string | null,
    dto: CreateAppointmentSeriesDto,
  ) {
    const service = await this.loadService(businessId, dto.serviceId);
    assertEligibleStaff(service, dto.staffId);
    if (service.depositRequired && Number(service.depositAmount ?? 0) > 0) {
      throw new AppException(
        BOOKING_ERROR_CODES.DEPOSIT_REQUIRED,
        `"${service.name}" needs a deposit for each booking, so it can't be booked as a repeating series. Book the appointments one at a time.`,
        HttpStatus.BAD_REQUEST,
      );
    }
    const timeZone = await this.businessTimezone(businessId);
    const { anchor, until, starts } = this.rule(dto, timeZone);
    const durationMin = service.durationMin ?? 30;
    const staffId = dto.staffId ?? null;

    if (staffId) {
      const staff = await this.tenantPrisma.client.businessUser.findFirst({
        where: { id: staffId, businessId, active: true },
        select: { id: true },
      });
      if (!staff) {
        throw new AppException(
          BOOKING_ERROR_CODES.STAFF_NOT_ELIGIBLE,
          'The selected staff member is not active in this business',
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    return this.tenantPrisma.client.$transaction(async (tx) => {
      await lockBusinessBookings(tx, businessId);
      const customerId = await this.resolveCustomer(tx, businessId, dto);
      const free: Date[] = [];
      const conflicts: SeriesConflict[] = [];
      for (const startsAt of starts) {
        const endsAt = new Date(startsAt.getTime() + durationMin * 60_000);
        const reason = await this.checkSlot(tx, {
          businessId,
          staffId,
          serviceId: service.id,
          startsAt,
          endsAt,
          bufferBeforeMin: service.bufferBeforeMin,
          bufferAfterMin: service.bufferAfterMin,
        });
        if (reason)
          conflicts.push({ startsAt: startsAt.toISOString(), reason });
        else free.push(startsAt);
      }
      if (conflicts.length > 0 && !dto.skipConflicts) {
        throw new SeriesConflictException(
          `${conflicts.length} of ${starts.length} dates are already taken. Pick another time, or book the free dates and skip those.`,
          conflicts,
        );
      }
      if (free.length === 0) {
        throw new SeriesConflictException(
          'Every date in this series is already taken.',
          conflicts,
        );
      }

      const series = await tx.appointmentSeries.create({
        data: {
          businessId,
          serviceId: service.id,
          staffUserId: staffId,
          customerId,
          frequency: dto.frequency,
          interval: dto.interval ?? 1,
          anchorStartsAt: anchor,
          durationMin,
          timezone: timeZone,
          occurrenceCount: dto.count ?? null,
          untilDate: until,
          notes: dto.notes ?? null,
          createdById: actorUserId,
        },
      });

      const indexOf = new Map(starts.map((s, i) => [s.getTime(), i + 1]));
      for (const startsAt of free) {
        // Each occurrence is re-checked right before its insert so that two occurrences of this
        // same series can never overlap each other (e.g. a daily series of a 25-hour service).
        const endsAt = new Date(startsAt.getTime() + durationMin * 60_000);
        await assertSlotAvailable(tx, {
          businessId,
          staffId,
          serviceId: service.id,
          startsAt,
          endsAt,
        });
        await tx.appointment.create({
          data: {
            businessId,
            serviceId: service.id,
            staffUserId: staffId,
            customerId,
            startsAt,
            endsAt,
            status: AppointmentStatus.confirmed,
            source: AppointmentSource.walk_in,
            bookingNo: await nextBookingNo(tx, businessId),
            seriesId: series.id,
            seriesIndex: indexOf.get(startsAt.getTime()) ?? null,
          },
        });
      }

      return {
        series: await this.serialize(tx, series.id),
        booked: free.length,
        skipped: conflicts,
      };
    }, TX_OPTIONS);
  }

  private async resolveCustomer(
    tx: Tx,
    businessId: string,
    dto: CreateAppointmentSeriesDto,
  ): Promise<string> {
    if (dto.customerId) {
      const customer = await tx.customer.findFirst({
        where: { id: dto.customerId, businessId },
        select: { id: true },
      });
      if (!customer) {
        throw new AppException(
          'BOOKING_CUSTOMER_NOT_FOUND',
          'Customer not found',
          HttpStatus.NOT_FOUND,
        );
      }
      return customer.id;
    }
    const customer = await tx.customer.upsert({
      where: {
        businessId_phone: { businessId, phone: dto.customerPhone! },
      },
      create: {
        businessId,
        phone: dto.customerPhone!,
        name: dto.customerName!,
      },
      update: {},
    });
    return customer.id;
  }

  private async serialize(tx: Tx | TenantPrismaService['client'], id: string) {
    const series = await tx.appointmentSeries.findFirst({
      where: { id },
      include: {
        appointments: {
          orderBy: { startsAt: 'asc' },
          select: {
            id: true,
            startsAt: true,
            endsAt: true,
            status: true,
            seriesIndex: true,
            seriesDetached: true,
            staffUserId: true,
            bookingNo: true,
          },
        },
      },
    });
    if (!series) {
      throw new AppException(
        SERIES_ERROR_CODES.NOT_FOUND,
        'Appointment series not found',
        HttpStatus.NOT_FOUND,
      );
    }
    return series;
  }

  async findOne(businessId: string, id: string) {
    const series = await this.serialize(this.tenantPrisma.client, id);
    if (series.businessId !== businessId) {
      throw new AppException(
        SERIES_ERROR_CODES.NOT_FOUND,
        'Appointment series not found',
        HttpStatus.NOT_FOUND,
      );
    }
    return series;
  }

  async list(businessId: string, customerId?: string) {
    return this.tenantPrisma.client.appointmentSeries.findMany({
      where: {
        businessId,
        status: AppointmentSeriesStatus.active,
        ...(customerId ? { customerId } : {}),
      },
      orderBy: { anchorStartsAt: 'desc' },
      take: 200,
      include: {
        _count: {
          select: {
            appointments: { where: { status: { in: OPEN_STATUSES } } },
          },
        },
      },
    });
  }

  private async loadOccurrence(businessId: string, appointmentId: string) {
    const occurrence = await this.tenantPrisma.client.appointment.findFirst({
      where: { id: appointmentId, businessId },
      include: { series: true, service: true },
    });
    if (!occurrence) {
      throw new AppException(
        SERIES_ERROR_CODES.NOT_FOUND,
        'Appointment not found',
        HttpStatus.NOT_FOUND,
      );
    }
    if (!occurrence.series || occurrence.seriesIndex === null) {
      throw new AppException(
        SERIES_ERROR_CODES.NOT_IN_SERIES,
        'This appointment is not part of a repeating series.',
        HttpStatus.BAD_REQUEST,
      );
    }
    return occurrence as typeof occurrence & {
      series: NonNullable<typeof occurrence.series>;
      seriesIndex: number;
    };
  }

  /** The open occurrences a scope covers, the chosen one always included. */
  private async targets(
    occurrence: Awaited<ReturnType<AppointmentSeriesService['loadOccurrence']>>,
    scope: SeriesEditScope,
    now: Date,
  ) {
    if (scope === 'this') return [occurrence];
    const rows = await this.tenantPrisma.client.appointment.findMany({
      where: {
        seriesId: occurrence.seriesId,
        status: { in: OPEN_STATUSES },
        seriesDetached: false,
        ...(scope === 'following'
          ? { seriesIndex: { gte: occurrence.seriesIndex } }
          : { startsAt: { gte: now } }),
      },
      orderBy: { startsAt: 'asc' },
    });
    if (!rows.some((row) => row.id === occurrence.id)) {
      rows.unshift(occurrence);
      rows.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
    }
    return rows;
  }

  async updateOccurrence(
    businessId: string,
    appointmentId: string,
    dto: UpdateSeriesOccurrenceDto,
    now = new Date(),
  ) {
    const occurrence = await this.loadOccurrence(businessId, appointmentId);
    if (!OPEN_STATUSES.includes(occurrence.status)) {
      throw new AppException(
        BOOKING_ERROR_CODES.INVALID_STATUS_TRANSITION,
        `A ${occurrence.status.replace('_', ' ')} appointment can't be moved.`,
        HttpStatus.BAD_REQUEST,
      );
    }
    if (dto.startsAt === undefined && dto.staffUserId === undefined) {
      throw new AppException(
        SERIES_ERROR_CODES.NOTHING_TO_CHANGE,
        'Choose a new time or a new staff member.',
        HttpStatus.BAD_REQUEST,
      );
    }
    const timeZone = occurrence.series.timezone;
    const newStaff =
      dto.staffUserId !== undefined ? dto.staffUserId : undefined;
    if (newStaff) assertEligibleStaff(occurrence.service, newStaff);

    const oldWall = toWallClock(occurrence.startsAt, timeZone);
    const newWall = dto.startsAt
      ? toWallClock(new Date(dto.startsAt), timeZone)
      : oldWall;
    const dayShift = wallDayDiff(oldWall, newWall);

    const targets = await this.targets(occurrence, dto.scope, now);
    const planned = targets.map((target) => {
      let startsAt = target.startsAt;
      if (dto.startsAt) {
        if (target.id === occurrence.id) {
          startsAt = new Date(dto.startsAt);
        } else {
          const wall = addToWall(
            toWallClock(target.startsAt, timeZone),
            'day',
            dayShift,
          );
          startsAt = fromWallClock(
            { ...wall, hour: newWall.hour, minute: newWall.minute },
            timeZone,
          );
        }
      }
      const durationMs = target.endsAt.getTime() - target.startsAt.getTime();
      return {
        id: target.id,
        startsAt,
        endsAt: new Date(startsAt.getTime() + durationMs),
        staffUserId: newStaff !== undefined ? newStaff : target.staffUserId,
      };
    });
    const movingIds = planned.map((p) => p.id);
    const splitsSeries =
      dto.scope === 'following' && occurrence.seriesIndex > 1;

    return this.tenantPrisma.client.$transaction(async (tx) => {
      await lockBusinessBookings(tx, businessId);
      const conflicts: SeriesConflict[] = [];
      for (const plan of planned) {
        const reason = await this.checkSlot(tx, {
          businessId,
          staffId: plan.staffUserId,
          serviceId: occurrence.serviceId,
          startsAt: plan.startsAt,
          endsAt: plan.endsAt,
          bufferBeforeMin: occurrence.service.bufferBeforeMin,
          bufferAfterMin: occurrence.service.bufferAfterMin,
          excludeAppointmentIds: movingIds,
        });
        if (reason) {
          conflicts.push({ startsAt: plan.startsAt.toISOString(), reason });
        }
      }
      if (conflicts.length > 0) {
        throw new SeriesConflictException(
          `${conflicts.length} of the moved appointments would clash with other bookings. Nothing was changed.`,
          conflicts,
        );
      }

      let targetSeriesId = occurrence.seriesId!;
      if (splitsSeries) {
        // "This and following": end the old series before this occurrence and start a new one.
        const before = await tx.appointment.findFirst({
          where: {
            seriesId: occurrence.seriesId,
            seriesIndex: { lt: occurrence.seriesIndex },
          },
          orderBy: { seriesIndex: 'desc' },
          select: { startsAt: true },
        });
        await tx.appointmentSeries.update({
          where: { id: occurrence.seriesId! },
          data: {
            untilDate: before?.startsAt ?? occurrence.series.anchorStartsAt,
            occurrenceCount: occurrence.seriesIndex - 1,
          },
        });
        const first = planned[0];
        const created = await tx.appointmentSeries.create({
          data: {
            businessId,
            serviceId: occurrence.serviceId,
            staffUserId: first.staffUserId,
            customerId: occurrence.customerId,
            frequency: occurrence.series.frequency,
            interval: occurrence.series.interval,
            anchorStartsAt: first.startsAt,
            durationMin: occurrence.series.durationMin,
            timezone: timeZone,
            occurrenceCount:
              occurrence.series.occurrenceCount !== null
                ? Math.max(
                    1,
                    occurrence.series.occurrenceCount -
                      occurrence.seriesIndex +
                      1,
                  )
                : null,
            untilDate: occurrence.series.untilDate,
            parentSeriesId: occurrence.seriesId,
            notes: occurrence.series.notes,
            createdById: occurrence.series.createdById,
          },
        });
        targetSeriesId = created.id;
      } else if (dto.scope !== 'this') {
        await tx.appointmentSeries.update({
          where: { id: occurrence.seriesId! },
          data: {
            ...(newStaff !== undefined ? { staffUserId: newStaff } : {}),
            ...(dto.startsAt &&
            dto.scope === 'all' &&
            occurrence.seriesIndex === 1
              ? { anchorStartsAt: planned[0].startsAt }
              : {}),
          },
        });
      }

      // Every moved row was excluded from every check above and the slot locks are held until
      // COMMIT, so the order of these updates can't produce an overlap.
      for (const [position, plan] of planned.entries()) {
        await tx.appointment.update({
          where: { id: plan.id },
          data: {
            startsAt: plan.startsAt,
            endsAt: plan.endsAt,
            staffUserId: plan.staffUserId,
            ...(dto.scope === 'this' ? { seriesDetached: true } : {}),
            ...(splitsSeries
              ? { seriesId: targetSeriesId, seriesIndex: position + 1 }
              : {}),
          },
        });
      }

      return {
        scope: dto.scope,
        moved: planned.length,
        series: await this.serialize(tx, targetSeriesId),
      };
    }, TX_OPTIONS);
  }

  async cancelOccurrences(
    businessId: string,
    appointmentId: string,
    scope: SeriesEditScope,
    now = new Date(),
  ) {
    const occurrence = await this.loadOccurrence(businessId, appointmentId);
    const targets = (await this.targets(occurrence, scope, now)).filter(
      (target) => OPEN_STATUSES.includes(target.status),
    );
    let cancelled = 0;
    // The canonical status change runs the waitlist auto-offer for every freed slot.
    for (const target of targets) {
      await this.appointments.updateStatus(
        businessId,
        target.id,
        AppointmentStatus.cancelled,
      );
      cancelled += 1;
    }
    const remaining = await this.tenantPrisma.client.appointment.count({
      where: { seriesId: occurrence.seriesId, status: { in: OPEN_STATUSES } },
    });
    if (scope === 'all' || remaining === 0) {
      await this.tenantPrisma.client.appointmentSeries.update({
        where: { id: occurrence.seriesId! },
        data: {
          status:
            scope === 'all'
              ? AppointmentSeriesStatus.cancelled
              : AppointmentSeriesStatus.ended,
        },
      });
    } else if (scope === 'following') {
      await this.tenantPrisma.client.appointmentSeries.update({
        where: { id: occurrence.seriesId! },
        data: { occurrenceCount: occurrence.seriesIndex - 1 },
      });
    }
    return {
      scope,
      cancelled,
      series: await this.serialize(
        this.tenantPrisma.client,
        occurrence.seriesId!,
      ),
    };
  }
}

class PreviewRollback extends Error {}
