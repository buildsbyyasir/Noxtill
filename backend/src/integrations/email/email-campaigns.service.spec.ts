import axios from 'axios';
import { ClsService } from 'nestjs-cls';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { TenantPrismaService } from '../../common/tenancy/tenant-prisma.service';
import { CLS_KEY_BUSINESS_ID } from '../../common/tenancy/tenant.constants';
import { SegmentsService } from '../../customers/segments.service';
import type { AiInfraService } from '../../ai/ai-infra.service';
import { EmailCampaignsService } from './email-campaigns.service';
import { signPayload } from '../signed-token.util';
import { AppException } from '../../common/filters/app.exception';
import { WebhookEventsProcessor } from '../../webhooks/webhook-events.processor';
import { MarketingMailerService } from '../../common/mail/marketing-mailer.service';
import type { WhatsappWindowService } from '../../whatsapp/whatsapp-window.service';
import type { InboxAutomationService } from '../../unified-inbox/inbox-automation.service';
import type { Job } from 'bullmq';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

class FakeClsService {
  private store: Record<string, unknown> = {};
  get<T>(key: string): T {
    return this.store[key] as T;
  }
  set(key: string, value: unknown) {
    this.store[key] = value;
  }
}

describe('EmailCampaignsService (BE-083)', () => {
  let prisma: PrismaService;
  let service: EmailCampaignsService;
  let businessId: string;
  const baseConfig = {
    EMAIL_PROVIDER_KEY: 'pm-token',
    EMAIL_FROM_ADDRESS: 'hello@noxtill.app',
    MARKETING_EMAIL_FROM_ADDRESS: 'news@mail.noxtill.app',
    FRONTEND_URL: 'http://localhost:3000',
    BACKEND_URL: 'http://localhost:5000/api/v1',
    EMAIL_UNSUBSCRIBE_SECRET: 'test-unsub-secret-0123456789',
  };
  const config = new ConfigService(baseConfig);
  let tenantPrisma: TenantPrismaService;
  const build = (cfg: ConfigService) =>
    new EmailCampaignsService(
      tenantPrisma,
      new SegmentsService(tenantPrisma, {
        complete: jest.fn(),
      } as unknown as AiInfraService),
      cfg,
      new MarketingMailerService(cfg),
      prisma,
    );

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();

    const cls = new FakeClsService();
    tenantPrisma = new TenantPrismaService(
      prisma,
      cls as unknown as ClsService,
    );
    service = build(config);

    const business = await prisma.business.create({
      data: {
        name: 'Email Campaigns Test Biz',
        slug: `email-campaigns-test-${Date.now()}`,
        address: '4539 N 22nd St',
        city: 'Phoenix',
        country: 'US',
      },
    });
    businessId = business.id;
    cls.set(CLS_KEY_BUSINESS_ID, businessId);

    await prisma.customer.create({
      data: {
        businessId,
        name: 'Has Email',
        phone: `+1601${Date.now()}`,
        email: 'has-email@example.com',
        consentMarketing: true,
      },
    });
    await prisma.customer.create({
      data: { businessId, name: 'No Email', phone: `+1602${Date.now()}` },
    });
  });

  beforeEach(() => {
    mockedAxios.post.mockReset();
  });

  afterAll(async () => {
    await prisma.emailEvent.deleteMany({
      where: { emailCampaign: { businessId } },
    });
    await prisma.emailCampaign.deleteMany({ where: { businessId } });
    await prisma.segment.deleteMany({ where: { businessId } });
    await prisma.customer.deleteMany({ where: { businessId } });
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=0');
      await tx.business.delete({ where: { id: businessId } });
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=1');
    });
    await prisma.$disconnect();
  });

  it('sends only to segment members with a real email address, skipping those without one', async () => {
    mockedAxios.post.mockResolvedValue({ data: { id: 'msg-1' } });

    const campaign = await service.create(businessId, {
      subject: 'Hi',
      body: 'Body text',
      segment: 'all',
    });

    expect(campaign.sentCount).toBe(1);
    // eslint-disable-next-line @typescript-eslint/unbound-method -- jest.Mocked method reference, not a real `this`-bound call
    expect(mockedAxios.post).toHaveBeenCalledTimes(1);
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(mockedAxios.post).toHaveBeenCalledWith(
      'https://api.resend.com/emails',
      expect.objectContaining({ to: 'has-email@example.com', subject: 'Hi' }),
      expect.any(Object),
    );
  });

  it('always appends a real, working unsubscribe link to the sent body', async () => {
    mockedAxios.post.mockResolvedValue({ data: { id: 'msg-2' } });
    await service.create(businessId, {
      subject: 'Hi again',
      body: 'Body text',
      segment: 'all',
    });

    const [, payload] = mockedAxios.post.mock.calls[0] as [
      string,
      { text: string },
    ];
    expect(payload.text).toContain('http://localhost:3000/unsubscribe?token=');
  });

  it('excludes a previously-unsubscribed recipient from a later send (real suppression-list check)', async () => {
    mockedAxios.post.mockResolvedValue({ data: { id: 'msg-3' } });
    const priorCampaign = await prisma.emailCampaign.create({
      data: { businessId, subject: 'old', body: 'old', segment: 'all' },
    });
    await prisma.emailEvent.create({
      data: {
        emailCampaignId: priorCampaign.id,
        recipient: 'has-email@example.com',
        type: 'unsub',
      },
    });

    await expect(
      service.create(businessId, {
        subject: 'New blast',
        body: 'Body',
        segment: 'all',
      }),
    ).rejects.toMatchObject({
      response: { code: 'EMAIL_CAMPAIGN_EMPTY_AUDIENCE' },
    });
    // eslint-disable-next-line @typescript-eslint/unbound-method -- jest.Mocked method reference, not a real `this`-bound call
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it('funnel() reflects real EmailEvent counts grouped by type', async () => {
    mockedAxios.post.mockResolvedValue({ data: { id: 'msg-4' } });
    await prisma.emailEvent.deleteMany({
      where: { emailCampaign: { businessId } },
    });
    const campaign = await service.create(businessId, {
      subject: 'Funnel test',
      body: 'Body',
      segment: 'all',
    });

    const funnel = await service.funnel(businessId, campaign.id);
    expect(funnel.sent).toBe(1);
    expect(funnel.unsubscribed).toBe(0);
  });

  it('records delivered / opened / clicked / bounced from the email webhook, once per sent email', async () => {
    const providerId = `resend-${Date.now()}`;
    mockedAxios.post.mockResolvedValue({ data: { id: providerId } });
    await prisma.emailEvent.deleteMany({
      where: { emailCampaign: { businessId } },
    });
    const campaign = await service.create(businessId, {
      subject: 'Tracked',
      body: 'Hello <friend>\nSecond line',
      segment: 'all',
    });
    const [, payload] = mockedAxios.post.mock.calls[0] as [
      string,
      { html: string },
    ];
    expect(payload.html).toContain('Hello &lt;friend&gt;<br>Second line');
    expect(payload.html).toContain('/unsubscribe?token=');

    const processor = new WebhookEventsProcessor(
      prisma,
      {} as unknown as WhatsappWindowService,
      {} as unknown as InboxAutomationService,
    );
    const event = (type: string) =>
      processor.process({
        name: 'email-event',
        data: { type, data: { email_id: providerId } },
      } as unknown as Job);
    await event('email.delivered');
    await event('email.opened');
    await event('email.opened');
    await event('email.clicked');
    await event('email.complained');
    await processor.process({
      name: 'email-event',
      data: { type: 'email.opened', data: { email_id: 'unknown-id' } },
    } as unknown as Job);

    expect(await service.funnel(businessId, campaign.id)).toMatchObject({
      sent: 1,
      delivered: 1,
      opened: 1,
      clicked: 1,
    });
    expect((await service.listHealth(businessId)).bounced).toBe(0);
    await event('email.bounced');
    expect((await service.listHealth(businessId)).bounced).toBe(1);
  });

  it('funnel() throws a typed not-found error for a campaign outside this business', async () => {
    await expect(
      service.funnel(businessId, 'not-a-real-id'),
    ).rejects.toBeInstanceOf(AppException);
  });

  it('unsubscribe() verifies the signed token and records a real suppression event', async () => {
    const campaign = await prisma.emailCampaign.create({
      data: { businessId, subject: 'x', body: 'x', segment: 'all' },
    });
    const token = signPayload(
      { email: 'unsub-me@example.com', businessId, campaignId: campaign.id },
      'test-unsub-secret-0123456789',
    );

    const result = await service.unsubscribe(token);
    expect(result).toEqual({ ok: true });

    const event = await prisma.emailEvent.findFirst({
      where: {
        emailCampaignId: campaign.id,
        recipient: 'unsub-me@example.com',
        type: 'unsub',
      },
    });
    expect(event).not.toBeNull();
  });

  it('unsubscribe() rejects a forged token', async () => {
    await expect(service.unsubscribe('forged.token')).rejects.toBeInstanceOf(
      AppException,
    );
  });

  describe('deliverability separation and unsubscribe (seam C14, gate 18)', () => {
    const sentPayload = (call = 0) =>
      mockedAxios.post.mock.calls[call][1] as {
        from: string;
        to: string;
        text: string;
        html: string;
        reply_to?: string;
        headers: Record<string, string>;
      };
    const freshAddress = (tag: string) =>
      `${tag}-${Date.now()}-${Math.round(Math.random() * 1e6)}@example.com`;
    let segmentId: string;
    let probe: string;

    beforeEach(async () => {
      // Each test gets a one-person audience so earlier tests' suppressions don't leak in.
      probe = freshAddress('probe');
      const customer = await prisma.customer.create({
        data: {
          businessId,
          name: 'Probe Person',
          phone: `+1603${Date.now()}${Math.round(Math.random() * 1000)}`,
          email: probe,
          consentMarketing: true,
        },
      });
      const segment = await prisma.segment.create({
        data: {
          businessId,
          name: `probe-${customer.id}`,
          rules: {
            combinator: 'AND',
            conditions: [{ field: 'email', operator: 'eq', value: probe }],
          } as never,
        },
      });
      segmentId = segment.id;
    });

    it('sends from the marketing domain, never the transactional one, with one-click unsubscribe headers and the postal address', async () => {
      mockedAxios.post.mockResolvedValue({ data: { id: 'mk-1' } });
      const campaign = await service.create(businessId, {
        subject: 'Separated',
        body: 'Hello',
        segment: segmentId,
      });
      expect(campaign.sentCount).toBe(1);
      const payload = sentPayload();
      expect(payload.to).toBe(probe);
      expect(payload.from).toBe(
        'Email Campaigns Test Biz <news@mail.noxtill.app>',
      );
      expect(payload.from).not.toContain('hello@noxtill.app');
      expect(payload.headers['List-Unsubscribe']).toMatch(
        /^<http:\/\/localhost:5000\/api\/v1\/integrations\/email\/unsubscribe\?token=.+>$/,
      );
      expect(payload.headers['List-Unsubscribe-Post']).toBe(
        'List-Unsubscribe=One-Click',
      );
      expect(payload.text).toContain('4539 N 22nd St, Phoenix, US');
      expect(payload.html).toContain('4539 N 22nd St, Phoenix, US');
    });

    it('fills {{customerName}} and {{businessName}} and never sends a raw placeholder', async () => {
      mockedAxios.post.mockResolvedValue({ data: { id: 'mk-p' } });
      await service.create(businessId, {
        subject: 'Hello',
        body: 'Hi {{customerName}}, from {{ businessName }} {{couponCode}}',
        segment: segmentId,
      });
      const payload = sentPayload();
      expect(payload.text).toContain(
        'Hi Probe Person, from Email Campaigns Test Biz',
      );
      expect(payload.text).not.toContain('{{');
    });

    it('refuses to send, and writes no campaign, when no marketing sender is configured', async () => {
      const { MARKETING_EMAIL_FROM_ADDRESS: _omit, ...rest } = baseConfig;
      void _omit;
      const unconfigured = build(new ConfigService(rest));
      const before = await prisma.emailCampaign.count({
        where: { businessId },
      });
      await expect(
        unconfigured.create(businessId, {
          subject: 's',
          body: 'b',
          segment: segmentId,
        }),
      ).rejects.toMatchObject({
        response: { code: 'MARKETING_EMAIL_NOT_CONFIGURED' },
      });
      expect(await prisma.emailCampaign.count({ where: { businessId } })).toBe(
        before,
      );
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(mockedAxios.post).not.toHaveBeenCalled();
    });

    it('refuses to send marketing from the transactional domain (must-not #7)', async () => {
      const sameDomain = build(
        new ConfigService({
          ...baseConfig,
          MARKETING_EMAIL_FROM_ADDRESS: 'promo@noxtill.app',
        }),
      );
      await expect(
        sameDomain.create(businessId, {
          subject: 's',
          body: 'b',
          segment: segmentId,
        }),
      ).rejects.toMatchObject({
        response: { code: 'MARKETING_EMAIL_NOT_SEPARATED' },
      });
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(mockedAxios.post).not.toHaveBeenCalled();
    });

    it('refuses to send when the unsubscribe signing secret is too short to be safe', async () => {
      const weak = build(
        new ConfigService({ ...baseConfig, EMAIL_UNSUBSCRIBE_SECRET: '' }),
      );
      await expect(
        weak.create(businessId, {
          subject: 's',
          body: 'b',
          segment: segmentId,
        }),
      ).rejects.toMatchObject({
        response: { code: 'MARKETING_EMAIL_UNSUBSCRIBE_NOT_CONFIGURED' },
      });
      await expect(weak.unsubscribe('anything.here')).rejects.toBeInstanceOf(
        AppException,
      );
    });

    it('refuses to send without the business postal address', async () => {
      await prisma.business.update({
        where: { id: businessId },
        data: { address: null },
      });
      try {
        await expect(
          service.create(businessId, {
            subject: 's',
            body: 'b',
            segment: segmentId,
          }),
        ).rejects.toMatchObject({
          response: { code: 'MARKETING_EMAIL_POSTAL_ADDRESS_REQUIRED' },
        });
      } finally {
        await prisma.business.update({
          where: { id: businessId },
          data: { address: '4539 N 22nd St' },
        });
      }
    });

    it('an unsubscribe from one campaign suppresses every later campaign and opts the customer out everywhere', async () => {
      mockedAxios.post.mockResolvedValue({ data: { id: 'mk-2' } });
      const first = await service.create(businessId, {
        subject: 'One',
        body: 'b',
        segment: segmentId,
      });
      const header = sentPayload().headers['List-Unsubscribe'];
      const token = decodeURIComponent(/token=([^>]+)>/.exec(header)![1]);
      await service.unsubscribe(token);
      await service.unsubscribe(token); // idempotent

      expect(
        await prisma.emailEvent.count({
          where: { emailCampaignId: first.id, type: 'unsub', recipient: probe },
        }),
      ).toBe(1);
      const customer = await prisma.customer.findFirst({
        where: { businessId, email: probe },
      });
      expect(customer?.optedOut).toBe(true);

      mockedAxios.post.mockClear();
      await expect(
        service.create(businessId, {
          subject: 'Two',
          body: 'b',
          segment: segmentId,
        }),
      ).rejects.toMatchObject({
        response: { code: 'EMAIL_CAMPAIGN_EMPTY_AUDIENCE' },
      });
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(mockedAxios.post).not.toHaveBeenCalled();
    });

    it('honours marketing consent withdrawn in the customer portal', async () => {
      await prisma.customer.updateMany({
        where: { businessId, email: probe },
        data: { consentMarketing: false },
      });
      await expect(
        service.create(businessId, {
          subject: 's',
          body: 'b',
          segment: segmentId,
        }),
      ).rejects.toMatchObject({
        response: { code: 'EMAIL_CAMPAIGN_EMPTY_AUDIENCE' },
      });
    });

    it('suppresses an address that hard-bounced or complained', async () => {
      mockedAxios.post.mockResolvedValue({ data: { id: `bounce-${probe}` } });
      await service.create(businessId, {
        subject: 's',
        body: 'b',
        segment: segmentId,
      });
      const processor = new WebhookEventsProcessor(
        prisma,
        {} as unknown as WhatsappWindowService,
        {} as unknown as InboxAutomationService,
      );
      await processor.process({
        name: 'email-event',
        data: { type: 'email.bounced', data: { email_id: `bounce-${probe}` } },
      } as unknown as Job);
      await expect(
        service.create(businessId, {
          subject: 's',
          body: 'b',
          segment: segmentId,
        }),
      ).rejects.toMatchObject({
        response: { code: 'EMAIL_CAMPAIGN_EMPTY_AUDIENCE' },
      });
    });

    it('treats a spam complaint as an unsubscribe', async () => {
      mockedAxios.post.mockResolvedValue({
        data: { id: `complaint-${probe}` },
      });
      const campaign = await service.create(businessId, {
        subject: 's',
        body: 'b',
        segment: segmentId,
      });
      const processor = new WebhookEventsProcessor(
        prisma,
        {} as unknown as WhatsappWindowService,
        {} as unknown as InboxAutomationService,
      );
      await processor.process({
        name: 'email-event',
        data: {
          type: 'email.complained',
          data: { email_id: `complaint-${probe}` },
        },
      } as unknown as Job);
      expect((await service.funnel(businessId, campaign.id)).unsubscribed).toBe(
        1,
      );
    });

    it('a token for another business cannot unsubscribe this business’s customer', async () => {
      const token = signPayload(
        { email: probe, businessId: 'some-other-business' },
        'test-unsub-secret-0123456789',
      );
      await service.unsubscribe(token);
      const customer = await prisma.customer.findFirst({
        where: { businessId, email: probe },
      });
      expect(customer?.optedOut).toBe(false);
    });

    it('senderStatus() reports the separate marketing domain', () => {
      expect(service.senderStatus()).toEqual({
        ready: true,
        sendingDomain: 'mail.noxtill.app',
        separatedFromTransactional: true,
        problem: null,
      });
    });
  });
});
