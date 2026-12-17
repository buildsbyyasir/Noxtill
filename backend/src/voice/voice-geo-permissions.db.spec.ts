import { randomUUID } from 'crypto';
import { ClsService } from 'nestjs-cls';
import { PrismaService } from '../prisma/prisma.service';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { CLS_KEY_BUSINESS_ID } from '../common/tenancy/tenant.constants';
import { S3Service } from '../common/storage/s3.service';
import { SpeechToTextService } from '../ai/speech-to-text.service';
import { AiInfraService } from '../ai/ai-infra.service';
import { AppointmentsService } from '../bookings/appointments.service';
import { MissedCallService } from './missed-call.service';
import { VoiceCallService, cappedRetentionDays } from './voice-call.service';
import { VoiceHumanAgentDispatchService } from './voice-human-agent-dispatch.service';
import { VoiceCallQueueService } from './voice-call-queue.service';
import { VoiceSettingsService } from './voice-settings.service';
import { VoiceRoutingRulesService } from './voice-routing-rules.service';
import { MetersService } from '../usage/meters.service';
import { METRICS } from '../usage/usage.constants';
import {
  dialDestinationRefusal,
  homeTelephonyOf,
} from './voice-geo-permissions.util';
import { isolatedConfig } from '../common/testing/isolated-config';

class GeoCls {
  businessId = '';
  get(key: string) {
    return key === CLS_KEY_BUSINESS_ID ? this.businessId : undefined;
  }
}

const US_HOME = homeTelephonyOf('+14155550100', 'US');
const LONDON = '+442071838750';
const JAMAICA = '+18764445555';
const US_PREMIUM = '+19005551234';

/**
 * S2.2 / gates 19 and 26: recordings only where the plan keeps them, never longer than the plan,
 * and calls forwarded only inside the business's own country until an owner opens international.
 */
describe('Call recording plan limits and telephony geo-permissions (real MySQL)', () => {
  it('keeps transfers in the home country and never dials premium-rate numbers', () => {
    expect(dialDestinationRefusal('+14155550199', US_HOME, false)).toBeNull();
    expect(dialDestinationRefusal(LONDON, US_HOME, false)).toBe(
      'international_closed',
    );
    // Caribbean numbers share +1 but are international: the classic toll-fraud route.
    expect(dialDestinationRefusal(JAMAICA, US_HOME, false)).toBe(
      'international_closed',
    );
    expect(dialDestinationRefusal(US_PREMIUM, US_HOME, false)).toBe(
      'premium_rate',
    );
    expect(dialDestinationRefusal(US_PREMIUM, US_HOME, true)).toBe(
      'premium_rate',
    );
    expect(dialDestinationRefusal(LONDON, US_HOME, true)).toBeNull();
    expect(dialDestinationRefusal('12', US_HOME, true)).toBe('invalid_number');
    expect(
      dialDestinationRefusal(LONDON, homeTelephonyOf(null, null), false),
    ).toBe('home_country_unknown');
    // A 555 test line still knows it dials from +1.
    const testHome = homeTelephonyOf('+15550001111', null);
    expect(dialDestinationRefusal('+15550002222', testHome, false)).toBeNull();
    expect(dialDestinationRefusal('+14155550199', testHome, false)).toBeNull();
    expect(dialDestinationRefusal(JAMAICA, testHome, false)).toBe(
      'international_closed',
    );
    expect(dialDestinationRefusal(LONDON, testHome, false)).toBe(
      'international_closed',
    );
  });

  it('never keeps a recording longer than the plan allows', () => {
    expect(cappedRetentionDays(365, 60)).toBe(60);
    expect(cappedRetentionDays(30, 90)).toBe(30);
    expect(cappedRetentionDays(90, null)).toBe(90);
    expect(cappedRetentionDays(90, 0)).toBe(0);
  });

  describe('against the database', () => {
    const prisma = new PrismaService();
    const cls = new GeoCls();
    const tenant = new TenantPrismaService(
      prisma,
      cls as unknown as ClsService,
    );
    const settings = new VoiceSettingsService(tenant);
    const rules = new VoiceRoutingRulesService(tenant);
    const replies: string[] = [];
    const aiInfra = {
      createMessage: jest.fn(() =>
        Promise.resolve({
          content: [{ type: 'text', text: replies.shift() ?? '{}' }],
        }),
      ),
    };
    let recordingDays: number | null = 0;
    const meters = {
      admitAiCall: jest.fn(() =>
        Promise.resolve({ admitted: true, holdId: null }),
      ),
      planLimit: jest.fn((_b: string, metric: string) =>
        Promise.resolve({
          limit: metric === METRICS.CALL_RECORDING_DAYS ? recordingDays : null,
        }),
      ),
    };
    let service: VoiceCallService;
    let businessId: string;
    const line = `+1415${Math.floor(2000000 + Math.random() * 7999999)}`;

    beforeAll(async () => {
      await prisma.$connect();
      businessId = (
        await prisma.business.create({
          data: {
            name: 'QA Geo Salon',
            slug: `qa-geo-${randomUUID()}`,
            timezone: 'UTC',
            country: 'US',
          },
        })
      ).id;
      cls.businessId = businessId;
      await prisma.phoneNumber.create({
        data: {
          businessId,
          twilioSid: `PN-${randomUUID()}`,
          phoneNumber: line,
        },
      });
      await prisma.voiceCompliancePolicyPack.create({
        data: {
          businessId,
          countryCode: 'US',
          purpose: 'inbound_recording',
          callerType: 'ai_voice',
          versions: {
            create: {
              businessId,
              version: 1,
              aiDisclosureText: 'You are speaking with an automated assistant.',
              recordingAllowed: true,
              recordingNoticeText:
                'This call may be recorded. Press 1 to agree.',
              recordingRetentionDays: 365,
              status: 'published',
              publishedAt: new Date(),
            },
          },
        },
      });
      const agentId = randomUUID();
      const versionId = randomUUID();
      await prisma.voiceAiAgent.create({
        data: {
          id: agentId,
          businessId,
          name: 'QA Geo Receptionist',
          template: 'receptionist',
          status: 'active',
          publishedVersionId: versionId,
          versions: {
            create: {
              id: versionId,
              businessId,
              version: 1,
              config: {
                agentName: 'QA Geo Receptionist',
                template: 'receptionist',
                toolPermissions: ['transfer'],
              },
              checksum: 'c'.repeat(64),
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
        {} as unknown as S3Service,
        {} as unknown as SpeechToTextService,
        aiInfra as unknown as AiInfraService,
        {} as unknown as AppointmentsService,
        { notify: jest.fn() } as unknown as MissedCallService,
        new VoiceHumanAgentDispatchService(prisma),
        {
          enqueue: jest.fn().mockResolvedValue(null),
        } as unknown as VoiceCallQueueService,
        undefined,
        meters as unknown as MetersService,
      );
    });

    afterAll(async () => {
      await prisma.auditLog.deleteMany({ where: { businessId } });
      await prisma.phoneCall.deleteMany({ where: { businessId } });
      await prisma.voiceRoutingRule.deleteMany({ where: { businessId } });
      await prisma.voiceSettings.deleteMany({ where: { businessId } });
      await prisma.voiceCompliancePolicyVersion.deleteMany({
        where: { businessId },
      });
      await prisma.voiceCompliancePolicyPack.deleteMany({
        where: { businessId },
      });
      await prisma.voiceAiAgentVersion.deleteMany({ where: { businessId } });
      await prisma.voiceAiAgent.deleteMany({ where: { businessId } });
      await prisma.phoneNumber.deleteMany({ where: { businessId } });
      await prisma.business.delete({ where: { id: businessId } });
      await prisma.$disconnect();
    });

    it('a plan that keeps no recordings never asks the caller to be recorded', async () => {
      recordingDays = 0;
      const sid = `CA-${randomUUID()}`;
      const xml = await service.handleIncoming(sid, '+14155550170', line);
      expect(xml).not.toContain('Press 1 to agree');
      expect(xml).not.toContain('<Record');
      const row = await prisma.phoneCall.findUniqueOrThrow({
        where: { callSid: sid },
      });
      expect(row.recordingConsentStatus).not.toBe('pending');
      expect(row.recordingRetentionDays).toBe(0);
    });

    it('a recording plan asks every party for consent and keeps the recording only as long as the plan', async () => {
      recordingDays = 60;
      const sid = `CA-${randomUUID()}`;
      const xml = await service.handleIncoming(sid, '+14155550171', line);
      expect(xml).toContain('Press 1 to agree');
      const row = await prisma.phoneCall.findUniqueOrThrow({
        where: { callSid: sid },
      });
      expect(row.recordingConsentStatus).toBe('pending');
      expect(row.recordingRetentionDays).toBe(60);
    });

    it('refuses to save a transfer number abroad until an owner opens international transfers', async () => {
      await expect(
        settings.update(businessId, { transferNumber: LONDON }),
      ).rejects.toThrow(/outside your country/);
      await expect(
        settings.update(businessId, { transferNumber: US_PREMIUM }),
      ).rejects.toThrow(/premium-rate/);
      await expect(
        rules.create(businessId, {
          name: 'Overseas desk',
          triggerKind: 'always',
          action: 'transfer',
          transferNumber: JAMAICA,
        } as never),
      ).rejects.toThrow(/outside your country/);
      await expect(
        settings.update(businessId, { transferNumber: '+14155550199' }),
      ).resolves.toMatchObject({ transferNumber: '+14155550199' });

      await prisma.business.update({
        where: { id: businessId },
        data: { policies: { 'voice.allowInternationalTransfers': true } },
      });
      await expect(
        settings.update(businessId, { transferNumber: LONDON }),
      ).resolves.toMatchObject({ transferNumber: LONDON });
      await prisma.business.update({
        where: { id: businessId },
        data: { policies: {} },
      });
    });

    it('does not dial a foreign number that was saved before the guard, and logs the refusal', async () => {
      recordingDays = 0;
      await prisma.voiceSettings.upsert({
        where: { businessId },
        create: { businessId, transferNumber: LONDON },
        update: { transferNumber: LONDON },
      });
      const sid = `CA-${randomUUID()}`;
      await service.handleIncoming(sid, '+14155550172', line);
      replies.push(
        JSON.stringify({
          reply: 'Let me put you through to the team.',
          intent: 'transfer',
        }),
      );
      const xml = await service.handleSpeechTurn(
        sid,
        'Can I speak to a person?',
      );
      expect(xml).not.toContain(LONDON);
      expect(xml).not.toContain('<Dial');
      const audit = await prisma.auditLog.findFirst({
        where: { businessId, action: 'voice.transfer_destination_refused' },
      });
      expect(audit?.after).toMatchObject({ reason: 'international_closed' });
    });
  });
});
