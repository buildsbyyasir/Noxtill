import axios from 'axios';
import { ConfigService } from '@nestjs/config';
import { MarketingMailerService } from './marketing-mailer.service';
import { bareAddress, emailDomain } from './email-domain.util';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

const mail = {
  to: 'guest@example.com',
  fromName: 'Lumen "Salon"\r\nBcc: x@evil.example',
  subject: 'Hi',
  text: 't',
  html: '<p>t</p>',
  oneClickUnsubscribeUrl:
    'https://noxtill.example/api/v1/integrations/email/unsubscribe?token=a.b',
};

describe('email-domain.util', () => {
  it('parses bare and display-name addresses', () => {
    expect(bareAddress('News <News@Mail.Example.com>')).toBe(
      'news@mail.example.com',
    );
    expect(emailDomain('a@b.example')).toBe('b.example');
    expect(emailDomain('not an address')).toBeNull();
    expect(emailDomain(undefined)).toBeNull();
  });
});

describe('MarketingMailerService (seam C14)', () => {
  beforeEach(() => mockedAxios.post.mockReset());

  it.each([
    ['transactional sender', { EMAIL_FROM_ADDRESS: 'hello@noxtill.com' }],
    ['auth sender', { AUTH_EMAIL_FROM_ADDRESS: 'Noxtill <auth@noxtill.com>' }],
    ['transactional SMTP mailbox', { SMTP_USER: 'contact@noxtill.com' }],
  ])(
    'is not ready when marketing shares a domain with the %s',
    (_label, extra) => {
      const mailer = new MarketingMailerService(
        new ConfigService({
          ...extra,
          MARKETING_EMAIL_FROM_ADDRESS: 'promo@NOXTILL.com',
          EMAIL_PROVIDER_KEY: 'k',
        }),
      );
      expect(mailer.status()).toMatchObject({
        configured: false,
        separated: false,
      });
      expect(() => mailer.assertReady()).toThrow();
    },
  );

  it('accepts a marketing subdomain beside a transactional root domain', () => {
    const mailer = new MarketingMailerService(
      new ConfigService({
        EMAIL_FROM_ADDRESS: 'contact@noxtill.com',
        SMTP_USER: 'contact@noxtill.com',
        MARKETING_EMAIL_FROM_ADDRESS: 'news@mail.noxtill.com',
        EMAIL_PROVIDER_KEY: 'k',
      }),
    );
    expect(mailer.status()).toEqual({
      configured: true,
      transport: 'resend',
      marketingDomain: 'mail.noxtill.com',
      transactionalDomains: ['noxtill.com'],
      separated: true,
      problem: null,
    });
  });

  it('does not borrow the transactional SMTP mailbox for marketing', () => {
    const mailer = new MarketingMailerService(
      new ConfigService({
        EMAIL_TRANSPORT: 'smtp',
        SMTP_HOST: 'smtp.example.com',
        SMTP_USER: 'contact@noxtill.com',
        SMTP_PASSWORD: 'x',
        MARKETING_EMAIL_FROM_ADDRESS: 'news@mail.noxtill.com',
      }),
    );
    expect(mailer.status()).toMatchObject({
      configured: false,
      transport: 'smtp',
    });
  });

  it('sends with one-click unsubscribe headers and a header-safe display name', async () => {
    mockedAxios.post.mockResolvedValue({ data: { id: 'r-1' } });
    const mailer = new MarketingMailerService(
      new ConfigService({
        MARKETING_EMAIL_FROM_ADDRESS: 'news@mail.noxtill.com',
        MARKETING_EMAIL_PROVIDER_KEY: 'mk',
      }),
    );
    await expect(mailer.send(mail)).resolves.toBe('r-1');
    const [, payload, options] = mockedAxios.post.mock.calls[0] as [
      string,
      { from: string; headers: Record<string, string> },
      { headers: Record<string, string> },
    ];
    expect(payload.from).not.toMatch(/[\r\n]/);
    expect(payload.from).toMatch(/<news@mail\.noxtill\.com>$/);
    expect(payload.headers).toEqual({
      'List-Unsubscribe': `<${mail.oneClickUnsubscribeUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    });
    expect(options.headers.Authorization).toBe('Bearer mk');
  });

  it('never rethrows the provider error (it carries the API key in its request config)', async () => {
    mockedAxios.post.mockRejectedValue(
      Object.assign(new Error('Request failed'), {
        response: { status: 422 },
        config: { headers: { Authorization: 'Bearer secret-key' } },
      }),
    );
    const mailer = new MarketingMailerService(
      new ConfigService({
        MARKETING_EMAIL_FROM_ADDRESS: 'news@mail.noxtill.com',
        MARKETING_EMAIL_PROVIDER_KEY: 'secret-key',
      }),
    );
    const error = (await mailer.send(mail).catch((e: unknown) => e)) as Error;
    expect(error.message).toContain('422');
    expect(JSON.stringify(error)).not.toContain('secret-key');
    expect(Object.keys(error)).not.toContain('config');
  });
});
