import { Injectable } from '@nestjs/common';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { UpdateVoiceSettingsDto } from './dto/update-voice-settings.dto';
import {
  allowInternationalTransfers,
  assertDialDestination,
  homeTelephonyOf,
} from './voice-geo-permissions.util';

const DEFAULTS = {
  voiceId: null,
  responseTimeoutSeconds: 5,
  queueHoldMessage: null,
  customIntents: [],
  transferNumber: null,
  shareCatalog: true,
  shareOrderStatus: false,
  shareCreditBalance: false,
};

/**
 * Receptionist Settings (UPD-FE-051e depth fix) — one row per business, upsert-on-write (same
 * pattern as `CompetitiveSettingsService`/`SocialSettingsService`). Every field here is read by
 * `VoiceCallService` on the next real call — there is no separate "apply" step.
 */
@Injectable()
export class VoiceSettingsService {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  async get(businessId: string) {
    const existing = await this.tenantPrisma.client.voiceSettings.findUnique({
      where: { businessId },
    });
    return existing ?? { businessId, id: null, ...DEFAULTS };
  }

  async update(businessId: string, dto: UpdateVoiceSettingsDto) {
    await this.assertTransferDestination(businessId, dto.transferNumber);
    return this.tenantPrisma.client.voiceSettings.upsert({
      where: { businessId },
      create: { businessId, ...DEFAULTS, ...dto },
      update: { ...dto },
    });
  }

  /** Gate 26: a saved forwarding number must be in the business's own country unless opened. */
  private async assertTransferDestination(
    businessId: string,
    destination: string | null | undefined,
  ): Promise<void> {
    if (!destination) return;
    const [business, line] = await Promise.all([
      this.tenantPrisma.client.business.findUnique({
        where: { id: businessId },
        select: { country: true, policies: true },
      }),
      this.tenantPrisma.client.phoneNumber.findUnique({
        where: { businessId },
        select: { phoneNumber: true },
      }),
    ]);
    assertDialDestination(
      destination,
      homeTelephonyOf(line?.phoneNumber, business?.country),
      allowInternationalTransfers(business ?? {}),
    );
  }
}
