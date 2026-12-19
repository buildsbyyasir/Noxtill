import { Injectable, Logger } from '@nestjs/common';
import {
  IntegrationProvider,
  SocialAccountStatus,
  SocialPlatform,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdLeadsService } from '../ads/ad-leads.service';
import { SocialAccountsService } from './social-accounts.service';
import { FacebookConnector } from './connectors/facebook.connector';

/**
 * Meta Lead Ads → the Leads screen. A Page's `leadgen` webhook only carries the lead's id, so the
 * lead itself is read with the connected Page's token (leads_retrieval) and handed to
 * `AdLeadsService.ingest`, which is idempotent by (provider, externalId). Only what the person
 * typed into the form is stored; nothing is guessed or enriched.
 */
@Injectable()
export class MetaLeadsService {
  private readonly logger = new Logger(MetaLeadsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: SocialAccountsService,
    private readonly facebook: FacebookConnector,
    private readonly leads: AdLeadsService,
  ) {}

  async ingest(pageId: string, leadgenId: string): Promise<void> {
    const account = await this.prisma.socialAccount.findFirst({
      where: {
        platform: SocialPlatform.facebook,
        externalAccountId: pageId,
        status: SocialAccountStatus.connected,
      },
    });
    if (!account) return; // no business has this Page connected

    const tokens = await this.accounts.getTokens(
      account.businessId,
      SocialPlatform.facebook,
    );
    if (!tokens) return;

    const lead = await this.facebook.fetchLead(tokens, pageId, leadgenId);
    const f = lead.fields;
    const name =
      f.full_name ||
      [f.first_name, f.last_name].filter(Boolean).join(' ') ||
      undefined;

    await this.leads.ingest(account.businessId, IntegrationProvider.meta_ads, {
      externalId: lead.id,
      campaignExternalId: lead.campaignId,
      name,
      email: f.email || undefined,
      phone: f.phone_number || f.phone || undefined,
      formData: {
        ...f,
        source: 'Facebook lead form',
        formId: lead.formId,
        adId: lead.adId,
        submittedAt: lead.createdTime,
      },
    });
    this.logger.log(`Meta lead ${lead.id} saved for page ${pageId}`);
  }
}
