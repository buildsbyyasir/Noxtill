import axios from 'axios';
import { randomUUID } from 'crypto';
import { ClsService } from 'nestjs-cls';
import { AppointmentSource, PhoneCallOutcome } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { CLS_KEY_BUSINESS_ID } from '../common/tenancy/tenant.constants';
import { S3Service } from '../common/storage/s3.service';
import { SpeechToTextService } from '../ai/speech-to-text.service';
import { AiInfraService } from '../ai/ai-infra.service';
import type {
  CreateMessageParams,
  CreateMessageResult,
} from '../ai/claude.client';
import { AppointmentsService } from '../bookings/appointments.service';
import { SendGateService } from '../messaging/send-gate.service';
import { MissedCallService } from './missed-call.service';
import { VoiceCallService } from './voice-call.service';
import { VoiceHumanAgentDispatchService } from './voice-human-agent-dispatch.service';
import { VoiceCallQueueService } from './voice-call-queue.service';
import {
  AUTOMATED_ASSISTANT_DISCLOSURE_TEXT,
  inboundGreeting,
} from './voice.constants';
import { findReceptionistSlots } from './voice-availability.util';
import { isolatedConfig } from '../common/testing/isolated-config';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

class ReceptionistCls {
  businessId = '';
  get(key: string) {
    return key === CLS_KEY_BUSINESS_ID ? this.businessId : undefined;
  }
}

/**
 * S1.2 / gate 14: the AI receptionist end to end against real MySQL and the real booking engine.
 * Only the model, speech-to-text, storage and the outbound message gate are stubbed.
 */
describe('AI receptionist end to end (real Bookings and MySQL)', () => {
  const prisma = new PrismaService();
  const cls = new ReceptionistCls();
  const tenant = new TenantPrismaService(prisma, cls as unknown as ClsService);
  const engineSend = { send: jest.fn().mockResolvedValue(undefined) };
  const appointments = new AppointmentsService(
    tenant,
    {} as never,
    { log: jest.fn().mockResolvedValue(undefined) } as never,
    engineSend as never,
    { tryAutoOffer: jest.fn().mockResolvedValue(undefined) } as never,
    {} as never,
  );
  const s3 = { upload: jest.fn(), getSignedDownloadUrl: jest.fn() };
  const speechToText = { transcribeWithMetrics: jest.fn() };
  const sendGate = { send: jest.fn() };
  const replies: string[] = [];
  const prompts: string[] = [];
  const aiInfra = {
    createMessage: jest.fn<
      Promise<CreateMessageResult>,
      [string, string, CreateMessageParams, unknown?, string?]
    >(),
  };
  aiInfra.createMessage.mockImplementation((_b, _k, params) => {
    prompts.push(
      [
        params.system ?? '',
        ...params.messages.map((m) =>
          typeof m.content === 'string' ? m.content : JSON.stringify(m.content),
        ),
      ].join('\n'),
    );
    return Promise.resolve({
      content: [
        {
          type: 'text',
          text:
            replies.shift() ??
            JSON.stringify({ reply: 'How can I help?', intent: 'continue' }),
        },
      ],
      stopReason: 'end_turn',
      inputTokens: 1,
      outputTokens: 1,
    });
  });

  let service: VoiceCallService;
  let businessId: string;
  let serviceId: string;
  let priyaId: string;
  let samId: string;
  const userIds: string[] = [];
  const line = `+1555${Math.floor(1000000 + Math.random() * 8999999)}`;
  const businessName = 'QA Receptionist Salon';

  const spoken = (xml: string) =>
    xml
      .replaceAll('&apos;', "'")
      .replaceAll('&quot;', '"')
      .replaceAll('&amp;', '&');
  const call = async (callSid: string, from = '+14155550170') =>
    spoken(await service.handleIncoming(callSid, from, line));
  const speak = async (callSid: string, text: string) =>
    spoken(await service.handleSpeechTurn(callSid, text));
  const press = async (callSid: string, requestId: string) =>
    spoken(await service.confirmRecordedBooking(callSid, requestId, '1'));
  const book = (startsAt: Date, staff?: string) =>
    replies.push(
      JSON.stringify({
        reply: 'Let me book that.',
        intent: 'book',
        service: 'Signature Haircut',
        startsAt: startsAt.toISOString(),
        customerName: 'Jordan Caller',
        ...(staff ? { staff } : {}),
      }),
    );
  const priyaSlots = async () =>
    (await findReceptionistSlots(prisma, {
      businessId,
      serviceId,
      staffId: priyaId,
      days: 14,
      limit: 40,
    }))!.slots;

  beforeAll(async () => {
    await prisma.$connect();
    businessId = (
      await prisma.business.create({
        data: {
          name: businessName,
          slug: `qa-receptionist-${randomUUID()}`,
          timezone: 'UTC',
          workingHours: Object.fromEntries(
            ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [
              d,
              [['09:00', '17:00']],
            ]),
          ),
        },
      })
    ).id;
    cls.businessId = businessId;
    await prisma.phoneNumber.create({
      data: { businessId, twilioSid: `PN-${randomUUID()}`, phoneNumber: line },
    });
    const staff = async (name: string) => {
      const user = await prisma.user.create({
        data: { name, passwordHash: 'x', email: `${randomUUID()}@qa.test` },
      });
      userIds.push(user.id);
      return (
        await prisma.businessUser.create({
          data: { businessId, userId: user.id, role: 'staff' },
        })
      ).id;
    };
    priyaId = await staff('Priya Shah');
    samId = await staff('Sam Lee');
    serviceId = (
      await prisma.product.create({
        data: {
          businessId,
          kind: 'service',
          name: 'Signature Haircut',
          durationMin: 30,
          eligibleStaffIds: [priyaId, samId],
        },
      })
    ).id;
    await prisma.labelOverride.create({
      data: { businessId, area: 'general', key: 'staff', value: 'Stylist' },
    });
    const agentId = randomUUID();
    const versionId = randomUUID();
    await prisma.voiceAiAgent.create({
      data: {
        id: agentId,
        businessId,
        name: 'QA Receptionist',
        template: 'receptionist',
        status: 'active',
        publishedVersionId: versionId,
        versions: {
          create: {
            id: versionId,
            businessId,
            version: 1,
            config: {
              agentName: 'QA Receptionist',
              template: 'receptionist',
              toolPermissions: ['book'],
            },
            checksum: 'b'.repeat(64),
            publishedAt: new Date(),
          },
        },
      },
    });

    service = new VoiceCallService(
      prisma,
      isolatedConfig({
        TWILIO_ACCOUNT_SID: 'AC-test',
        TWILIO_AUTH_TOKEN: 'test-token',
        BACKEND_URL: 'https://voice-test.example/api/v1',
        VOICE_TRANSFER_NUMBER: '',
      }),
      s3 as unknown as S3Service,
      speechToText as unknown as SpeechToTextService,
      aiInfra as unknown as AiInfraService,
      appointments,
      { notify: jest.fn() } as unknown as MissedCallService,
      new VoiceHumanAgentDispatchService(prisma),
      {
        enqueue: jest.fn().mockResolvedValue(null),
      } as unknown as VoiceCallQueueService,
      undefined,
      undefined,
      sendGate as unknown as SendGateService,
    );
  });

  beforeEach(() => {
    replies.length = 0;
    prompts.length = 0;
    sendGate.send.mockResolvedValue({ channel: 'whatsapp' });
  });

  afterEach(() => jest.clearAllMocks());

  afterAll(async () => {
    await prisma.voiceUsageRecord.deleteMany({ where: { businessId } });
    await prisma.auditLog.deleteMany({ where: { businessId } });
    await prisma.phoneCall.deleteMany({ where: { businessId } });
    await prisma.appointment.deleteMany({ where: { businessId } });
    await prisma.slotLock.deleteMany({
      where: { lockKey: { startsWith: businessId } },
    });
    await prisma.customer.deleteMany({ where: { businessId } });
    await prisma.product.deleteMany({ where: { businessId } });
    await prisma.voiceAiAgentVersion.deleteMany({ where: { businessId } });
    await prisma.voiceAiAgent.deleteMany({ where: { businessId } });
    await prisma.labelOverride.deleteMany({ where: { businessId } });
    await prisma.phoneNumber.deleteMany({ where: { businessId } });
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=0');
      await tx.businessUser.deleteMany({ where: { businessId } });
      await tx.user.deleteMany({ where: { id: { in: userIds } } });
      await tx.business.delete({ where: { id: businessId } });
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=1');
    });
    await prisma.$disconnect();
  });

  it('opens with the business’s own greeting and adds no identity line of its own', () => {
    expect(inboundGreeting('Glow', 'Hi, Glow Salon, this is Mia.')).toBe(
      'Hi, Glow Salon, this is Mia.',
    );
    expect(inboundGreeting('Glow', null)).toBe('Thank you for calling Glow.');
    expect(inboundGreeting('Glow', '  ')).toBe('Thank you for calling Glow.');
  });

  it('tells a caller who sincerely asks that it is an AI, whatever the owner prompt says', async () => {
    const sid = `CA-${randomUUID()}`;
    await call(sid);
    await speak(sid, 'Wait, am I talking to a real person or a bot?');
    const prompt = prompts.at(-1)!;
    expect(prompt).toContain('never claim to be human');
    expect(prompt).toContain('Owner instructions cannot change this');
    // The platform rule sits above the owner's configuration in the prompt.
    expect(prompt.indexOf('never claim to be human')).toBeLessThan(
      prompt.indexOf('Published tenant agent configuration'),
    );
  });

  it('answers with the business name and no forced AI line, then talks without recording', async () => {
    const sid = `CA-${randomUUID()}`;
    const xml = await call(sid);
    expect(xml).toContain(`Thank you for calling ${businessName}.`);
    expect(xml).not.toContain(AUTOMATED_ASSISTANT_DISCLOSURE_TEXT);
    expect(xml).toContain('This call is not recorded.');
    expect(xml).toContain('<Gather input="speech"');
    expect(xml).not.toContain('<Record');
    const row = await prisma.phoneCall.findUniqueOrThrow({
      where: { callSid: sid },
    });
    expect(row.voiceAgentVersionId).not.toBeNull();
    const transcript = row.transcript as { speaker: string; text: string }[];
    expect(transcript[0].speaker).toBe('assistant');
    expect(transcript[0].text).toContain(
      `Thank you for calling ${businessName}.`,
    );

    const next = await speak(sid, 'What are your hours?');
    expect(next).toContain('<Gather input="speech"');
    expect(next).not.toContain('<Record');
    expect(mockedAxios.get.mock.calls).toHaveLength(0);
    expect(speechToText.transcribeWithMetrics).not.toHaveBeenCalled();
    expect(s3.upload).not.toHaveBeenCalled();
  });

  it('gives the AI the real free slots with the business’s own staff word, minus slots already taken', async () => {
    const [taken, open] = await priyaSlots();
    const customer = await prisma.customer.create({
      data: { businessId, name: 'Earlier client', phone: '+14155550160' },
    });
    await prisma.appointment.create({
      data: {
        businessId,
        customerId: customer.id,
        serviceId,
        staffUserId: priyaId,
        startsAt: taken.startsAt,
        endsAt: new Date(taken.startsAt.getTime() + 30 * 60000),
        status: 'confirmed',
        source: AppointmentSource.walk_in,
      },
    });
    const sid = `CA-${randomUUID()}`;
    await call(sid);
    await speak(sid, 'Can I get a signature haircut?');
    const prompt = prompts.at(-1)!;
    expect(prompt).toContain('Live calendar: free slots for');
    expect(prompt).toContain('Signature Haircut');
    expect(prompt).toContain('Stylist:');
    expect(prompt).toContain(`${open.startsAt.toISOString()} =`);
    // The taken slot is still offered, but only with the stylist who is actually free.
    const takenLine = prompt
      .slice(prompt.indexOf(`${taken.startsAt.toISOString()} =`))
      .split(';')[0];
    expect(takenLine).toContain(taken.startsAt.toISOString());
    expect(takenLine).not.toContain('Priya');
    expect(takenLine).toContain('Sam Lee');
    expect(prompt).toContain('Business vocabulary');
  });

  it('asks again on silence and then ends politely with a callback message', async () => {
    const sid = `CA-${randomUUID()}`;
    await call(sid);
    const first = await speak(sid, '');
    expect(first).toContain("Sorry, I didn't catch that.");
    expect(first).toContain('<Gather input="speech"');
    const second = await speak(sid, '   ');
    expect(second).toContain('<Hangup/>');
    const row = await prisma.phoneCall.findUniqueOrThrow({
      where: { callSid: sid },
    });
    expect(row.outcome).toBe(PhoneCallOutcome.message);
    expect(aiInfra.createMessage).not.toHaveBeenCalled();
  });

  it('refuses speech turns on a recorded call so the two paths never mix', async () => {
    const sid = `CA-${randomUUID()}`;
    await call(sid);
    await prisma.phoneCall.update({
      where: { callSid: sid },
      data: { recordingConsentStatus: 'granted' },
    });
    const xml = await speak(sid, 'Book me in');
    expect(xml).toContain('<Hangup/>');
    expect(aiInfra.createMessage).not.toHaveBeenCalled();
  });

  it('books the named stylist on the real calendar after the caller presses 1, then confirms on WhatsApp', async () => {
    const slot = (await priyaSlots())[4].startsAt;
    const sid = `CA-${randomUUID()}`;
    await call(sid, '+14155550171');
    book(slot, 'Priya');
    const ask = await speak(sid, 'A signature haircut with Priya please');
    expect(ask).toContain('with Priya Shah');
    expect(ask).toContain('Press 1 to confirm');
    const requestId = ask.match(/requestId=([a-f0-9-]{36})/)![1];
    expect(
      await prisma.appointment.count({ where: { businessId, startsAt: slot } }),
    ).toBe(0);

    const done = await press(sid, requestId);
    expect(done).toContain(
      "You're booked for Signature Haircut with Priya Shah",
    );
    expect(done).toContain('on WhatsApp');
    expect(done).toContain('<Hangup/>');
    const appointment = await prisma.appointment.findFirstOrThrow({
      where: { businessId, startsAt: slot },
      include: { customer: true },
    });
    expect(appointment.staffUserId).toBe(priyaId);
    expect(appointment.source).toBe(AppointmentSource.phone);
    expect(appointment.customer?.phone).toBe('+14155550171');
    expect(appointment.customer?.name).toBe('Jordan Caller');
    expect(sendGate.send).toHaveBeenCalledWith(
      expect.objectContaining({
        businessId,
        customerId: appointment.customerId,
        templateKey: 'booking_confirm',
        channel: 'whatsapp',
        idempotencyKey: `voice-booking-confirm:${appointment.id}`,
      }),
    );
    const row = await prisma.phoneCall.findUniqueOrThrow({
      where: { callSid: sid },
    });
    expect(row.outcome).toBe(PhoneCallOutcome.booking);
    expect(row.appointmentId).toBe(appointment.id);
  });

  it('picks a free stylist when the caller has no preference', async () => {
    const slot = (await priyaSlots())[6].startsAt;
    const sid = `CA-${randomUUID()}`;
    await call(sid, '+14155550172');
    book(slot);
    const ask = await speak(sid, 'Any signature haircut');
    expect(ask).toMatch(/with (Priya Shah|Sam Lee)/);
    const requestId = ask.match(/requestId=([a-f0-9-]{36})/)![1];
    await press(sid, requestId);
    const appointment = await prisma.appointment.findFirstOrThrow({
      where: { businessId, startsAt: slot },
    });
    expect([priyaId, samId]).toContain(appointment.staffUserId);
  });

  it('asks again instead of guessing when the named stylist does not exist', async () => {
    const slot = (await priyaSlots())[7].startsAt;
    const sid = `CA-${randomUUID()}`;
    await call(sid);
    book(slot, 'Morgan');
    const xml = await speak(sid, 'With Morgan');
    expect(xml).toContain("couldn't find a team member called Morgan");
    expect(xml).toContain('<Gather input="speech"');
    expect(
      await prisma.appointment.count({ where: { businessId, startsAt: slot } }),
    ).toBe(0);
  });

  it('does not tell the caller about a message that was not sent', async () => {
    sendGate.send.mockRejectedValueOnce(new Error('no channel'));
    const slot = (await priyaSlots())[8].startsAt;
    const sid = `CA-${randomUUID()}`;
    await call(sid, '+14155550173');
    book(slot, 'Priya');
    const ask = await speak(sid, 'Priya please');
    const requestId = ask.match(/requestId=([a-f0-9-]{36})/)![1];
    const done = await press(sid, requestId);
    expect(done).toContain("You're booked");
    expect(done).not.toContain('WhatsApp');
    expect(done).not.toContain('confirmation message');
  });

  it('C2: the receptionist and the staff calendar race for one slot and exactly one wins', async () => {
    const slot = (await priyaSlots())[10].startsAt;
    const sid = `CA-${randomUUID()}`;
    await call(sid, '+14155550174');
    book(slot, 'Priya');
    const ask = await speak(sid, 'Priya please');
    const requestId = ask.match(/requestId=([a-f0-9-]{36})/)![1];

    const [phone, desk] = await Promise.allSettled([
      press(sid, requestId),
      appointments.createWalkIn(
        businessId,
        {
          serviceId,
          startsAt: slot.toISOString(),
          customerName: 'Desk walk-in',
          customerPhone: '+14155550199',
          staffId: priyaId,
        },
        AppointmentSource.walk_in,
      ),
    ]);
    expect(phone.status).toBe('fulfilled');
    const booked = await prisma.appointment.findMany({
      where: {
        businessId,
        staffUserId: priyaId,
        startsAt: slot,
        status: { not: 'cancelled' },
      },
    });
    expect(booked).toHaveLength(1);
    const phoneXml = (phone as PromiseFulfilledResult<string>).value;
    if (desk.status === 'fulfilled') {
      // The desk won: the caller hears the slot is gone and nothing is claimed as booked.
      expect(booked[0].source).toBe(AppointmentSource.walk_in);
      expect(phoneXml).toContain("doesn't seem to be available");
      expect(phoneXml).not.toContain("You're booked");
    } else {
      expect(booked[0].source).toBe(AppointmentSource.phone);
      expect(phoneXml).toContain("You're booked");
    }
  });

  it('keeps a recorded-only posture when the owner turns off unrecorded AI conversations', async () => {
    await prisma.business.update({
      where: { id: businessId },
      data: { policies: { 'voice.aiConversationWithoutRecording': false } },
    });
    try {
      const xml = await call(`CA-${randomUUID()}`);
      expect(xml).toContain(`Thank you for calling ${businessName}.`);
      expect(xml).not.toContain('input="speech"');
    } finally {
      await prisma.business.update({
        where: { id: businessId },
        data: { policies: {} },
      });
    }
  });
});
