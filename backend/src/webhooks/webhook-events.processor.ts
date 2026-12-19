import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import {
  htmlToText,
  parseInboxAddress,
  stripQuotedEmail,
} from '../unified-inbox/inbox.constants';
import { WhatsappWindowService } from '../whatsapp/whatsapp-window.service';
import { InboxAutomationService } from '../unified-inbox/inbox-automation.service';
import {
  EmailEventType,
  IntegrationProvider,
  IntegrationStatus,
  MessageChannel,
  MessageStatus,
  Prisma,
} from '@prisma/client';
import { WEBHOOK_EVENTS_QUEUE } from './webhooks.constants';
import {
  CUSTOMER_AGENT_MESSAGE_SEND_IDEMPOTENCY_PREFIX,
  CUSTOMER_MESSAGE_DELIVERY_CONFIRMED_EVENT_JOB,
  SPECIALIST_AGENT_CUSTOMER_EVENTS_QUEUE,
} from '../common/agents/specialist-agent-events.constants';
import { normalizePhoneE164 } from '../common/utils/phone.util';

interface MetaInboundMessage {
  context?: { id?: string };
  from: string;
  id?: string;
  timestamp?: string;
  type?: string;
  text?: { body?: string };
  image?: { caption?: string };
  video?: { caption?: string };
  document?: { caption?: string; filename?: string };
  button?: { text?: string };
  interactive?: {
    button_reply?: { title?: string };
    list_reply?: { title?: string };
  };
  phoneNumberId?: string;
  contactName?: string;
}

/** Non-text WhatsApp messages are recorded honestly as what they were — media itself is not stored. */
function metaMessageText(m: MetaInboundMessage): string {
  if (m.text?.body) return m.text.body;
  if (m.button?.text) return m.button.text;
  const choice =
    m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title;
  if (choice) return choice;
  const caption =
    m.image?.caption ?? m.video?.caption ?? m.document?.caption ?? '';
  const kind = m.type ?? 'message';
  return `(sent ${kind === 'image' ? 'a photo' : kind === 'audio' ? 'a voice note' : `a ${kind}`} — media is not shown in Noxtill)${caption ? ` ${caption}` : ''}`;
}

interface ResendEvent {
  type?: string;
  data?: {
    email_id?: string;
    from?: string;
    to?: string[];
    cc?: string[];
    received_for?: string[];
    subject?: string;
    attachments?: unknown[];
  };
}

interface ResendReceivedEmail {
  from?: string;
  subject?: string;
  text?: string | null;
  html?: string | null;
  created_at?: string;
  attachments?: unknown[];
  authentication?: { spf?: string; dkim?: string; dmarc?: string };
}

/** `"Ana Ruiz" <ana@example.com>` → name and lower-case address. */
function parseMailbox(raw: string): { name: string | null; address: string } {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(raw);
  const address = (m ? m[2] : raw).trim().toLowerCase();
  const name = m?.[1]?.trim() || null;
  return { name, address: /^[^@\s]+@[^@\s]+$/.test(address) ? address : '' };
}

function phoneHandle(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return digits ? `+${digits}` : raw;
}

/**
 * Which business an inbound message belongs to, decided by the number (or WhatsApp phone number
 * id) that received it. `tenant`: a number one business owns. `shared`: a platform number every
 * business sends from, where only a known customer can tie the message to a business. `unknown`:
 * neither, so the message is not filed anywhere rather than guessed into some tenant's inbox.
 */
export type InboundDestination =
  | { kind: 'tenant'; businessId: string }
  | { kind: 'shared' }
  | { kind: 'unknown' };

/** CTIA opt-out keywords for SMS. WhatsApp only takes the unambiguous two ("cancel" there usually
 * means an appointment). The reply is still filed so staff can see it. */
const SMS_OPT_OUT_KEYWORDS = new Set([
  'stop',
  'stopall',
  'unsubscribe',
  'cancel',
  'end',
  'quit',
]);
const WHATSAPP_OPT_OUT_KEYWORDS = new Set(['stop', 'unsubscribe']);

export function isOptOutReply(
  text: string | undefined,
  channel: 'sms' | 'whatsapp',
): boolean {
  const word = (text ?? '')
    .trim()
    .replace(/[.!]+$/, '')
    .toLowerCase();
  return (
    channel === 'sms' ? SMS_OPT_OUT_KEYWORDS : WHATSAPP_OPT_OUT_KEYWORDS
  ).has(word);
}

const META_STATUS_MAP: Record<string, MessageStatus> = {
  sent: MessageStatus.sent,
  delivered: MessageStatus.delivered,
  read: MessageStatus.read,
  failed: MessageStatus.failed,
};

const TWILIO_STATUS_MAP: Record<string, MessageStatus> = {
  sent: MessageStatus.sent,
  delivered: MessageStatus.delivered,
  read: MessageStatus.read,
  failed: MessageStatus.failed,
  undelivered: MessageStatus.failed,
};

const TELNYX_STATUS_MAP: Record<string, MessageStatus> = {
  queued: MessageStatus.sent,
  sending: MessageStatus.sent,
  sent: MessageStatus.sent,
  delivered: MessageStatus.delivered,
  read: MessageStatus.read,
  failed: MessageStatus.failed,
  delivery_failed: MessageStatus.failed,
};

const RESEND_STATUS_MAP: Record<string, MessageStatus> = {
  'email.sent': MessageStatus.sent,
  'email.delivered': MessageStatus.delivered,
  'email.opened': MessageStatus.read,
  'email.bounced': MessageStatus.failed,
  'email.complained': MessageStatus.failed,
};

/** Resend webhook event → campaign funnel event. */
const RESEND_CAMPAIGN_EVENT_MAP: Record<string, EmailEventType> = {
  'email.delivered': EmailEventType.delivered,
  'email.opened': EmailEventType.open,
  'email.clicked': EmailEventType.click,
  'email.bounced': EmailEventType.bounce,
  // A spam complaint is the strongest unsubscribe there is: record it as one so the address is
  // suppressed from every later marketing email (and so it counts in the funnel's unsubscribed).
  'email.complained': EmailEventType.unsub,
};

interface MetaWabaUpdate {
  wabaId: string;
  event: string;
  phoneNumber?: string;
  reason?: string;
}

interface MetaTemplateStatusUpdate {
  wabaId: string;
  templateId: string;
  name?: string;
  language?: string;
  event: string;
  reason?: string;
}

interface MetaPhoneQualityUpdate {
  wabaId: string;
  phoneNumberId?: string;
  qualityRating?: string;
  currentLimit?: string;
}

const STATUS_ORDER: Record<MessageStatus, number> = {
  [MessageStatus.queued]: 0,
  [MessageStatus.sent]: 1,
  [MessageStatus.failed]: 2,
  [MessageStatus.delivered]: 3,
  [MessageStatus.read]: 4,
};

/**
 * Processes idempotency-gated webhook events off the queue (BE-019) — never
 * inline in the controller. Updates message delivery status by provider_ref,
 * and refreshes the WhatsApp 24h window on inbound customer replies.
 */
@Processor(WEBHOOK_EVENTS_QUEUE)
export class WebhookEventsProcessor extends WorkerHost {
  private readonly logger = new Logger(WebhookEventsProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsappWindow: WhatsappWindowService,
    private readonly inbox: InboxAutomationService,
    /** Inbound email needs the provider key and inbound domain. Optional only for unit specs. */
    @Optional() private readonly config?: ConfigService,
    @Optional()
    @InjectQueue(SPECIALIST_AGENT_CUSTOMER_EVENTS_QUEUE)
    private readonly customerAgentEvents?: Queue,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    switch (job.name) {
      case 'meta-status':
        return this.handleMetaStatus(
          job.data as { id: string; status: string },
        );
      case 'meta-inbound':
        return this.handleMetaInbound(job.data as MetaInboundMessage);
      case 'meta-account-update':
        return this.handleMetaAccountUpdate(job.data as MetaWabaUpdate);
      case 'meta-template-status':
        return this.handleMetaTemplateStatus(
          job.data as MetaTemplateStatusUpdate,
        );
      case 'meta-number-quality':
        return this.handleMetaPhoneQuality(job.data as MetaPhoneQualityUpdate);
      case 'twilio-status':
        return this.handleTwilioStatus(
          job.data as {
            MessageSid?: string;
            SmsSid?: string;
            MessageStatus: string;
          },
        );
      case 'twilio-inbound':
        return this.handleTwilioInbound(
          job.data as {
            id?: string;
            from?: string;
            to?: string;
            text?: string;
            numMedia?: string;
          },
        );
      case 'telnyx-inbound':
        return this.handleTelnyxInbound(
          job.data as {
            type?: string;
            from?: string;
            to?: string;
            id?: string;
            text?: string;
          },
        );
      case 'telnyx-status':
        return this.handleTelnyxStatus(
          job.data as {
            messageId?: string;
            status?: string;
            hasErrors: boolean;
            type?: string;
          },
        );
      case 'email-event': {
        const body = job.data as ResendEvent;
        return body.type === 'email.received'
          ? this.handleEmailInbound(body)
          : this.handleEmailEvent(body);
      }
      default:
        this.logger.warn(`Unknown webhook job: ${job.name}`);
    }
  }

  private async handleMetaStatus(status: {
    id: string;
    status: string;
    errors?: Array<{
      code?: number;
      title?: string;
      error_data?: { details?: string };
    }>;
  }): Promise<void> {
    const mapped = META_STATUS_MAP[status.status];
    if (!mapped) return;
    await this.applyProviderStatus(status.id, MessageChannel.whatsapp, mapped);

    if (mapped !== MessageStatus.failed || !status.errors?.length) return;

    const errors = status.errors.map((error) => ({
      ...(typeof error.code === 'number' ? { code: error.code } : {}),
      ...(typeof error.title === 'string'
        ? { title: error.title.slice(0, 160) }
        : {}),
      ...(typeof error.error_data?.details === 'string'
        ? { details: error.error_data.details.slice(0, 320) }
        : {}),
    }));
    const reason = errors
      .map((error) =>
        [
          typeof error.code === 'number'
            ? `Meta ${error.code}`
            : 'Meta delivery failed',
          error.title,
          error.details,
        ]
          .filter(Boolean)
          .join(': '),
      )
      .join('; ')
      .slice(0, 500);
    const message = await this.prisma.message.findFirst({
      where: { providerRef: status.id },
      select: { id: true, businessId: true },
    });
    if (!message) return;

    const details = {
      kind: 'message_delivery_failure',
      provider: 'meta',
      errors,
    } as Prisma.InputJsonValue;
    await Promise.all([
      this.prisma.inboxMessage
        .updateMany({
          where: { messageId: message.id },
          data: { sendError: reason },
        })
        .catch(() => undefined),
      this.prisma.integrationSyncLog
        .create({
          data: {
            businessId: message.businessId,
            provider: IntegrationProvider.whatsapp,
            success: false,
            recordsProcessed: 0,
            recordsFailed: 1,
            message: reason,
            details,
          },
        })
        .catch(() => undefined),
    ]);
  }

  private async handleMetaAccountUpdate(update: MetaWabaUpdate): Promise<void> {
    const event = update.event.toUpperCase();
    const requiresAction = new Set([
      'PARTNER_REMOVED',
      'BANNED',
      'RESTRICTED',
      'DISABLED_UPDATE',
      'ACCOUNT_VIOLATION',
      'REJECTED',
    ]).has(event);
    const rows = await this.prisma.integration.findMany({
      where: {
        provider: IntegrationProvider.whatsapp,
        status: {
          in: [IntegrationStatus.connected, IntegrationStatus.needs_attention],
        },
        meta: { path: '$.wabaId', equals: update.wabaId },
      },
    });
    for (const row of rows) {
      const prior =
        row.meta && typeof row.meta === 'object' && !Array.isArray(row.meta)
          ? (row.meta as Record<string, unknown>)
          : {};
      await this.prisma.integration.update({
        where: { id: row.id },
        data: {
          ...(requiresAction
            ? { status: IntegrationStatus.needs_attention }
            : {}),
          meta: {
            ...prior,
            ...(requiresAction ? { status: 'unhealthy' } : {}),
            lastMetaAccountEvent: event,
            lastMetaAccountEventAt: new Date().toISOString(),
            ...(update.phoneNumber
              ? { metaPhoneNumber: update.phoneNumber }
              : {}),
            ...(update.reason ? { lastMetaAccountReason: update.reason } : {}),
          },
        },
      });
      await this.prisma.auditLog.create({
        data: {
          businessId: row.businessId,
          actorUserId: null,
          entity: 'Integration',
          entityId: IntegrationProvider.whatsapp,
          action: requiresAction
            ? 'whatsapp.meta_account_needs_attention'
            : 'whatsapp.meta_account_updated',
          after: { event, reason: update.reason ?? null },
        },
      });
    }
  }

  private async handleMetaTemplateStatus(
    update: MetaTemplateStatusUpdate,
  ): Promise<void> {
    const rows = await this.prisma.integration.findMany({
      where: {
        provider: IntegrationProvider.whatsapp,
        status: {
          in: [IntegrationStatus.connected, IntegrationStatus.needs_attention],
        },
        meta: { path: '$.wabaId', equals: update.wabaId },
      },
    });
    for (const row of rows) {
      const prior =
        row.meta && typeof row.meta === 'object' && !Array.isArray(row.meta)
          ? (row.meta as Record<string, unknown>)
          : {};
      const templates = Array.isArray(prior.templates)
        ? (prior.templates as Array<Record<string, unknown>>)
        : [];
      const index = templates.findIndex(
        (item) => item.id === update.templateId,
      );
      if (index < 0 && (!update.name || !update.language)) continue;
      const template = {
        ...(index >= 0 ? templates[index] : {}),
        id: update.templateId,
        ...(update.name ? { name: update.name } : {}),
        ...(update.language ? { language: update.language } : {}),
        status: update.event,
        ...(update.reason ? { reason: update.reason } : {}),
      };
      const nextTemplates = [...templates];
      if (index >= 0) nextTemplates[index] = template;
      else nextTemplates.push(template);
      await this.prisma.integration.update({
        where: { id: row.id },
        data: {
          meta: {
            ...prior,
            templates: nextTemplates,
            templateSyncStatus: 'synced',
            templateSyncUpdatedAt: new Date().toISOString(),
          } as Prisma.InputJsonObject,
        },
      });
    }
  }

  private async handleMetaPhoneQuality(
    update: MetaPhoneQualityUpdate,
  ): Promise<void> {
    const rows = await this.prisma.integration.findMany({
      where: {
        provider: IntegrationProvider.whatsapp,
        status: {
          in: [IntegrationStatus.connected, IntegrationStatus.needs_attention],
        },
        AND: [
          { meta: { path: '$.wabaId', equals: update.wabaId } },
          ...(update.phoneNumberId
            ? [
                {
                  meta: {
                    path: '$.phoneNumberId',
                    equals: update.phoneNumberId,
                  },
                },
              ]
            : []),
        ],
      },
    });
    const rating = update.qualityRating?.toUpperCase();
    for (const row of rows) {
      const prior =
        row.meta && typeof row.meta === 'object' && !Array.isArray(row.meta)
          ? (row.meta as Record<string, unknown>)
          : {};
      await this.prisma.integration.update({
        where: { id: row.id },
        data: {
          ...(rating === 'RED'
            ? { status: IntegrationStatus.needs_attention }
            : {}),
          meta: {
            ...prior,
            ...(rating === 'RED' ? { status: 'unhealthy' } : {}),
            qualityRating: rating ?? prior.qualityRating ?? null,
            ...(update.currentLimit
              ? { currentMessagingLimit: update.currentLimit }
              : {}),
            lastQualityUpdateAt: new Date().toISOString(),
          },
        },
      });
    }
  }

  private async handleMetaInbound(message: MetaInboundMessage): Promise<void> {
    const sender = message.from?.trim();
    if (!sender) return;

    // Unified Inbox: the receiving phone_number_id decides the business. A business's own
    // connected number files the message there; on the shared platform number only a known
    // customer (or the message a reply quotes) ties it to a business. Any other number is not
    // filed, so a message is never guessed into another tenant's inbox by a phone match.
    const destination = await this.metaDestination(message.phoneNumberId);
    if (destination.kind === 'unknown') {
      this.logger.warn(
        'WhatsApp message to a number no business owns was not filed',
      );
      return;
    }
    const ownBusinessId =
      destination.kind === 'tenant' ? destination.businessId : undefined;
    const customer = await this.resolveInboundCustomer(
      sender,
      message.context?.id,
      ownBusinessId,
    );
    if (customer) {
      await this.whatsappWindow.refresh(customer.businessId, customer.id);
    }

    const businessId = ownBusinessId ?? customer?.businessId;
    if (!businessId) return;
    const text = metaMessageText(message);
    if (customer && isOptOutReply(message.text?.body, 'whatsapp')) {
      await this.recordOptOut(customer);
    }
    const conversation = await this.inbox.ingest({
      businessId,
      channel: 'whatsapp',
      contactHandle: phoneHandle(sender),
      contactName: message.contactName,
      text,
      externalKey: message.id ? `whatsapp:${message.id}` : undefined,
      receivedAt: message.timestamp
        ? new Date(Number(message.timestamp) * 1000)
        : undefined,
      customerId: customer?.businessId === businessId ? customer.id : undefined,
    });
    if (conversation?.customerId && conversation.customerId !== customer?.id) {
      await this.whatsappWindow.refresh(businessId, conversation.customerId);
    }
  }

  /** A WhatsApp phone_number_id: one business's own connected number, the platform's shared one
   * (META_WA_PHONE_ID, comma-separated if several), or unknown. */
  private async metaDestination(
    phoneNumberId?: string,
  ): Promise<InboundDestination> {
    const id = phoneNumberId?.trim();
    if (!id) return { kind: 'unknown' };
    const rows = await this.prisma.integration.findMany({
      where: {
        provider: 'whatsapp',
        status: { in: ['connected', 'needs_attention'] },
        meta: { path: '$.phoneNumberId', equals: id },
      },
      take: 10,
      select: { businessId: true },
    });
    const owners = [...new Set(rows.map((r) => r.businessId))];
    if (owners.length === 1) return { kind: 'tenant', businessId: owners[0] };
    if (owners.length > 1) return { kind: 'unknown' };
    return this.envList('META_WA_PHONE_ID').includes(id)
      ? { kind: 'shared' }
      : { kind: 'unknown' };
  }

  /**
   * The number an SMS or Twilio/Telnyx WhatsApp message was sent to: a number one business owns
   * (its own line or an active tracking number), one of the platform's shared sending numbers
   * (TWILIO_FROM_NUMBER, TELNYX_FROM_NUMBER, INBOX_SHARED_NUMBERS), or unknown.
   */
  private async phoneDestination(to?: string): Promise<InboundDestination> {
    const raw = to
      ?.trim()
      .replace(/^whatsapp:/i, '')
      .trim();
    if (!raw) return { kind: 'unknown' };
    const handles = [...new Set([raw, phoneHandle(raw)])];
    const [owned, tracked] = await Promise.all([
      this.prisma.phoneNumber.findMany({
        where: { phoneNumber: { in: handles } },
        take: 10,
        select: { businessId: true },
      }),
      this.prisma.voiceTrackingNumber.findMany({
        where: { phoneNumber: { in: handles }, active: true },
        take: 10,
        select: { businessId: true },
      }),
    ]);
    const owners = [
      ...new Set([...owned, ...tracked].map((r) => r.businessId)),
    ];
    if (owners.length === 1) return { kind: 'tenant', businessId: owners[0] };
    if (owners.length > 1) return { kind: 'unknown' };
    const shared = new Set(
      ['TWILIO_FROM_NUMBER', 'TELNYX_FROM_NUMBER', 'INBOX_SHARED_NUMBERS']
        .flatMap((key) => this.envList(key))
        .map((n) => phoneHandle(n.replace(/^whatsapp:/i, ''))),
    );
    return shared.has(phoneHandle(raw))
      ? { kind: 'shared' }
      : { kind: 'unknown' };
  }

  /**
   * Business and customer for an inbound SMS/WhatsApp from `from` to `to`. A business's own number
   * files the message there even from an unknown sender; the shared number needs exactly one known
   * customer; anything else files nothing.
   */
  private async routeInboundPhone(
    from: string,
    to: string | undefined,
  ): Promise<{
    businessId: string;
    customer: { id: string; businessId: string } | null;
  } | null> {
    const destination = await this.phoneDestination(to);
    if (destination.kind === 'tenant') {
      const customer = await this.resolveInboundCustomer(
        from,
        undefined,
        destination.businessId,
      );
      return { businessId: destination.businessId, customer };
    }
    if (destination.kind === 'shared') {
      const customer = await this.resolveInboundCustomer(from);
      return customer ? { businessId: customer.businessId, customer } : null;
    }
    this.logger.warn('Inbound text to a number no business owns was not filed');
    return null;
  }

  private envList(key: string): string[] {
    const value = this.config?.get<string>(key) ?? process.env[key] ?? '';
    return value
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
  }

  /** A STOP-style reply opts the customer out of marketing in the business it was filed under. */
  private async recordOptOut(customer: {
    id: string;
    businessId: string;
  }): Promise<void> {
    await this.prisma.customer.updateMany({
      where: { id: customer.id, businessId: customer.businessId },
      data: { optedOut: true },
    });
  }

  /**
   * Customer.phone is only unique inside a business, so an inbound sender resolves to exactly one
   * customer or to nobody. Inside the business that owns the receiving number, match there. On the
   * shared number, a reply's context id (our earlier message's provider reference) names the exact
   * tenant and customer; without one, only a single active match across tenants counts. An
   * ambiguous match never picks an arbitrary tenant.
   */
  private async resolveInboundCustomer(
    sender: string,
    contextMessageId?: string,
    businessId?: string,
  ): Promise<{ id: string; businessId: string } | null> {
    const handles = [sender, phoneHandle(sender)];
    if (businessId) {
      const rows = await this.prisma.customer.findMany({
        where: { businessId, phone: { in: handles }, status: 'active' },
        orderBy: [{ id: 'asc' }],
        take: 2,
        select: { id: true, businessId: true },
      });
      return rows.length === 1 ? rows[0] : null;
    }

    const contextId = contextMessageId?.trim();
    if (contextId) {
      const candidates = await this.prisma.message.findMany({
        where: {
          providerRef: contextId,
          channel: MessageChannel.whatsapp,
          customerId: { not: null },
        },
        orderBy: [{ id: 'asc' }],
        take: 2,
        select: {
          businessId: true,
          customer: { select: { id: true, phone: true, status: true } },
          business: { select: { country: true } },
        },
      });
      if (candidates.length !== 1) return null;
      const [candidate] = candidates;
      const customer = candidate.customer;
      if (!customer || customer.status !== 'active') return null;
      const senderE164 = normalizePhoneE164(
        sender,
        candidate.business.country ?? undefined,
      );
      const customerE164 = normalizePhoneE164(
        customer.phone,
        candidate.business.country ?? undefined,
      );
      if (!senderE164 || senderE164 !== customerE164) return null;
      return { id: customer.id, businessId: candidate.businessId };
    }

    const rows = await this.prisma.customer.findMany({
      where: { phone: { in: handles }, status: 'active' },
      orderBy: [{ id: 'asc' }],
      take: 2,
      select: { id: true, businessId: true },
    });
    return rows.length === 1 ? rows[0] : null;
  }

  private async handleTwilioStatus(body: {
    MessageSid?: string;
    SmsSid?: string;
    MessageStatus: string;
  }): Promise<void> {
    const mapped = TWILIO_STATUS_MAP[body.MessageStatus];
    const providerRef = body.MessageSid ?? body.SmsSid;
    if (!mapped || !providerRef) return;
    await this.applyProviderStatus(providerRef, MessageChannel.sms, mapped);
  }

  /**
   * Twilio inbound SMS/MMS, or WhatsApp when the sender reads "whatsapp:+…". Same customer
   * matching as the other inbound channels: an unknown or ambiguous sender is not filed under any
   * business.
   */
  private async handleTwilioInbound(message: {
    id?: string;
    from?: string;
    to?: string;
    text?: string;
    numMedia?: string;
  }): Promise<void> {
    const rawFrom = message.from?.trim();
    if (!rawFrom) return;
    const isWhatsapp = /^whatsapp:/i.test(rawFrom);
    const from = rawFrom.replace(/^whatsapp:/i, '');
    if (!from) return;
    const routed = await this.routeInboundPhone(from, message.to);
    if (!routed) return;
    const { businessId, customer } = routed;
    const channel = isWhatsapp ? 'whatsapp' : 'sms';
    if (customer && isWhatsapp) {
      await this.whatsappWindow.refresh(customer.businessId, customer.id);
    }
    if (customer && isOptOutReply(message.text, channel)) {
      await this.recordOptOut(customer);
    }
    const text = message.text?.trim()
      ? message.text
      : Number(message.numMedia) > 0
        ? '(photo or file with no text)'
        : '(message with no text)';
    await this.inbox.ingest({
      businessId,
      channel,
      contactHandle: phoneHandle(from),
      text,
      externalKey: message.id ? `twilio:${message.id}` : undefined,
      customerId: customer?.id,
    });
  }

  private async handleTelnyxInbound(message: {
    type?: string;
    from?: string;
    to?: string;
    id?: string;
    text?: string;
  }): Promise<void> {
    if (!message.from) return;
    const routed = await this.routeInboundPhone(message.from, message.to);
    if (!routed) return;
    const { businessId, customer } = routed;
    const channel = message.type === 'whatsapp' ? 'whatsapp' : 'sms';
    // Telnyx's WhatsApp product rides the same messaging window rule as Meta's — SMS/MMS have no
    // such window, so only refresh it for whatsapp-typed inbound messages.
    if (customer && channel === 'whatsapp') {
      await this.whatsappWindow.refresh(customer.businessId, customer.id);
    }
    if (customer && isOptOutReply(message.text, channel)) {
      await this.recordOptOut(customer);
    }
    await this.inbox.ingest({
      businessId,
      channel,
      contactHandle: phoneHandle(message.from),
      text: message.text ?? '(message with no text)',
      externalKey: message.id ? `telnyx:${message.id}` : undefined,
      customerId: customer?.id,
    });
  }

  private async handleTelnyxStatus(body: {
    messageId?: string;
    status?: string;
    hasErrors: boolean;
    type?: string;
  }): Promise<void> {
    if (!body.messageId) return;
    const channel = this.telnyxChannel(body.type);
    if (!channel) return;
    const mapped = body.hasErrors
      ? MessageStatus.failed
      : body.status
        ? TELNYX_STATUS_MAP[body.status]
        : undefined;
    if (!mapped) return;
    await this.applyProviderStatus(body.messageId, channel, mapped);
  }

  private telnyxChannel(type?: string): MessageChannel | null {
    const normalized = type?.trim().toLowerCase();
    if (normalized?.includes('whatsapp')) return MessageChannel.whatsapp;
    if (
      normalized === 'sms' ||
      normalized === 'mms' ||
      normalized?.includes('sms') ||
      normalized?.includes('mms')
    ) {
      return MessageChannel.sms;
    }
    return null;
  }

  /**
   * Provider callbacks can arrive late or out of order. Advance only to an equal or
   * stronger persisted state, and constrain matching by channel because provider IDs
   * belong to different namespaces. A confirmed delivery/read cannot regress to sent
   * or failed; a later provider-confirmed delivery can correct an earlier failure.
   */
  private async applyProviderStatus(
    providerRef: string,
    channel: MessageChannel,
    next: MessageStatus,
  ) {
    const allowedPrevious = Object.values(MessageStatus).filter(
      (current) => STATUS_ORDER[current] <= STATUS_ORDER[next],
    );
    const newlyConfirmed =
      this.customerAgentEvents &&
      (next === MessageStatus.delivered || next === MessageStatus.read)
        ? await this.prisma.message.findMany({
            where: {
              providerRef,
              channel,
              customerId: { not: null },
              idempotencyKey: {
                startsWith: CUSTOMER_AGENT_MESSAGE_SEND_IDEMPOTENCY_PREFIX,
              },
              status: {
                in: allowedPrevious,
                notIn: [MessageStatus.delivered, MessageStatus.read],
              },
            },
            orderBy: [{ businessId: 'asc' }, { id: 'asc' }],
            select: { id: true, businessId: true },
          })
        : [];
    const updated = await this.prisma.message.updateMany({
      where: {
        providerRef,
        channel,
        status: { in: allowedPrevious },
      },
      data: { status: next },
    });
    if (updated.count === 0 || !this.customerAgentEvents) return;

    await Promise.all(
      newlyConfirmed.map(async (message) => {
        try {
          await this.customerAgentEvents!.add(
            CUSTOMER_MESSAGE_DELIVERY_CONFIRMED_EVENT_JOB,
            { businessId: message.businessId, messageId: message.id },
            {
              jobId: `customer-message-confirmed-${message.businessId}-${message.id}`,
              attempts: 5,
              backoff: { type: 'exponential', delay: 1_000 },
              removeOnComplete: 500,
              removeOnFail: 1_000,
            },
          );
        } catch {
          this.logger.warn(
            `Could not queue optional Customer Agent delivery review for business ${message.businessId}`,
          );
        }
      }),
    );
  }

  private async handleEmailEvent(body: {
    type?: string;
    data?: { email_id?: string };
  }): Promise<void> {
    const emailId = body.data?.email_id;
    if (!emailId || !body.type) return;
    const mapped = RESEND_STATUS_MAP[body.type];
    if (mapped) {
      await this.applyProviderStatus(emailId, MessageChannel.email, mapped);
    }
    await this.recordCampaignEmailEvent(emailId, body.type);
    if (body.type === 'email.complained') {
      await this.optOutComplainer(emailId);
    }
  }

  /**
   * A spam complaint about a send-gate marketing email opts that customer out of marketing on
   * every channel — the same effect as an unsubscribe. Utility mail (receipts, reminders) is not
   * marketing and is left alone.
   */
  private async optOutComplainer(emailId: string): Promise<void> {
    const message = await this.prisma.message.findFirst({
      where: { providerRef: emailId, category: 'marketing' },
      select: { customerId: true, businessId: true },
    });
    if (!message?.customerId) return;
    await this.prisma.customer.updateMany({
      where: { id: message.customerId, businessId: message.businessId },
      data: { optedOut: true },
    });
  }

  /**
   * Unified Inbox email (S2.1): a customer wrote to `<slug>@<inbound domain>` or replied to an
   * email the business sent (Reply-To `reply+<businessId>@<inbound domain>`). The webhook carries
   * only metadata, so the body is read from the provider by id. The text is stored as data.
   */
  private async handleEmailInbound(body: ResendEvent): Promise<void> {
    const domain = this.config?.get<string>('EMAIL_INBOUND_DOMAIN');
    const apiKey = this.config?.get<string>('EMAIL_PROVIDER_KEY');
    const emailId = body.data?.email_id;
    if (!domain || !apiKey || !emailId) return;
    const recipients = [
      ...(body.data?.to ?? []),
      ...(body.data?.cc ?? []),
      ...(body.data?.received_for ?? []),
    ];
    let businessId: string | null = null;
    for (const address of recipients) {
      const target = parseInboxAddress(address, domain);
      if (!target) continue;
      const business = await this.prisma.business.findFirst({
        where:
          'businessId' in target
            ? { id: target.businessId }
            : { slug: target.slug },
        select: { id: true },
      });
      if (business) {
        businessId = business.id;
        break;
      }
    }
    if (!businessId) {
      this.logger.warn(
        `Inbound email ${emailId} is not addressed to a known business inbox`,
      );
      return;
    }

    const { data: mail } = await axios.get<ResendReceivedEmail>(
      `https://api.resend.com/emails/receiving/${encodeURIComponent(emailId)}`,
      { headers: { Authorization: `Bearer ${apiKey}` }, timeout: 15_000 },
    );
    // Mail that fails DMARC claims a sender it cannot prove; it is not tied to a customer record.
    if (mail.authentication?.dmarc === 'fail') {
      this.logger.warn(`Inbound email ${emailId} failed DMARC; not added`);
      return;
    }
    const from = parseMailbox(mail.from ?? body.data?.from ?? '');
    if (!from.address) return;
    const raw = mail.text?.trim() || (mail.html ? htmlToText(mail.html) : '');
    const words = stripQuotedEmail(raw);
    const subject = (mail.subject ?? body.data?.subject ?? '').trim();
    const files =
      mail.attachments?.length ?? body.data?.attachments?.length ?? 0;
    const text = [
      subject && !/^re:/i.test(subject) ? `Subject: ${subject}` : '',
      words,
      files
        ? `(${files} attachment${files === 1 ? '' : 's'}, not shown in Noxtill)`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n')
      .slice(0, 20_000);
    await this.inbox.ingest({
      businessId,
      channel: 'email',
      contactHandle: from.address,
      contactName: from.name ?? undefined,
      text: text || '(empty email)',
      externalKey: `email:${emailId}`,
      receivedAt: mail.created_at ? new Date(mail.created_at) : undefined,
    });
  }

  /**
   * Campaign funnel (delivered / opened / clicked / bounced): maps the provider message id back to
   * the campaign's `sent` row and records one event per type per sent email.
   */
  private async recordCampaignEmailEvent(
    emailId: string,
    providerType: string,
  ): Promise<void> {
    const type = RESEND_CAMPAIGN_EVENT_MAP[providerType];
    if (!type) return;
    const sent = await this.prisma.emailEvent.findFirst({
      where: { providerRef: emailId, type: EmailEventType.sent },
      select: { emailCampaignId: true, recipient: true },
    });
    if (!sent) return;
    const existing = await this.prisma.emailEvent.findFirst({
      where: { providerRef: emailId, type },
      select: { id: true },
    });
    if (existing) return;
    await this.prisma.emailEvent.create({
      data: {
        emailCampaignId: sent.emailCampaignId,
        recipient: sent.recipient,
        type,
        providerRef: emailId,
      },
    });
  }
}
