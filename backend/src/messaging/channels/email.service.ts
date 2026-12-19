import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import nodemailer, { type Transporter } from 'nodemailer';
import { readFileSync } from 'fs';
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
 * Email channel adapter (BE-017). Utility (transactional) mail goes out on the transactional
 * sender through the server's EMAIL_TRANSPORT (resend, smtp or ses — the same setting and SMTP_*
 * variables sign-in email uses), so a host that sends sign-in mail by SMTP also sends the
 * Nightly Close and other utility mail. Marketing-category mail never does: it is handed to the separate
 * marketing stream (seam C14) with the business's postal address, an unsubscribe link and
 * one-click unsubscribe headers, and fails rather than fall back to the transactional domain.
 */
@Injectable()
export class EmailService implements ChannelSender {
  private readonly logger = new Logger(EmailService.name);
  private smtpTransport?: Transporter;
  private ses?: SESv2Client;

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
    const replyTo =
      inboundDomain && params.businessId
        ? inboxReplyToAddress(params.businessId, inboundDomain)
        : undefined;
    const subject = humanize(params.templateKey);
    const transport = (this.config.get<string>('EMAIL_TRANSPORT') ?? 'resend')
      .trim()
      .toLowerCase();

    if (transport === 'smtp') {
      if (!fromAddress) throw new Error('Email sender is not configured');
      const info = (await this.smtp().sendMail({
        from: fromAddress,
        to: params.to,
        subject,
        text: params.text,
        ...(replyTo ? { replyTo } : {}),
      })) as { messageId?: string };
      return { providerRef: info.messageId ?? '' };
    }
    if (transport === 'ses') {
      if (!fromAddress) throw new Error('Email sender is not configured');
      this.ses ??= new SESv2Client({
        region:
          this.config.get<string>('AWS_REGION') ??
          this.config.get<string>('S3_REGION') ??
          'us-east-1',
      });
      const result = await this.ses.send(
        new SendEmailCommand({
          FromEmailAddress: fromAddress,
          Destination: { ToAddresses: [params.to] },
          ...(replyTo ? { ReplyToAddresses: [replyTo] } : {}),
          Content: {
            Simple: {
              Subject: { Data: subject, Charset: 'UTF-8' },
              Body: { Text: { Data: params.text, Charset: 'UTF-8' } },
            },
          },
        }),
      );
      return { providerRef: result.MessageId ?? '' };
    }
    if (transport !== 'resend') {
      throw new Error('Email transport is not supported');
    }

    const response = await axios.post<{ id: string }>(
      'https://api.resend.com/emails',
      {
        from: fromAddress,
        to: params.to,
        subject,
        text: params.text,
        // A customer's reply lands in the business's Unified Inbox (S2.1), not the platform mailbox.
        ...(replyTo ? { reply_to: replyTo } : {}),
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

  /** Same SMTP_* settings as sign-in email (auth-mailer.service.ts). */
  private smtp(): Transporter {
    if (this.smtpTransport) return this.smtpTransport;
    const host = this.config.get<string>('SMTP_HOST');
    const user = this.config.get<string>('SMTP_USER');
    let pass =
      this.config.get<string>('SMTP_PASSWORD') ??
      this.config.get<string>('SMTP_PASS');
    const passwordFile = this.config.get<string>('SMTP_PASSWORD_FILE');
    if (!pass && passwordFile) {
      pass = readFileSync(passwordFile, 'utf8').replace(/\r?\n$/, '');
    }
    const port = Number(this.config.get<string>('SMTP_PORT') ?? '587');
    if (!host || !user || !pass || !Number.isInteger(port) || port < 1) {
      throw new Error('SMTP email configuration is incomplete');
    }
    const secure = port === 465;
    this.smtpTransport = nodemailer.createTransport({
      host,
      port,
      secure,
      requireTLS: !secure,
      auth: { user, pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    return this.smtpTransport;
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
