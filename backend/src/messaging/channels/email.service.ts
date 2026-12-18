import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { inboxReplyToAddress } from '../../unified-inbox/inbox.constants';
import {
  ChannelSendParams,
  ChannelSendResult,
  ChannelSender,
} from './channel-sender.interface';
import { MarketingMailerService } from '../../common/mail/marketing-mailer.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  renderMarketingBodies,
  senderIdentity,
  unsubscribeLinks,
} from '../../integrations/email/marketing-email.util';

function humanize(templateKey: string): string {
  return templateKey
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * Email channel adapter (BE-017). Utility (transactional) mail goes out through Resend on the
 * transactional sender. Marketing-category mail never does: it is handed to the separate
 * marketing stream (seam C14) with the business's postal address, an unsubscribe link and
 * one-click unsubscribe headers, and fails rather than fall back to the transactional domain.
 */
@Injectable()
export class EmailService implements ChannelSender {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly marketing: MarketingMailerService,
    private readonly prisma: PrismaService,
  ) {}

  async send(params: ChannelSendParams): Promise<ChannelSendResult> {
    if (params.category === 'marketing') return this.sendMarketing(params);

    const apiKey = this.config.get<string>('EMAIL_PROVIDER_KEY');
    const fromAddress = this.config.get<string>('EMAIL_FROM_ADDRESS');
    const inboundDomain = this.config.get<string>('EMAIL_INBOUND_DOMAIN');

    const response = await axios.post<{ id: string }>(
      'https://api.resend.com/emails',
      {
        from: fromAddress,
        to: params.to,
        subject: humanize(params.templateKey),
        text: params.text,
        // A customer's reply lands in the business's Unified Inbox (S2.1), not the platform mailbox.
        ...(inboundDomain && params.businessId
          ? { reply_to: inboxReplyToAddress(params.businessId, inboundDomain) }
          : {}),
      },
      {
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
      },
    );

    this.logger.debug(`Email sent, provider_ref=${response.data.id}`);
    return { providerRef: response.data.id };
  }

  private async sendMarketing(
    params: ChannelSendParams,
  ): Promise<ChannelSendResult> {
    this.marketing.assertReady();
    const identity = await senderIdentity(this.prisma, params.businessId);
    const links = unsubscribeLinks(this.config, {
      email: params.to,
      businessId: params.businessId,
    });
    const { text, html } = renderMarketingBodies(
      params.text,
      identity,
      links.pageUrl,
    );
    const providerRef = await this.marketing.send({
      to: params.to,
      fromName: identity.name,
      replyTo: identity.replyTo,
      subject: `${identity.name}: ${humanize(params.templateKey)}`,
      text,
      html,
      oneClickUnsubscribeUrl: links.oneClickUrl,
    });
    return { providerRef: providerRef ?? '' };
  }
}
