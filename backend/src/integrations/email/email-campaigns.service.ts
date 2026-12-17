import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TenantPrismaService } from '../../common/tenancy/tenant-prisma.service';
import { PrismaService } from '../../prisma/prisma.service';
import { SegmentsService } from '../../customers/segments.service';
import { AppException } from '../../common/filters/app.exception';
import { MarketingMailerService } from '../../common/mail/marketing-mailer.service';
import { bareAddress } from '../../common/mail/email-domain.util';
import { verifyPayload } from '../signed-token.util';
import { CreateEmailCampaignDto } from './dto/create-email-campaign.dto';
import { suppressedAddresses } from './email-suppression.util';
import {
  EMAIL_CAMPAIGN_ERROR_CODES,
  type SenderIdentity,
  type UnsubscribePayload,
  renderMarketingBodies,
  senderIdentity,
  unsubscribeLinks,
  unsubscribeSecret,
} from './marketing-email.util';

export { EMAIL_CAMPAIGN_ERROR_CODES } from './marketing-email.util';

/** Fills the builder's placeholders; anything the server can't fill truthfully is left out. */
function personalize(
  body: string,
  customerName: string | undefined,
  businessName: string,
): string {
  return body
    .replace(/{{\s*customerName\s*}}/g, customerName?.trim() || 'there')
    .replace(/{{\s*businessName\s*}}/g, businessName)
    .replace(/{{\s*couponCode\s*}}/g, '');
}
import { EmailEventType, Prisma } from '@prisma/client';

/**
 * Email & Campaign Marketing (BE-083, seam C14). Sends through `MarketingMailerService`, which only
 * ever uses the separate marketing sender domain, never the transactional one. Every email carries
 * the business's postal address, an unsubscribe link and RFC 8058 one-click unsubscribe headers,
 * and nothing goes to an address on the business's suppression list.
 */
@Injectable()
export class EmailCampaignsService {
  private readonly logger = new Logger(EmailCampaignsService.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly segments: SegmentsService,
    private readonly config: ConfigService,
    private readonly mailer: MarketingMailerService,
    private readonly prisma: PrismaService,
  ) {}

  /** Whether marketing email can send right now, for the campaign builder to show before a send. */
  senderStatus() {
    const status = this.mailer.status();
    let unsubscribeReady = true;
    try {
      unsubscribeSecret(this.config);
    } catch {
      unsubscribeReady = false;
    }
    return {
      ready: status.configured && unsubscribeReady,
      sendingDomain: status.marketingDomain,
      separatedFromTransactional: status.separated,
      problem:
        status.problem ??
        (unsubscribeReady
          ? null
          : 'Marketing email is switched off until unsubscribe links can be signed.'),
    };
  }

  async create(businessId: string, dto: CreateEmailCampaignDto) {
    // Fail before anything is written: a campaign row with 0 sent and no reason helps nobody.
    this.mailer.assertReady();
    unsubscribeSecret(this.config);
    const identity = await senderIdentity(this.prisma, businessId);

    const { members } = await this.segments.getSegment(dto.segment);
    // One email per address, however many customer records share it.
    const addresses = new Map<string, string>();
    for (const member of members) {
      const address = bareAddress(member.email);
      if (address && !addresses.has(address))
        addresses.set(address, member.name);
    }
    const suppressed = await suppressedAddresses(this.prisma, businessId, [
      ...addresses.keys(),
    ]);
    const eligible = [...addresses.keys()].filter((a) => !suppressed.has(a));
    if (eligible.length === 0) {
      throw new AppException(
        EMAIL_CAMPAIGN_ERROR_CODES.EMPTY_AUDIENCE,
        'Nobody in this audience can be emailed: they have no email address, or they unsubscribed.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const campaign = await this.tenantPrisma.client.emailCampaign.create({
      data: {
        subject: dto.subject,
        body: dto.body,
        segment: dto.segment,
      } as Prisma.EmailCampaignUncheckedCreateInput,
    });

    let sentCount = 0;
    for (const email of eligible) {
      const sent = await this.sendOne(
        businessId,
        campaign.id,
        {
          ...dto,
          body: personalize(dto.body, addresses.get(email), identity.name),
        },
        email,
        identity,
      );
      if (sent) sentCount += 1;
    }

    return this.tenantPrisma.client.emailCampaign.update({
      where: { id: campaign.id },
      data: { sentCount },
    });
  }

  list(businessId: string) {
    return this.tenantPrisma.client.emailCampaign.findMany({
      where: { businessId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async funnel(businessId: string, campaignId: string) {
    const campaign = await this.tenantPrisma.client.emailCampaign.findFirst({
      where: { id: campaignId, businessId },
    });
    if (!campaign) {
      throw new AppException(
        EMAIL_CAMPAIGN_ERROR_CODES.NOT_FOUND,
        'Email campaign not found',
        HttpStatus.NOT_FOUND,
      );
    }

    const counts = await this.tenantPrisma.client.emailEvent.groupBy({
      by: ['type'],
      where: { emailCampaignId: campaignId },
      _count: { _all: true },
    });
    const byType = new Map(counts.map((c) => [c.type, c._count._all]));

    return {
      campaignId,
      sent: byType.get(EmailEventType.sent) ?? 0,
      delivered: byType.get(EmailEventType.delivered) ?? 0,
      opened: byType.get(EmailEventType.open) ?? 0,
      clicked: byType.get(EmailEventType.click) ?? 0,
      unsubscribed: byType.get(EmailEventType.unsub) ?? 0,
    };
  }

  async listHealth(businessId: string) {
    const [subscribedCustomers, unsubscribed, bounced] = await Promise.all([
      this.tenantPrisma.client.customer.count({
        where: {
          businessId,
          email: { not: null },
          optedOut: false,
          consentMarketing: true,
        },
      }),
      this.tenantPrisma.client.emailEvent.count({
        where: { type: EmailEventType.unsub, emailCampaign: { businessId } },
      }),
      // Bounces are recorded by the email webhook (see WebhookEventsProcessor.handleEmailEvent).
      this.tenantPrisma.client.emailEvent.count({
        where: { type: EmailEventType.bounce, emailCampaign: { businessId } },
      }),
    ]);
    return { subscribed: subscribedCustomers, unsubscribed, bounced };
  }

  /**
   * Verifies a signed unsubscribe link and suppresses the address for every future marketing
   * email from that business, on every channel. Public — no auth available at this point — so it
   * uses the raw client with the business id taken only from the verified token.
   */
  async unsubscribe(token: string | undefined): Promise<{ ok: boolean }> {
    let secret: string;
    try {
      secret = unsubscribeSecret(this.config);
    } catch {
      secret = '';
    }
    const payload =
      secret && token ? verifyPayload<UnsubscribePayload>(token, secret) : null;
    const email = bareAddress(payload?.email);
    if (!payload || !email || typeof payload.businessId !== 'string') {
      throw new AppException(
        EMAIL_CAMPAIGN_ERROR_CODES.INVALID_UNSUBSCRIBE_TOKEN,
        'This unsubscribe link is invalid or has expired.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const campaign = payload.campaignId
      ? await this.prisma.emailCampaign.findFirst({
          where: { id: payload.campaignId, businessId: payload.businessId },
          select: { id: true },
        })
      : null;
    // Opting out the matching customers is what carries the unsubscribe to every other campaign
    // and channel (send gate, WhatsApp/SMS campaigns falling back to email).
    await this.prisma.customer.updateMany({
      where: { businessId: payload.businessId, email },
      data: { optedOut: true },
    });
    if (campaign) {
      const already = await this.prisma.emailEvent.findFirst({
        where: {
          emailCampaignId: campaign.id,
          recipient: email,
          type: EmailEventType.unsub,
        },
        select: { id: true },
      });
      if (!already) {
        await this.prisma.emailEvent.create({
          data: {
            emailCampaignId: campaign.id,
            recipient: email,
            type: EmailEventType.unsub,
          },
        });
      }
    }
    return { ok: true };
  }

  private async sendOne(
    businessId: string,
    campaignId: string,
    dto: CreateEmailCampaignDto,
    email: string,
    identity: SenderIdentity,
  ): Promise<boolean> {
    const links = unsubscribeLinks(this.config, {
      email,
      businessId,
      campaignId,
    });
    const { text, html } = renderMarketingBodies(
      dto.body,
      identity,
      links.pageUrl,
    );

    try {
      const providerRef = await this.mailer.send({
        to: email,
        fromName: identity.name,
        replyTo: identity.replyTo,
        subject: dto.subject,
        text,
        html,
        oneClickUnsubscribeUrl: links.oneClickUrl,
      });
      await this.tenantPrisma.client.emailEvent.create({
        data: {
          emailCampaignId: campaignId,
          recipient: email,
          type: EmailEventType.sent,
          providerRef,
        },
      });
      return true;
    } catch (error) {
      this.logger.warn(
        `Email send failed for campaign ${campaignId}: ${(error as Error).message}`,
      );
      return false;
    }
  }
}
