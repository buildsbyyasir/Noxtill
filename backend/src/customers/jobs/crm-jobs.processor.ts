import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { LocaleService } from '../../common/localization/locale.service';
import { SendGateService } from '../../messaging/send-gate.service';
import { WorkflowTriggerService } from '../../marketing/automations/workflow-trigger.service';
import { OutboundWebhookDispatchService } from '../../integrations/automation/outbound-webhook-dispatch.service';
import {
  BIRTHDAY_LOCAL_HOUR,
  CRM_JOBS_QUEUE,
  LAPSED_DAYS,
  TAG_RULES_LOCAL_HOUR,
  VIP_LIFETIME_SPEND_THRESHOLD,
} from './crm-jobs.constants';
import { ActivityEventType, Prisma } from '@prisma/client';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { resolvePolicies } from '../../common/policies/policies.service';
import {
  CUSTOMER_LAPSED_EVENT_JOB,
  SPECIALIST_AGENT_CUSTOMER_EVENTS_QUEUE,
} from '../../common/agents/specialist-agent-events.constants';

interface CrmTickJobData {
  /** ISO timestamp override, used only by tests to make "current local hour" deterministic. */
  now?: string;
}

/**
 * Handles both CRM hourly ticks (BE-041): tag_rules (VIP/Lapsed) and
 * birthday_greetings, each only acting on a business once it's actually
 * that business's configured local hour.
 */
@Processor(CRM_JOBS_QUEUE)
export class CrmJobsProcessor extends WorkerHost {
  private readonly logger = new Logger(CrmJobsProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly locale: LocaleService,
    private readonly sendGate: SendGateService,
    private readonly workflowTrigger: WorkflowTriggerService,
    private readonly outboundWebhookDispatch: OutboundWebhookDispatchService,
    @InjectQueue(SPECIALIST_AGENT_CUSTOMER_EVENTS_QUEUE)
    private readonly specialistAgentEvents: Queue,
  ) {
    super();
  }

  async process(job: Job<CrmTickJobData>): Promise<void> {
    const now = job.data?.now ? new Date(job.data.now) : new Date();
    if (job.name === 'tag-rules-tick') {
      return this.runTagRules(now);
    }
    if (job.name === 'birthday-tick') {
      return this.runBirthdayGreetings(now);
    }
    if (job.name === 'membership-expiry-tick') {
      await this.runMembershipExpiry(now);
    }
  }

  /** Membership depth fix (UPD-INT-007) — a cash membership has no gateway to auto-charge it, so
   * "charges on schedule" for cash means honestly lapsing it once its real due date passes with
   * no renewal recorded (`MembershipsService.renewCash()`), rather than staying "active" forever. */
  async runMembershipExpiry(now: Date = new Date()): Promise<number> {
    const result = await this.prisma.membership.updateMany({
      where: {
        method: 'cash',
        status: 'active',
        currentPeriodEnd: { lt: now },
      },
      data: { status: 'expired' },
    });
    if (result.count > 0) {
      this.logger.debug(`Expired ${result.count} lapsed cash membership(s)`);
    }
    return result.count;
  }

  async runTagRules(now: Date = new Date()): Promise<void> {
    const businesses = await this.prisma.business.findMany({
      select: { id: true, timezone: true, policies: true },
    });
    const lapsedCutoff = new Date(
      now.getTime() - LAPSED_DAYS * 24 * 60 * 60 * 1000,
    );

    for (const business of businesses) {
      if (
        this.locale.currentLocalTime(business.timezone, now).slice(0, 2) !==
        TAG_RULES_LOCAL_HOUR
      )
        continue;

      const customers = await this.prisma.customer.findMany({
        where: {
          businessId: business.id,
          NOT: { phone: { startsWith: 'erased-' } },
        },
      });
      for (const customer of customers) {
        const shouldBeVip =
          Number(customer.lifetimeSpend) >= VIP_LIFETIME_SPEND_THRESHOLD;
        const shouldBeLapsed =
          !customer.lastVisitAt || customer.lastVisitAt < lapsedCutoff;

        // MySQL migration: `tags` is a JSON column now (`Prisma.JsonValue`), not a native array —
        // read it as `string[]` explicitly.
        const currentTags = (customer.tags as string[] | null) ?? [];
        const newlyLapsed = shouldBeLapsed && !currentTags.includes('Lapsed');

        let tags = currentTags;
        tags = shouldBeVip
          ? Array.from(new Set([...tags, 'VIP']))
          : tags.filter((t) => t !== 'VIP');
        tags = shouldBeLapsed
          ? Array.from(new Set([...tags, 'Lapsed']))
          : tags.filter((t) => t !== 'Lapsed');

        if (
          tags.length !== currentTags.length ||
          tags.some((t, i) => t !== currentTags[i])
        ) {
          try {
            await this.prisma.customer.update({
              where: { id: customer.id },
              data: { tags },
            });
          } catch (error: unknown) {
            // Customer record may have been deleted concurrently
            if (
              error instanceof Prisma.PrismaClientKnownRequestError &&
              error.code === 'P2025'
            ) {
              continue;
            }
            throw error;
          }
        }

        // Automations engine (UPD-BE-028) lapsed_customer trigger — only on the transition into
        // Lapsed, not every hourly tick a customer remains lapsed.
        if (newlyLapsed) {
          try {
            const event = await this.prisma.activityEvent.create({
              data: {
                businessId: business.id,
                type: ActivityEventType.customer_lapsed,
                description: `${customer.name} hasn't visited in ${LAPSED_DAYS}+ days`,
                entityType: 'Customer',
                entityId: customer.id,
              },
            });
            void this.workflowTrigger
              .dispatch(business.id, event.type, {
                eventId: event.id,
                description: event.description,
                entityType: event.entityType,
                entityId: event.entityId,
              })
              .catch((error: Error) =>
                this.logger.warn(
                  `Workflow dispatch failed for customer_lapsed event ${event.id}: ${error.message}`,
                ),
              );
            void this.outboundWebhookDispatch
              .dispatch(business.id, event.type, {
                description: event.description,
                entityType: event.entityType,
                entityId: event.entityId,
              })
              .catch((error: Error) =>
                this.logger.warn(
                  `Outbound webhook dispatch failed for customer_lapsed event ${event.id}: ${error.message}`,
                ),
              );
            if (
              resolvePolicies(business).bool(
                'agents.customerLapsedEventReviewEnabled',
              )
            ) {
              const utcDay = event.createdAt.toISOString().slice(0, 10);
              await this.specialistAgentEvents
                .add(
                  CUSTOMER_LAPSED_EVENT_JOB,
                  { businessId: business.id, activityEventId: event.id },
                  {
                    jobId: `customer-lapsed-${business.id}-${utcDay}`,
                    attempts: 3,
                    backoff: { type: 'exponential', delay: 1_000 },
                    removeOnComplete: 200,
                    removeOnFail: 500,
                  },
                )
                .catch((error: Error) =>
                  this.logger.warn(
                    `Could not queue Customer specialist review for lapsed event ${event.id}: ${error.message}`,
                  ),
                );
            }
          } catch (error: unknown) {
            if (
              error instanceof Prisma.PrismaClientKnownRequestError &&
              (error.code === 'P2025' || error.code === 'P2003')
            ) {
              continue;
            }
            throw error;
          }
        }
      }
    }

    this.logger.debug(
      `Tag rules evaluated for ${businesses.length} business(es)`,
    );
  }

  async runBirthdayGreetings(now: Date = new Date()): Promise<void> {
    const businesses = await this.prisma.business.findMany({
      select: { id: true, name: true, timezone: true },
    });

    for (const business of businesses) {
      if (
        this.locale.currentLocalTime(business.timezone, now).slice(0, 2) !==
        BIRTHDAY_LOCAL_HOUR
      )
        continue;

      const todayMonth = now.getUTCMonth() + 1;
      const todayDay = now.getUTCDate();

      const customers = await this.prisma.customer.findMany({
        where: {
          businessId: business.id,
          birthday: { not: null },
          optedOut: false,
          consentMarketing: true,
        },
      });

      for (const customer of customers) {
        if (!customer.birthday) continue;
        const bMonth = customer.birthday.getUTCMonth() + 1;
        const bDay = customer.birthday.getUTCDate();
        if (bMonth !== todayMonth || bDay !== todayDay) continue;

        await this.sendGate
          .send({
            businessId: business.id,
            customerId: customer.id,
            templateKey: 'birthday',
            variables: {
              customerName: customer.name,
              businessName: business.name,
            },
          })
          .catch(() => undefined);

        // Automations engine (UPD-BE-028) birthday trigger — recorded regardless of whether the
        // built-in greeting send above succeeded, since it's a real fact about the customer.
        try {
          const event = await this.prisma.activityEvent.create({
            data: {
              businessId: business.id,
              type: ActivityEventType.birthday,
              description: `${customer.name}'s birthday`,
              entityType: 'Customer',
              entityId: customer.id,
            },
          });
          void this.workflowTrigger
            .dispatch(business.id, event.type, {
              eventId: event.id,
              description: event.description,
              entityType: event.entityType,
              entityId: event.entityId,
            })
            .catch((error: Error) =>
              this.logger.warn(
                `Workflow dispatch failed for birthday event ${event.id}: ${error.message}`,
              ),
            );
          void this.outboundWebhookDispatch
            .dispatch(business.id, event.type, {
              description: event.description,
              entityType: event.entityType,
              entityId: event.entityId,
            })
            .catch((error: Error) =>
              this.logger.warn(
                `Outbound webhook dispatch failed for birthday event ${event.id}: ${error.message}`,
              ),
            );
        } catch (error: unknown) {
          if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            (error.code === 'P2025' || error.code === 'P2003')
          ) {
            continue;
          }
          throw error;
        }
      }
    }

    this.logger.debug(
      `Birthday greetings evaluated for ${businesses.length} business(es)`,
    );
  }
}
