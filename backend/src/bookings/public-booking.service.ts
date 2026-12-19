import {
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { randomBytes } from 'crypto';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { AppException } from '../common/filters/app.exception';
import { SendGateService } from '../messaging/send-gate.service';
import { WaitlistService } from './waitlist.service';
import { CreatePublicBookingDto } from './dto/create-public-booking.dto';
import { QuerySlotsDto } from './dto/query-slots.dto';
import { RecordBookingLinkVisitDto } from './dto/record-booking-link-visit.dto';
import { computeAvailableSlots, WorkingHours } from './working-hours.util';
import {
  BOOKING_ERROR_CODES,
  DEFAULT_BOOKING_LINK_SETTINGS,
} from './bookings.constants';
import { assertSlotAvailable } from './booking-lock.util';
import { nextBookingNo } from './booking-number.util';
import { assertBufferAvailable } from './booking-buffer.util';
import { resolvePolicies } from '../common/policies/policies.service';
import {
  assertBookingWindow,
  assertChangeWindow,
  assertDayNotFull,
  countBookingsOnDay,
  windowViolation,
} from './booking-policy.util';
import { assertPhoneBookingSlot } from './phone-booking-policy.util';
import {
  CUSTOMER_APPOINTMENT_RESCHEDULED_EVENT_JOB,
  SPECIALIST_AGENT_CUSTOMER_EVENTS_QUEUE,
} from '../common/agents/specialist-agent-events.constants';
import {
  AppointmentSource,
  AppointmentStatus,
  ProductKind,
} from '@prisma/client';

const RESCHEDULE_TOKEN_BYTES = 16;

/**
 * Public booking flow (BE-051/052/053/055) — no auth, resolved by business
 * slug. Concurrent bookings for the same slot are serialized with a MySQL
 * row lock (see `booking-lock.util.ts`) keyed on (staff-or-service, startsAt):
 * whichever request grabs the lock first re-checks for a conflicting
 * appointment inside the transaction and wins; the loser sees a real
 * conflict on its own re-check and gets a 409, never a duplicate booking.
 */
@Injectable()
export class PublicBookingService {
  private readonly logger = new Logger(PublicBookingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sendGate: SendGateService,
    private readonly waitlist: WaitlistService,
    @Optional()
    @InjectQueue(SPECIALIST_AGENT_CUSTOMER_EVENTS_QUEUE)
    private readonly customerAgentEvents?: Queue,
  ) {}

  private async resolveBusiness(slug: string) {
    const business = await this.prisma.business.findUnique({ where: { slug } });
    if (!business) {
      throw new NotFoundException('Business not found');
    }
    return business;
  }

  /** Public booking page header (name/branding) — same shape/pattern as PublicReviewService.getByToken.
   * Also folds in Booking Link & QR's page customisation (UPD-BE-090) so the public page can render
   * a welcome message / brand colour without a second round-trip. */
  async getBusinessInfo(slug: string) {
    const business = await this.resolveBusiness(slug);
    const settings = await this.prisma.bookingLinkSettings.findUnique({
      where: { businessId: business.id },
    });
    return {
      businessName: business.name,
      currency: business.currency,
      branding: business.branding,
      welcomeText:
        settings?.welcomeText ?? DEFAULT_BOOKING_LINK_SETTINGS.welcomeText,
      brandColor:
        settings?.brandColor ?? DEFAULT_BOOKING_LINK_SETTINGS.brandColor,
    };
  }

  /** Filtered by Booking Link & QR's `visibleServiceIds` (UPD-BE-090) when the business has set one — empty/unset means every active service shows, matching pre-ticket behaviour. */
  async listServices(slug: string) {
    const business = await this.resolveBusiness(slug);
    const settings = await this.prisma.bookingLinkSettings.findUnique({
      where: { businessId: business.id },
    });
    const visibleIds = (settings?.visibleServiceIds as string[] | null) ?? [];

    return this.prisma.product.findMany({
      where: {
        businessId: business.id,
        kind: ProductKind.service,
        active: true,
        ...(visibleIds.length > 0 ? { id: { in: visibleIds } } : {}),
      },
      orderBy: { name: 'asc' },
    });
  }

  /** Booking Link & QR analytics (UPD-BE-090) — a real page-load counter, called once by the
   * public booking page itself. Best-effort: never blocks the page on a tracking failure. */
  async recordVisit(
    slug: string,
    dto: RecordBookingLinkVisitDto,
  ): Promise<void> {
    try {
      const business = await this.resolveBusiness(slug);
      await this.prisma.bookingLinkVisit.create({
        data: {
          businessId: business.id,
          source:
            dto.source === 'qr' ? AppointmentSource.qr : AppointmentSource.link,
        },
      });
    } catch {
      // Best-effort, matches ActivityService.record / WaitlistService.tryAutoOffer convention.
    }
  }

  async getSlots(slug: string, query: QuerySlotsDto) {
    const business = await this.resolveBusiness(slug);
    const service = await this.prisma.product.findFirst({
      where: {
        id: query.service,
        businessId: business.id,
        kind: ProductKind.service,
      },
    });
    if (!service) {
      throw new AppException(
        BOOKING_ERROR_CODES.SERVICE_NOT_FOUND,
        'Service not found',
        HttpStatus.NOT_FOUND,
      );
    }

    const dayStart = new Date(`${query.date}T00:00:00.000Z`);
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
    const existing = await this.prisma.appointment.findMany({
      where: {
        businessId: business.id,
        ...(query.staff ? { staffUserId: query.staff } : {}),
        status: { notIn: [AppointmentStatus.cancelled] },
        startsAt: { gte: dayStart, lt: dayEnd },
      },
      select: { startsAt: true, endsAt: true },
    });

    const slots = computeAvailableSlots({
      workingHours: business.workingHours as WorkingHours,
      timezone: business.timezone,
      date: query.date,
      durationMin: service.durationMin ?? 30,
      busyIntervals: existing.map((a) => ({
        start: a.startsAt,
        end: a.endsAt,
      })),
    });

    // Owner policies (notice, how far ahead, daily cap): never offer a slot the booking would refuse.
    const policies = resolvePolicies(business);
    const now = new Date();
    const max = policies.num('bookings.maxDailyBookings');
    const dayFull =
      max !== null &&
      slots.length > 0 &&
      (await countBookingsOnDay(
        this.prisma,
        business.id,
        slots[0],
        business.timezone,
      )) >= max;

    return {
      slots: dayFull
        ? []
        : slots
            .filter((s) => windowViolation(policies, s, now) === null)
            .map((s) => s.toISOString()),
    };
  }

  async createBooking(slug: string, dto: CreatePublicBookingDto) {
    const business = await this.resolveBusiness(slug);
    const startsAt = new Date(dto.startsAt);

    const service = await this.prisma.product.findFirst({
      where: {
        id: dto.serviceId,
        businessId: business.id,
        kind: ProductKind.service,
      },
    });
    if (!service) {
      throw new AppException(
        BOOKING_ERROR_CODES.SERVICE_NOT_FOUND,
        'Service not found',
        HttpStatus.NOT_FOUND,
      );
    }
    const endsAt = new Date(
      startsAt.getTime() + (service.durationMin ?? 30) * 60 * 1000,
    );
    const policies = resolvePolicies(business);
    assertBookingWindow(policies, startsAt, new Date());

    const appointment = await this.prisma.$transaction(async (tx) => {
      await assertSlotAvailable(tx, {
        businessId: business.id,
        staffId: dto.staffId,
        serviceId: dto.serviceId,
        startsAt,
        endsAt,
      });
      await assertDayNotFull(
        tx,
        policies,
        business.id,
        startsAt,
        business.timezone,
      );

      const customer = await tx.customer.upsert({
        where: {
          businessId_phone: {
            businessId: business.id,
            phone: dto.customerPhone,
          },
        },
        create: {
          businessId: business.id,
          phone: dto.customerPhone,
          name: dto.customerName,
        },
        update: {},
      });

      return tx.appointment.create({
        data: {
          businessId: business.id,
          serviceId: dto.serviceId,
          staffUserId: dto.staffId,
          customerId: customer.id,
          startsAt,
          endsAt,
          source: 'link',
          rescheduleToken: randomBytes(RESCHEDULE_TOKEN_BYTES).toString('hex'),
          bookingNo: await nextBookingNo(tx, business.id),
        },
      });
    });

    await this.sendGate
      .send({
        businessId: business.id,
        customerId: appointment.customerId,
        templateKey: 'booking_confirm',
        variables: {
          serviceName: service.name,
          dateTime: appointment.startsAt.toISOString(),
        },
      })
      .catch(() => undefined);

    return appointment;
  }

  /** Portal booking keeps the customer link from the authenticated portal session. */
  async createBookingForCustomer(
    businessId: string,
    customerId: string,
    serviceId: string,
    startsAtValue: string,
  ) {
    const [business, customer, service, settings] = await Promise.all([
      this.prisma.business.findUnique({
        where: { id: businessId },
        select: { id: true, timezone: true, policies: true },
      }),
      this.prisma.customer.findFirst({
        where: { id: customerId, businessId },
        select: { id: true },
      }),
      this.prisma.product.findFirst({
        where: {
          id: serviceId,
          businessId,
          kind: ProductKind.service,
          active: true,
        },
        select: { id: true, durationMin: true, name: true },
      }),
      this.prisma.bookingLinkSettings.findUnique({
        where: { businessId },
        select: { visibleServiceIds: true },
      }),
    ]);
    if (!business || !customer || !service) {
      throw new AppException(
        BOOKING_ERROR_CODES.SERVICE_NOT_FOUND,
        'Business, customer, or bookable service not found',
        HttpStatus.NOT_FOUND,
      );
    }
    const visibleIds = (settings?.visibleServiceIds as string[] | null) ?? [];
    if (visibleIds.length > 0 && !visibleIds.includes(service.id)) {
      throw new AppException(
        BOOKING_ERROR_CODES.SERVICE_NOT_FOUND,
        'Bookable service not found',
        HttpStatus.NOT_FOUND,
      );
    }
    const startsAt = new Date(startsAtValue);
    const endsAt = new Date(
      startsAt.getTime() + (service.durationMin ?? 30) * 60 * 1000,
    );
    const policies = resolvePolicies(business);
    assertBookingWindow(policies, startsAt, new Date());
    const appointment = await this.prisma.$transaction(async (tx) => {
      await assertSlotAvailable(tx, {
        businessId,
        serviceId: service.id,
        startsAt,
        endsAt,
      });
      await assertDayNotFull(
        tx,
        policies,
        businessId,
        startsAt,
        business.timezone,
      );
      return tx.appointment.create({
        data: {
          businessId,
          serviceId: service.id,
          customerId: customer.id,
          startsAt,
          endsAt,
          source: AppointmentSource.link,
          rescheduleToken: randomBytes(RESCHEDULE_TOKEN_BYTES).toString('hex'),
          bookingNo: await nextBookingNo(tx, businessId),
        },
      });
    });
    await this.sendGate
      .send({
        businessId,
        customerId: customer.id,
        templateKey: 'booking_confirm',
        variables: {
          serviceName: service.name,
          dateTime: appointment.startsAt.toISOString(),
        },
      })
      .catch(() => undefined);
    return appointment;
  }

  async reschedule(
    token: string,
    startsAt: string,
    options?: { phone?: boolean },
  ) {
    const appointment = await this.loadByToken(token);
    const durationMs =
      appointment.endsAt.getTime() - appointment.startsAt.getTime();
    const newStart = new Date(startsAt);
    const newEnd = new Date(newStart.getTime() + durationMs);
    const business = await this.prisma.business.findUniqueOrThrow({
      where: { id: appointment.businessId },
    });
    const policies = resolvePolicies(business);
    const now = new Date();
    assertChangeWindow(policies, 'reschedule', appointment.startsAt, now);
    assertBookingWindow(policies, newStart, now);
    if (options?.phone)
      assertPhoneBookingSlot(business, newStart, durationMs / 60_000);

    const updated = await this.prisma.$transaction(async (tx) => {
      await assertSlotAvailable(tx, {
        businessId: appointment.businessId,
        staffId: appointment.staffUserId,
        serviceId: appointment.serviceId,
        startsAt: newStart,
        endsAt: newEnd,
        excludeAppointmentId: appointment.id,
      });
      await assertDayNotFull(
        tx,
        policies,
        appointment.businessId,
        newStart,
        business.timezone,
        appointment.id,
      );

      if (options?.phone) {
        // Keep cancellation/completion from racing a verified phone change.
        // This must be a current locking read, not a Prisma snapshot read after waiting.
        const rows = await tx.$queryRaw<
          {
            id: string;
            status: AppointmentStatus;
            serviceId: string;
            staffUserId: string | null;
            updatedAt: Date;
          }[]
        >`SELECT id, status, service_id AS serviceId, staff_user_id AS staffUserId, updated_at AS updatedAt FROM appointments WHERE id = ${appointment.id} AND business_id = ${business.id} FOR UPDATE`;
        const current = rows[0];
        if (
          !current ||
          current.status === 'cancelled' ||
          current.status === 'completed'
        ) {
          throw new AppException(
            BOOKING_ERROR_CODES.INVALID_STATUS_TRANSITION,
            'This booking can no longer be rescheduled',
          );
        }
        if (current.updatedAt.getTime() !== appointment.updatedAt.getTime()) {
          throw new AppException(
            'BOOKING_CHANGED',
            'This booking changed during the request. Re-check the details with the caller before trying again',
            HttpStatus.CONFLICT,
          );
        }
        const service = await tx.product.findFirst({
          where: {
            id: current.serviceId,
            businessId: business.id,
            active: true,
          },
        });
        if (!service)
          throw new AppException(
            BOOKING_ERROR_CODES.SERVICE_NOT_FOUND,
            'The service is no longer available',
          );
        if (current.staffUserId) {
          const staff = await tx.businessUser.findFirst({
            where: {
              id: current.staffUserId,
              businessId: business.id,
              active: true,
            },
          });
          const eligible = Array.isArray(service.eligibleStaffIds)
            ? service.eligibleStaffIds
            : [];
          if (
            !staff ||
            (eligible.length > 0 && !eligible.includes(current.staffUserId))
          ) {
            throw new AppException(
              BOOKING_ERROR_CODES.STAFF_NOT_ELIGIBLE,
              'Staff availability needs review before this booking can move',
            );
          }
        }
        await assertBufferAvailable(tx, {
          businessId: business.id,
          staffId: current.staffUserId,
          startsAt: newStart,
          endsAt: newEnd,
          bufferBeforeMin: service.bufferBeforeMin,
          bufferAfterMin: service.bufferAfterMin,
          excludeAppointmentId: current.id,
          checkUnassigned: true,
        });
      }

      return tx.appointment.update({
        where: { id: appointment.id },
        data: {
          startsAt: newStart,
          endsAt: newEnd,
          ...(options?.phone &&
          policies.bool('voice.bookingsRequireStaffApproval')
            ? { status: AppointmentStatus.requested }
            : {}),
        },
      });
    });

    if (
      appointment.customerId &&
      appointment.startsAt.getTime() !== updated.startsAt.getTime() &&
      this.customerAgentEvents &&
      policies.bool('agents.customerEnabled') &&
      policies.bool('agents.customerAppointmentRescheduledEventReviewEnabled')
    ) {
      try {
        await this.customerAgentEvents.add(
          CUSTOMER_APPOINTMENT_RESCHEDULED_EVENT_JOB,
          {
            businessId: appointment.businessId,
            appointmentId: updated.id,
            rescheduledAt: updated.updatedAt.toISOString(),
          },
          {
            jobId: `customer-appointment-rescheduled-${appointment.businessId}-${updated.id}-${updated.updatedAt.getTime()}`,
            attempts: 5,
            backoff: { type: 'exponential', delay: 1_000 },
            removeOnComplete: 1_000,
            removeOnFail: false,
          },
        );
      } catch (error) {
        this.logger.warn(
          `Could not queue Customer review for public rescheduled appointment ${updated.id}: ${(error as Error).message}`,
        );
      }
    }
    return updated;
  }

  async cancel(token: string) {
    const appointment = await this.loadByToken(token);
    const business = await this.prisma.business.findUniqueOrThrow({
      where: { id: appointment.businessId },
    });
    assertChangeWindow(
      resolvePolicies(business),
      'cancel',
      appointment.startsAt,
      new Date(),
    );
    const updated = await this.prisma.appointment.update({
      where: { id: appointment.id },
      data: { status: AppointmentStatus.cancelled },
    });

    // Waiting List (UPD-BE-017): best-effort, never throws — see WaitlistService.tryAutoOffer.
    // No CLS context here (public, unauthenticated route) — tryAutoOffer scopes explicitly by
    // the businessId passed below, so this is safe without it.
    await this.waitlist.tryAutoOffer(updated.businessId, {
      serviceId: updated.serviceId,
      staffUserId: updated.staffUserId,
      startsAt: updated.startsAt,
      endsAt: updated.endsAt,
    });

    return updated;
  }

  private async loadByToken(token: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { rescheduleToken: token },
    });
    if (!appointment) {
      throw new NotFoundException('Appointment not found');
    }
    return appointment;
  }
}
