import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsappWindowService } from '../whatsapp/whatsapp-window.service';
import {
  isOptOutReply,
  WebhookEventsProcessor,
} from './webhook-events.processor';

/**
 * Unified Inbox inbound routing: the number (or WhatsApp phone number id) that received a message
 * decides which business it belongs to. A phone match on the sender never files a message under a
 * business that doesn't own the receiving number.
 */
describe('Inbound message routing by receiving number (MySQL)', () => {
  let prisma: PrismaService;
  let processor: WebhookEventsProcessor;
  let ownerId: string; // owns its own number
  let otherId: string; // the sender is this business's customer
  const refresh = jest.fn();
  const ingest = jest.fn().mockResolvedValue(null);
  const stamp = `${Date.now()}${process.pid}`.slice(-8);
  const SHARED_SMS = `+1307${stamp.slice(-7)}`;
  const OWNER_SMS = `+1308${stamp.slice(-7)}`;
  const SHARED_WA_ID = `shared-wa-${stamp}`;
  const OWNER_WA_ID = `owner-wa-${stamp}`;

  const run = (name: string, data: Record<string, unknown>) =>
    processor.process({ name, data } as Job);

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    const [owner, other] = await Promise.all([
      prisma.business.create({
        data: { name: 'Routing owner', slug: `routing-owner-${stamp}` },
      }),
      prisma.business.create({
        data: { name: 'Routing other', slug: `routing-other-${stamp}` },
      }),
    ]);
    ownerId = owner.id;
    otherId = other.id;
    await prisma.phoneNumber.create({
      data: {
        businessId: ownerId,
        twilioSid: `PN${stamp}`,
        phoneNumber: OWNER_SMS,
      },
    });
    await prisma.integration.create({
      data: {
        businessId: ownerId,
        provider: 'whatsapp',
        status: 'connected',
        meta: { phoneNumberId: OWNER_WA_ID },
      },
    });
    processor = new WebhookEventsProcessor(
      prisma,
      { refresh } as unknown as WhatsappWindowService,
      { ingest } as never,
      {
        get: (key: string) =>
          ({
            TELNYX_FROM_NUMBER: SHARED_SMS,
            META_WA_PHONE_ID: SHARED_WA_ID,
          })[key],
      } as never,
    );
  });

  beforeEach(() => {
    refresh.mockClear();
    ingest.mockClear();
  });

  afterAll(async () => {
    const ids = [ownerId, otherId].filter(Boolean);
    await prisma.integration.deleteMany({ where: { businessId: { in: ids } } });
    await prisma.phoneNumber.deleteMany({ where: { businessId: { in: ids } } });
    await prisma.customer.deleteMany({ where: { businessId: { in: ids } } });
    await prisma.business.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  async function otherBusinessCustomer(suffix: string) {
    return prisma.customer.create({
      data: {
        businessId: otherId,
        phone: `+1555${stamp.slice(-5)}${suffix}`,
        name: `Other business customer ${suffix}`,
      },
    });
  }

  it("files a text to a business's own number there, even when the sender is another business's customer", async () => {
    const customer = await otherBusinessCustomer('01');

    await run('telnyx-inbound', {
      id: `tx-own-${stamp}`,
      from: customer.phone,
      to: OWNER_SMS,
      text: 'Hi, is Saturday free?',
    });

    expect(ingest).toHaveBeenCalledTimes(1);
    expect(ingest).toHaveBeenCalledWith(
      expect.objectContaining({
        businessId: ownerId,
        channel: 'sms',
        customerId: undefined,
      }),
    );
    expect(ingest).not.toHaveBeenCalledWith(
      expect.objectContaining({ businessId: otherId }),
    );
    expect(refresh).not.toHaveBeenCalled();
  });

  it('files nothing for a text to a number no business owns and that is not a shared number', async () => {
    const customer = await otherBusinessCustomer('02');

    await run('telnyx-inbound', {
      id: `tx-unknown-${stamp}`,
      from: customer.phone,
      to: '+19995550100',
      text: 'Hello',
    });
    await run('twilio-inbound', {
      id: `tw-unknown-${stamp}`,
      from: customer.phone,
      to: '+19995550100',
      text: 'Hello',
    });
    await run('telnyx-inbound', {
      id: `tx-no-to-${stamp}`,
      from: customer.phone,
      text: 'Hello',
    });

    expect(ingest).not.toHaveBeenCalled();
  });

  it("files a text to the shared number under the sender's only business", async () => {
    const customer = await otherBusinessCustomer('03');

    await run('telnyx-inbound', {
      id: `tx-shared-${stamp}`,
      from: customer.phone,
      to: SHARED_SMS,
      text: 'Running late',
    });

    expect(ingest).toHaveBeenCalledWith(
      expect.objectContaining({ businessId: otherId, customerId: customer.id }),
    );
  });

  it("files a WhatsApp message to a business's own number there and opens no other business's window", async () => {
    const customer = await otherBusinessCustomer('04');

    await run('meta-inbound', {
      id: `wa-own-${stamp}`,
      from: customer.phone,
      phoneNumberId: OWNER_WA_ID,
      text: { body: 'Hello' },
    });

    expect(ingest).toHaveBeenCalledWith(
      expect.objectContaining({ businessId: ownerId, customerId: undefined }),
    );
    expect(refresh).not.toHaveBeenCalledWith(otherId, customer.id);
  });

  it('files nothing for a WhatsApp message to an unknown or disconnected phone number id', async () => {
    const customer = await otherBusinessCustomer('05');

    await run('meta-inbound', {
      id: `wa-unknown-${stamp}`,
      from: customer.phone,
      phoneNumberId: 'some-other-number-id',
      text: { body: 'Hello' },
    });
    await run('meta-inbound', {
      id: `wa-none-${stamp}`,
      from: customer.phone,
      text: { body: 'Hello' },
    });

    expect(ingest).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('files a WhatsApp message to the shared number under the unique matching customer', async () => {
    const customer = await otherBusinessCustomer('06');

    await run('meta-inbound', {
      id: `wa-shared-${stamp}`,
      from: customer.phone,
      phoneNumberId: SHARED_WA_ID,
      text: { body: 'Hello' },
    });

    expect(refresh).toHaveBeenCalledWith(otherId, customer.id);
    expect(ingest).toHaveBeenCalledWith(
      expect.objectContaining({ businessId: otherId, customerId: customer.id }),
    );
  });

  it('opts a customer out of marketing when they reply STOP by text, and still files the reply', async () => {
    const customer = await otherBusinessCustomer('07');

    await run('telnyx-inbound', {
      id: `tx-stop-${stamp}`,
      from: customer.phone,
      to: SHARED_SMS,
      text: ' Stop ',
    });

    await expect(
      prisma.customer.findUniqueOrThrow({ where: { id: customer.id } }),
    ).resolves.toMatchObject({ optedOut: true });
    expect(ingest).toHaveBeenCalledWith(
      expect.objectContaining({ businessId: otherId, text: ' Stop ' }),
    );
  });

  it('does not treat a WhatsApp "cancel" (usually about a booking) as an opt-out', async () => {
    const customer = await otherBusinessCustomer('08');

    await run('meta-inbound', {
      id: `wa-cancel-${stamp}`,
      from: customer.phone,
      phoneNumberId: SHARED_WA_ID,
      text: { body: 'cancel' },
    });

    await expect(
      prisma.customer.findUniqueOrThrow({ where: { id: customer.id } }),
    ).resolves.toMatchObject({ optedOut: false });
  });

  it('recognises the opt-out keywords per channel', () => {
    expect(isOptOutReply('STOP', 'sms')).toBe(true);
    expect(isOptOutReply('unsubscribe.', 'sms')).toBe(true);
    expect(isOptOutReply('Cancel', 'sms')).toBe(true);
    expect(isOptOutReply('Cancel', 'whatsapp')).toBe(false);
    expect(isOptOutReply('stop', 'whatsapp')).toBe(true);
    expect(isOptOutReply('please stop by at 3', 'sms')).toBe(false);
    expect(isOptOutReply(undefined, 'sms')).toBe(false);
  });
});
