import axios from 'axios';
import { ConfigService } from '@nestjs/config';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsappWindowService } from '../whatsapp/whatsapp-window.service';
import { InboxAutomationService } from '../unified-inbox/inbox-automation.service';
import { WebhookEventsProcessor } from './webhook-events.processor';
import {
  channelInPlan,
  htmlToText,
  inboxReplyToAddress,
  parseInboxAddress,
  stripQuotedEmail,
} from '../unified-inbox/inbox.constants';
import { EmailService } from '../messaging/channels/email.service';
import { MarketingMailerService } from '../common/mail/marketing-mailer.service';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

const BIZ = '3f2b8a52-6c1e-4f0a-9a7e-1d2c3b4a5e6f';

describe('Unified Inbox email in and out (S2.1)', () => {
  const prisma = {
    business: { findFirst: jest.fn() },
  };
  const inbox = { ingest: jest.fn().mockResolvedValue(null) };
  const config = new ConfigService({
    EMAIL_INBOUND_DOMAIN: 'in.noxtill.test',
    EMAIL_PROVIDER_KEY: 're-key',
    EMAIL_FROM_ADDRESS: 'hello@noxtill.test',
  });
  const processor = new WebhookEventsProcessor(
    prisma as unknown as PrismaService,
    {} as WhatsappWindowService,
    inbox as unknown as InboxAutomationService,
    config,
  );
  const received = (data: Record<string, unknown>) =>
    processor.process({
      name: 'email-event',
      data: { type: 'email.received', data: { email_id: 'em_1', ...data } },
    } as Job);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.business.findFirst.mockResolvedValue({ id: BIZ });
  });

  it('routes by address, reads the body from the provider and keeps only the new words', async () => {
    mockedAxios.get.mockResolvedValue({
      data: {
        from: '"Ana Ruiz" <Ana@Example.com>',
        subject: 'Can I move my booking?',
        text: 'Hi, can I come at 3 instead?\n\nOn Tue, Dec 15, 2026, Glow wrote:\n> Your booking is confirmed',
        created_at: '2026-12-16T10:00:00.000Z',
        attachments: [{ id: 'a1' }],
        authentication: { spf: 'pass', dkim: 'pass', dmarc: 'pass' },
      },
    });
    await received({ to: ['glow-salon@in.noxtill.test'] });
    expect(prisma.business.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { slug: 'glow-salon' } }),
    );
    expect(mockedAxios.get.mock.calls[0][0]).toBe(
      'https://api.resend.com/emails/receiving/em_1',
    );
    expect(inbox.ingest).toHaveBeenCalledWith(
      expect.objectContaining({
        businessId: BIZ,
        channel: 'email',
        contactHandle: 'ana@example.com',
        contactName: 'Ana Ruiz',
        externalKey: 'email:em_1',
      }),
    );
    const [[input]] = inbox.ingest.mock.calls as [[{ text: string }]];
    const text = input.text;
    expect(text).toContain('Subject: Can I move my booking?');
    expect(text).toContain('can I come at 3 instead?');
    expect(text).not.toContain('Your booking is confirmed');
    expect(text).toContain('1 attachment, not shown in Noxtill');
  });

  it('routes a reply to the business that sent the email', async () => {
    mockedAxios.get.mockResolvedValue({
      data: {
        from: 'sam@example.com',
        subject: 'Re: Receipt',
        text: 'Thanks!',
      },
    });
    await received({ to: [inboxReplyToAddress(BIZ, 'in.noxtill.test')] });
    expect(prisma.business.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: BIZ } }),
    );
    expect(inbox.ingest).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'Thanks!' }),
    );
  });

  it('drops mail for unknown addresses and mail that fails DMARC, without guessing a business', async () => {
    await received({ to: ['someone@other.test'] });
    expect(mockedAxios.get.mock.calls).toHaveLength(0);
    prisma.business.findFirst.mockResolvedValueOnce(null);
    await received({ to: ['nobody@in.noxtill.test'] });
    expect(mockedAxios.get.mock.calls).toHaveLength(0);
    mockedAxios.get.mockResolvedValue({
      data: {
        from: 'spoof@bank.test',
        text: 'Pay now',
        authentication: { dmarc: 'fail' },
      },
    });
    await received({ to: ['glow-salon@in.noxtill.test'] });
    expect(inbox.ingest).not.toHaveBeenCalled();
  });

  it('sets Reply-To on outgoing email so customer replies come back to the inbox', async () => {
    mockedAxios.post.mockResolvedValue({ data: { id: 'm1' } });
    await new EmailService(
      config,
      new MarketingMailerService(config),
      {} as PrismaService,
    ).send({
      to: 'ana@example.com',
      text: 'Hello',
      templateKey: 'inbox_reply',
      locale: 'en',
      businessId: BIZ,
    });
    expect(mockedAxios.post.mock.calls[0][1]).toMatchObject({
      reply_to: `reply+${BIZ}@in.noxtill.test`,
    });
  });

  it('parses addresses, quoted replies, HTML and plan channels', () => {
    expect(
      parseInboxAddress('Glow <glow@IN.noxtill.test>', 'in.noxtill.test'),
    ).toEqual({ slug: 'glow' });
    expect(parseInboxAddress('glow@evil.test', 'in.noxtill.test')).toBeNull();
    expect(
      parseInboxAddress('reply+bad@in.noxtill.test', 'in.noxtill.test'),
    ).toBeNull();
    expect(stripQuotedEmail('New words\n> old')).toBe('New words');
    expect(
      stripQuotedEmail('Only quoted\n-----Original Message-----\nold'),
    ).toBe('Only quoted');
    expect(htmlToText('<p>Hi&nbsp;there</p><script>x</script><br>Bye')).toBe(
      'Hi there\n\nBye',
    );
    expect(channelInPlan('starter', 'sms')).toBe(false);
    expect(channelInPlan('starter', 'whatsapp')).toBe(true);
    expect(channelInPlan('growth', 'sms')).toBe(true);
    expect(channelInPlan(null, 'sms')).toBe(true);
  });
});
