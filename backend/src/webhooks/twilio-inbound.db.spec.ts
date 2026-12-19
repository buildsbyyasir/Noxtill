import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsappWindowService } from '../whatsapp/whatsapp-window.service';
import { WebhookEventsProcessor } from './webhook-events.processor';
import { isTwilioInbound } from './webhooks.controller';

const SHARED_NUMBER = '+13082703537';

describe('Twilio inbound messages (MySQL)', () => {
  let prisma: PrismaService;
  let processor: WebhookEventsProcessor;
  let businessId: string;
  const refresh = jest.fn();
  const ingest = jest.fn().mockResolvedValue(null);
  const stamp = `${Date.now()}${process.pid}`.slice(-9);

  const run = (data: Record<string, unknown>) =>
    processor.process({ name: 'twilio-inbound', data } as Job);

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    const business = await prisma.business.create({
      data: { name: 'Twilio Inbound Test', slug: `twilio-inbound-${stamp}` },
    });
    businessId = business.id;
    processor = new WebhookEventsProcessor(
      prisma,
      { refresh } as unknown as WhatsappWindowService,
      { ingest } as never,
      {
        get: (key: string) => ({ TWILIO_FROM_NUMBER: SHARED_NUMBER })[key],
      } as never,
    );
  });

  beforeEach(() => {
    refresh.mockClear();
    ingest.mockClear();
  });

  afterAll(async () => {
    await prisma.customer.deleteMany({ where: { businessId } });
    await prisma.business.deleteMany({ where: { id: businessId } });
    await prisma.$disconnect();
  });

  it('tells inbound messages apart from delivery-status callbacks', () => {
    expect(
      isTwilioInbound({ SmsStatus: 'received', Body: 'hi', From: '+1' }),
    ).toBe(true);
    expect(isTwilioInbound({ Body: 'hi', From: '+1' })).toBe(true);
    expect(
      isTwilioInbound({ MessageStatus: 'delivered', SmsStatus: 'delivered' }),
    ).toBe(false);
    expect(isTwilioInbound({ MessageStatus: 'sent' })).toBe(false);
  });

  it('files a text from a known customer in that business inbox as SMS', async () => {
    const phone = `+1555${stamp.slice(-7)}`;
    const customer = await prisma.customer.create({
      data: { businessId, phone, name: 'Texting customer' },
    });

    await run({
      id: 'SM-in-1',
      from: phone,
      to: SHARED_NUMBER,
      text: 'Can I book Friday?',
    });

    expect(refresh).not.toHaveBeenCalled();
    expect(ingest).toHaveBeenCalledTimes(1);
    expect(ingest).toHaveBeenCalledWith(
      expect.objectContaining({
        businessId,
        channel: 'sms',
        text: 'Can I book Friday?',
        externalKey: 'twilio:SM-in-1',
        customerId: customer.id,
      }),
    );
  });

  it('treats a whatsapp: sender as WhatsApp and opens the reply window', async () => {
    const phone = `+1556${stamp.slice(-7)}`;
    const customer = await prisma.customer.create({
      data: { businessId, phone, name: 'WhatsApp customer' },
    });

    await run({
      id: 'SM-in-2',
      from: `whatsapp:${phone}`,
      to: `whatsapp:${SHARED_NUMBER}`,
      text: '',
      numMedia: '1',
    });

    expect(refresh).toHaveBeenCalledWith(businessId, customer.id);
    expect(ingest).toHaveBeenCalledWith(
      expect.objectContaining({
        channel: 'whatsapp',
        text: '(photo or file with no text)',
        customerId: customer.id,
      }),
    );
  });

  it('files nothing for an unknown sender', async () => {
    await run({
      id: 'SM-in-3',
      from: '+15550009999',
      to: SHARED_NUMBER,
      text: 'hello',
    });
    expect(ingest).not.toHaveBeenCalled();
  });
});
