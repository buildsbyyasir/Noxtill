import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import nodemailer from 'nodemailer';
import { readFileSync } from 'fs';
import { AppException } from '../filters/app.exception';
import { emailDomain, sameSendingDomain } from './email-domain.util';

export const MARKETING_EMAIL_ERROR_CODES = {
  NOT_CONFIGURED: 'MARKETING_EMAIL_NOT_CONFIGURED',
  NOT_SEPARATED: 'MARKETING_EMAIL_NOT_SEPARATED',
  UNSUBSCRIBE_NOT_CONFIGURED: 'MARKETING_EMAIL_UNSUBSCRIBE_NOT_CONFIGURED',
} as const;

export type MarketingTransport = 'resend' | 'ses' | 'smtp';

export interface MarketingMail {
  to: string;
  /** Display name for the From header (the business's own name). The address is always the marketing sender. */
  fromName?: string;
  replyTo?: string | null;
  subject: string;
  text: string;
  html: string;
  /** RFC 8058 one-click unsubscribe endpoint (POST) — required by Gmail and Yahoo for bulk senders. */
  oneClickUnsubscribeUrl: string;
}

export interface MarketingSenderStatus {
  configured: boolean;
  transport: MarketingTransport;
  marketingDomain: string | null;
  transactionalDomains: string[];
  separated: boolean;
  problem: string | null;
}

/** Strips characters that would break or inject into an email header. */
function headerSafe(value: string): string {
  return value.replace(/[\r\n"<>]/g, ' ').trim();
}

/**
 * The one way marketing email leaves Noxtill (seam C14, gate 18, must-not #7).
 *
 * Marketing has its own sender address on its own domain, configured separately from every
 * transactional sender (EMAIL_FROM_ADDRESS, AUTH_EMAIL_FROM_ADDRESS, SMTP_USER). The mailer fails
 * closed: when the marketing sender is missing, or shares a domain with a transactional sender, it
 * refuses to send rather than borrowing the transactional domain's reputation.
 *
 * Config (all optional until marketing email is turned on):
 *   MARKETING_EMAIL_FROM_ADDRESS   e.g. `news@mail.noxtill.com` (its own subdomain)
 *   MARKETING_EMAIL_TRANSPORT      resend | ses | smtp (defaults to EMAIL_TRANSPORT, else resend)
 *   MARKETING_EMAIL_PROVIDER_KEY   Resend key (falls back to EMAIL_PROVIDER_KEY; Resend scores
 *                                  reputation per verified domain, so one account is fine)
 *   MARKETING_SES_CONFIGURATION_SET  SES configuration set for the marketing stream
 *   MARKETING_SMTP_HOST / _PORT / _USER / _PASSWORD / _PASSWORD_FILE  (no fallback to the
 *                                  transactional mailbox — that would be the same domain)
 */
@Injectable()
export class MarketingMailerService {
  private readonly logger = new Logger(MarketingMailerService.name);

  constructor(private readonly config: ConfigService) {}

  private get(key: string): string | undefined {
    const value = this.config.get<string>(key);
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  }

  transport(): MarketingTransport {
    const raw = (
      this.get('MARKETING_EMAIL_TRANSPORT') ??
      this.get('EMAIL_TRANSPORT') ??
      'resend'
    ).toLowerCase();
    return raw === 'ses' || raw === 'smtp' ? raw : 'resend';
  }

  private transactionalDomains(): string[] {
    const domains = [
      emailDomain(this.get('EMAIL_FROM_ADDRESS')),
      emailDomain(this.get('AUTH_EMAIL_FROM_ADDRESS')),
      emailDomain(this.get('SMTP_USER')),
    ].filter((d): d is string => !!d);
    return [...new Set(domains)];
  }

  /** What an admin or the campaign builder can show: is marketing email ready, and separated? */
  status(): MarketingSenderStatus {
    const transport = this.transport();
    const marketingDomain = emailDomain(
      this.get('MARKETING_EMAIL_FROM_ADDRESS'),
    );
    const transactionalDomains = this.transactionalDomains();
    const separated =
      !!marketingDomain &&
      !transactionalDomains.some((d) => sameSendingDomain(d, marketingDomain));
    let problem: string | null = null;
    if (!marketingDomain) {
      problem = 'Marketing email has no sender address on its own domain yet.';
    } else if (!separated) {
      problem =
        'Marketing email is set to send from the same domain as sign-in codes and receipts, so it is switched off.';
    } else if (transport === 'resend' && !this.resendKey()) {
      problem = 'Marketing email sending is not set up yet.';
    } else if (transport === 'smtp' && !this.smtpSettings()) {
      problem = 'Marketing email has no mail server configured.';
    }
    return {
      configured: problem === null,
      transport,
      marketingDomain,
      transactionalDomains,
      separated,
      problem,
    };
  }

  /** Throws a typed error unless marketing email can go out from its own, separate domain. */
  assertReady(): { fromAddress: string } {
    const status = this.status();
    if (!status.configured) {
      throw new AppException(
        status.marketingDomain && !status.separated
          ? MARKETING_EMAIL_ERROR_CODES.NOT_SEPARATED
          : MARKETING_EMAIL_ERROR_CODES.NOT_CONFIGURED,
        status.problem ?? 'Marketing email is not configured.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return { fromAddress: this.get('MARKETING_EMAIL_FROM_ADDRESS')! };
  }

  private resendKey(): string | undefined {
    return (
      this.get('MARKETING_EMAIL_PROVIDER_KEY') ?? this.get('EMAIL_PROVIDER_KEY')
    );
  }

  private smtpSettings(): {
    host: string;
    port: number;
    user: string;
    pass: string;
  } | null {
    const host = this.get('MARKETING_SMTP_HOST');
    const user = this.get('MARKETING_SMTP_USER');
    const port = Number(this.get('MARKETING_SMTP_PORT') ?? '587');
    let pass = this.get('MARKETING_SMTP_PASSWORD');
    const passwordFile = this.get('MARKETING_SMTP_PASSWORD_FILE');
    if (!pass && passwordFile) {
      try {
        pass = readFileSync(passwordFile, 'utf8').replace(/\r?\n$/, '');
      } catch {
        return null;
      }
    }
    if (
      !host ||
      !user ||
      !pass ||
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535
    ) {
      return null;
    }
    return { host, port, user, pass };
  }

  /**
   * Sends one marketing email. Returns the provider's message id (or null when the provider gives
   * none). Throws on failure with a message that never carries a credential.
   */
  async send(mail: MarketingMail): Promise<string | null> {
    const { fromAddress } = this.assertReady();
    const from = mail.fromName
      ? `${headerSafe(mail.fromName)} <${fromAddress}>`
      : fromAddress;
    const listUnsubscribe = `<${mail.oneClickUnsubscribeUrl}>`;
    const replyTo = mail.replyTo ? headerSafe(mail.replyTo) : undefined;

    switch (this.transport()) {
      case 'ses': {
        const ses = new SESv2Client({
          region:
            this.get('AWS_REGION') ?? this.get('S3_REGION') ?? 'us-east-1',
        });
        const result = await ses.send(
          new SendEmailCommand({
            FromEmailAddress: from,
            Destination: { ToAddresses: [mail.to] },
            ReplyToAddresses: replyTo ? [replyTo] : undefined,
            ConfigurationSetName: this.get('MARKETING_SES_CONFIGURATION_SET'),
            Content: {
              Simple: {
                Subject: { Data: mail.subject, Charset: 'UTF-8' },
                Body: {
                  Text: { Data: mail.text, Charset: 'UTF-8' },
                  Html: { Data: mail.html, Charset: 'UTF-8' },
                },
                Headers: [
                  { Name: 'List-Unsubscribe', Value: listUnsubscribe },
                  {
                    Name: 'List-Unsubscribe-Post',
                    Value: 'List-Unsubscribe=One-Click',
                  },
                ],
              },
            },
          }),
        );
        return result.MessageId ?? null;
      }
      case 'smtp': {
        const smtp = this.smtpSettings();
        if (!smtp) {
          throw new AppException(
            MARKETING_EMAIL_ERROR_CODES.NOT_CONFIGURED,
            'Marketing email has no mail server configured.',
            HttpStatus.SERVICE_UNAVAILABLE,
          );
        }
        const secure = smtp.port === 465;
        const transport = nodemailer.createTransport({
          host: smtp.host,
          port: smtp.port,
          secure,
          requireTLS: !secure,
          auth: { user: smtp.user, pass: smtp.pass },
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
          socketTimeout: 20_000,
        });
        try {
          const info = (await transport.sendMail({
            from,
            to: mail.to,
            replyTo,
            subject: mail.subject,
            text: mail.text,
            html: mail.html,
            headers: {
              'List-Unsubscribe': listUnsubscribe,
              'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
            },
          })) as { messageId?: string };
          return info.messageId ?? null;
        } finally {
          transport.close();
        }
      }
      default: {
        const key = this.resendKey();
        try {
          const response = await axios.post<{ id?: string }>(
            'https://api.resend.com/emails',
            {
              from,
              to: mail.to,
              reply_to: replyTo,
              subject: mail.subject,
              text: mail.text,
              html: mail.html,
              headers: {
                'List-Unsubscribe': listUnsubscribe,
                'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
              },
            },
            {
              headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                Authorization: `Bearer ${key ?? ''}`,
              },
            },
          );
          return typeof response.data?.id === 'string'
            ? response.data.id
            : null;
        } catch (error) {
          // axios errors carry the request config, Authorization header included — never rethrow it.
          const status = (error as { response?: { status?: number } }).response
            ?.status;
          this.logger.warn(
            `Marketing email provider refused a send (status ${status ?? 'none'})`,
          );
          throw new Error(
            `Marketing email provider refused the send (status ${status ?? 'none'})`,
          );
        }
      }
    }
  }
}
