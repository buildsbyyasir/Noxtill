import { HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { AppException } from '../../common/filters/app.exception';
import { MARKETING_EMAIL_ERROR_CODES } from '../../common/mail/marketing-mailer.service';
import { bareAddress } from '../../common/mail/email-domain.util';
import { signPayload } from '../signed-token.util';

/**
 * Shared pieces of every marketing email (campaigns and send-gate marketing alike): the signed
 * unsubscribe links, the sender's legal identity, and the body footer.
 */

/** Signed into every unsubscribe link. `campaignId` is absent for send-gate marketing email. */
export interface UnsubscribePayload {
  email: string;
  businessId: string;
  campaignId?: string;
}

export const EMAIL_CAMPAIGN_ERROR_CODES = {
  NOT_FOUND: 'EMAIL_CAMPAIGN_NOT_FOUND',
  INVALID_UNSUBSCRIBE_TOKEN: 'INVALID_UNSUBSCRIBE_TOKEN',
  POSTAL_ADDRESS_REQUIRED: 'MARKETING_EMAIL_POSTAL_ADDRESS_REQUIRED',
  EMPTY_AUDIENCE: 'EMAIL_CAMPAIGN_EMPTY_AUDIENCE',
} as const;

/** Shortest unsubscribe-signing secret accepted; anything shorter makes the links forgeable. */
const MIN_UNSUBSCRIBE_SECRET_LENGTH = 16;

export function unsubscribeSecret(config: ConfigService): string {
  const secret = config.get<string>('EMAIL_UNSUBSCRIBE_SECRET') ?? '';
  if (secret.length < MIN_UNSUBSCRIBE_SECRET_LENGTH) {
    throw new AppException(
      MARKETING_EMAIL_ERROR_CODES.UNSUBSCRIBE_NOT_CONFIGURED,
      'Marketing email is switched off until unsubscribe links can be signed.',
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }
  return secret;
}

/** Public unsubscribe URLs for one recipient: the page in the email body and the RFC 8058 POST. */
export function unsubscribeLinks(
  config: ConfigService,
  payload: UnsubscribePayload,
): { pageUrl: string; oneClickUrl: string } {
  const token = signPayload<UnsubscribePayload>(
    payload,
    unsubscribeSecret(config),
  );
  const frontendUrl = (
    config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000'
  ).replace(/\/+$/, '');
  const backendUrl = (
    config.get<string>('BACKEND_URL') ?? `${frontendUrl}/api/v1`
  ).replace(/\/+$/, '');
  const encoded = encodeURIComponent(token);
  return {
    pageUrl: `${frontendUrl}/unsubscribe?token=${encoded}`,
    oneClickUrl: `${backendUrl}/integrations/email/unsubscribe?token=${encoded}`,
  };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface SenderIdentity {
  name: string;
  postalAddress: string;
  replyTo: string | null;
}

/** The business's name and postal address, which every commercial email must carry (CAN-SPAM). */
export async function senderIdentity(
  prisma: PrismaService,
  businessId: string,
): Promise<SenderIdentity> {
  const business = await prisma.business.findUniqueOrThrow({
    where: { id: businessId },
    select: {
      name: true,
      address: true,
      city: true,
      country: true,
      email: true,
    },
  });
  const postalAddress = [business.address, business.city, business.country]
    .map((part) => part?.trim())
    .filter((part): part is string => !!part)
    .join(', ');
  if (!business.address?.trim()) {
    throw new AppException(
      EMAIL_CAMPAIGN_ERROR_CODES.POSTAL_ADDRESS_REQUIRED,
      'Add your business postal address in Settings before sending marketing email. The law requires it in every marketing email.',
      HttpStatus.UNPROCESSABLE_ENTITY,
    );
  }
  return {
    name: business.name,
    postalAddress,
    replyTo: bareAddress(business.email),
  };
}

/** Plain-text and HTML bodies with the footer every marketing email carries. */
export function renderMarketingBodies(
  body: string,
  identity: SenderIdentity,
  pageUrl: string,
): { text: string; html: string } {
  const footerText = `You're receiving this because you're a customer of ${identity.name}.\n${identity.name}, ${identity.postalAddress}\nUnsubscribe: ${pageUrl}`;
  const text = `${body}\n\n---\n${footerText}`;
  const html =
    `<div>${escapeHtml(body).replace(/\r?\n/g, '<br>')}</div><hr>` +
    `<p style="font-size:12px;color:#666">You're receiving this because you're a customer of ${escapeHtml(identity.name)}.<br>` +
    `${escapeHtml(identity.name)}, ${escapeHtml(identity.postalAddress)}<br>` +
    `<a href="${escapeHtml(pageUrl)}">Unsubscribe</a></p>`;
  return { text, html };
}
