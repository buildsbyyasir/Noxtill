import axios from 'axios';
import { ConfigService } from '@nestjs/config';
import { EmailService } from './email.service';
import { MarketingMailerService } from '../../common/mail/marketing-mailer.service';
import type { PrismaService } from '../../prisma/prisma.service';
import { AppException } from '../../common/filters/app.exception';

const businessRow = {
  name: 'Lumen Salon',
  address: '12 Main St',
  city: 'Phoenix',
  country: 'US',
  email: 'owner@lumen.example',
};
const fakePrisma = {
  business: { findUniqueOrThrow: jest.fn().mockResolvedValue(businessRow) },
} as unknown as PrismaService;
const build = (cfg: Record<string, string>) => {
  const config = new ConfigService(cfg);
  return new EmailService(
    config,
    new MarketingMailerService(config),
    fakePrisma,
  );
};

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;
const sendMail = jest.fn();
jest.mock('nodemailer', () => ({
  __esModule: true,
  default: { createTransport: jest.fn(() => ({ sendMail })) },
}));

describe('EmailService (BE-017)', () => {
  it('posts to the Resend API and returns the id as providerRef', async () => {
    mockedAxios.post.mockResolvedValue({ data: { id: 'msg-123' } });
    mockedAxios.post.mockClear();
    const service = build({
      EMAIL_PROVIDER_KEY: 're-token',
      EMAIL_FROM_ADDRESS: 'hello@noxtill.app',
    });

    const result = await service.send({
      to: 'customer@example.com',
      text: 'Your receipt is ready',
      templateKey: 'receipt',
      locale: 'en',
      businessId: 'biz-1',
    });

    expect(result.providerRef).toBe('msg-123');
    // eslint-disable-next-line @typescript-eslint/unbound-method -- jest.Mocked method reference, not a real `this`-bound call
    expect(mockedAxios.post).toHaveBeenCalledWith(
      'https://api.resend.com/emails',
      expect.objectContaining({
        to: 'customer@example.com',
        subject: 'Receipt',
      }),
      expect.objectContaining({
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- jest matcher typing noise, not app logic
        headers: expect.objectContaining({
          Authorization: 'Bearer re-token',
        }),
      }),
    );
  });

  describe('marketing category (seam C14)', () => {
    const cfg = {
      EMAIL_PROVIDER_KEY: 're-token',
      EMAIL_FROM_ADDRESS: 'hello@noxtill.app',
      MARKETING_EMAIL_FROM_ADDRESS: 'news@mail.noxtill.app',
      EMAIL_UNSUBSCRIBE_SECRET: 'test-unsub-secret-0123456789',
      FRONTEND_URL: 'https://noxtill.example',
    };

    it('sends marketing email from the marketing domain with an unsubscribe link and headers', async () => {
      mockedAxios.post.mockReset();
      mockedAxios.post.mockResolvedValue({ data: { id: 'mk-9' } });
      const result = await build(cfg).send({
        to: 'customer@example.com',
        text: '20% off this week',
        templateKey: 'campaign_message',
        locale: 'en',
        businessId: 'biz-1',
        category: 'marketing',
      });
      expect(result.providerRef).toBe('mk-9');
      const [, payload] = mockedAxios.post.mock.calls[0] as [
        string,
        { from: string; text: string; headers: Record<string, string> },
      ];
      expect(payload.from).toBe('Lumen Salon <news@mail.noxtill.app>');
      expect(payload.text).toContain(
        'https://noxtill.example/unsubscribe?token=',
      );
      expect(payload.text).toContain('12 Main St, Phoenix, US');
      expect(payload.headers['List-Unsubscribe']).toContain(
        'https://noxtill.example/api/v1/integrations/email/unsubscribe?token=',
      );
    });

    it('never falls back to the transactional sender when marketing is not configured', async () => {
      mockedAxios.post.mockReset();
      const { MARKETING_EMAIL_FROM_ADDRESS: _omit, ...rest } = cfg;
      void _omit;
      await expect(
        build(rest).send({
          to: 'customer@example.com',
          text: 'promo',
          templateKey: 'campaign_message',
          locale: 'en',
          businessId: 'biz-1',
          category: 'marketing',
        }),
      ).rejects.toBeInstanceOf(AppException);
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(mockedAxios.post).not.toHaveBeenCalled();
    });

    it('keeps utility mail on the transactional sender', async () => {
      mockedAxios.post.mockReset();
      mockedAxios.post.mockResolvedValue({ data: { id: 'tx-1' } });
      await build(cfg).send({
        to: 'customer@example.com',
        text: 'Your receipt',
        templateKey: 'receipt',
        locale: 'en',
        businessId: 'biz-1',
        category: 'utility',
      });
      const [, payload] = mockedAxios.post.mock.calls[0] as [
        string,
        { from: string },
      ];
      expect(payload.from).toBe('hello@noxtill.app');
    });
  });

  describe('utility mail over the server EMAIL_TRANSPORT', () => {
    beforeEach(() => {
      sendMail.mockReset();
      mockedAxios.post.mockClear();
    });

    it('sends over SMTP when EMAIL_TRANSPORT is smtp, without needing a Resend key', async () => {
      sendMail.mockResolvedValue({ messageId: '<smtp-1@noxtill>' });
      const service = build({
        EMAIL_TRANSPORT: 'smtp',
        EMAIL_FROM_ADDRESS: 'Noxtill <hello@noxtill.app>',
        SMTP_HOST: 'smtp.example.com',
        SMTP_USER: 'mailer',
        SMTP_PASSWORD: 'pw',
        EMAIL_INBOUND_DOMAIN: 'in.noxtill.app',
      });

      const result = await service.send({
        to: 'owner@example.com',
        text: "Today's close",
        templateKey: 'nightly_close',
        locale: 'en',
        businessId: 'biz-1',
      });

      expect(result.providerRef).toBe('<smtp-1@noxtill>');
      expect(sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          from: 'Noxtill <hello@noxtill.app>',
          to: 'owner@example.com',
          subject: 'Nightly Close',
          text: "Today's close",
          // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- jest matcher typing noise
          replyTo: expect.stringContaining('@in.noxtill.app'),
        }),
      );
      // eslint-disable-next-line @typescript-eslint/unbound-method -- jest.Mocked method reference
      expect(mockedAxios.post).not.toHaveBeenCalled();
    });

    it('fails the send when the SMTP settings are incomplete', async () => {
      const service = build({
        EMAIL_TRANSPORT: 'smtp',
        EMAIL_FROM_ADDRESS: 'hello@noxtill.app',
        SMTP_HOST: 'smtp.example.com',
      });
      await expect(
        service.send({
          to: 'owner@example.com',
          text: 'x',
          templateKey: 'nightly_close',
          locale: 'en',
          businessId: 'biz-1',
        }),
      ).rejects.toThrow('SMTP email configuration is incomplete');
      expect(sendMail).not.toHaveBeenCalled();
    });

    it('refuses an unknown transport instead of guessing', async () => {
      const service = build({
        EMAIL_TRANSPORT: 'carrier-pigeon',
        EMAIL_FROM_ADDRESS: 'hello@noxtill.app',
      });
      await expect(
        service.send({
          to: 'owner@example.com',
          text: 'x',
          templateKey: 'receipt',
          locale: 'en',
          businessId: 'biz-1',
        }),
      ).rejects.toThrow('Email transport is not supported');
    });
  });
});
