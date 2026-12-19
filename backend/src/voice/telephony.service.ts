import { HttpStatus, Injectable, Logger, Optional } from '@nestjs/common';
import { MetersService } from '../usage/meters.service';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { AppException } from '../common/filters/app.exception';
import { VOICE_ERROR_CODES } from './voice.constants';
import {
  TELNYX_API_BASE,
  TELNYX_SID_PREFIX,
  telephonyProvider,
} from '../common/telephony/telephony-provider';

interface AvailableNumbersResponse {
  available_phone_numbers: { phone_number: string }[];
}

interface IncomingNumberResponse {
  sid: string;
  phone_number: string;
}

interface TelnyxAvailableNumbersResponse {
  data: { phone_number: string }[];
}

interface TelnyxNumberOrderResponse {
  data: { id: string; phone_numbers: { phone_number: string }[] };
}

/**
 * Telephony provider integration (UPD-BE-056) — real Twilio Voice number provisioning. Reuses the
 * same `TWILIO_ACCOUNT_SID`/`TWILIO_AUTH_TOKEN` already configured for SMS (`sms.service.ts`); no
 * new OAuth app, just the Voice half of the same account. Same disclosed-placeholder pattern as
 * every other external credential in this app when unconfigured.
 */
@Injectable()
export class TelephonyService {
  private readonly logger = new Logger(TelephonyService.name);

  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly config: ConfigService,
    /** Usage & Limits: numbers are bought capacity; refused on trial (spec TR-03). */
    @Optional() private readonly meters?: MetersService,
  ) {}

  async provisionNumber(businessId: string) {
    const existing = await this.tenantPrisma.client.phoneNumber.findUnique({
      where: { businessId },
    });
    if (existing) {
      throw new AppException(
        VOICE_ERROR_CODES.NUMBER_ALREADY_PROVISIONED,
        'This business already has a provisioned phone number',
        HttpStatus.CONFLICT,
      );
    }
    // Checked before Twilio is called, so a refused number is never bought.
    await this.meters?.assertCapacity(businessId, 'phone_numbers_local');

    if (telephonyProvider(this.config) === 'telnyx') {
      return this.provisionViaTelnyx(businessId);
    }

    const accountSid = this.config.get<string>('TWILIO_ACCOUNT_SID');
    const authToken = this.config.get<string>('TWILIO_AUTH_TOKEN');
    if (!accountSid || !authToken) {
      throw new AppException(
        VOICE_ERROR_CODES.PROVIDER_NOT_CONFIGURED,
        'Voice calling is not configured yet — contact support to enable it.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    const auth = { username: accountSid, password: authToken };

    const available = await axios.get<AvailableNumbersResponse>(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/AvailablePhoneNumbers/US/Local.json`,
      { auth, params: { VoiceEnabled: true, Limit: 1 } },
    );
    const candidate = available.data.available_phone_numbers[0];
    if (!candidate) {
      throw new AppException(
        VOICE_ERROR_CODES.NO_NUMBERS_AVAILABLE,
        'No phone numbers are currently available to provision — please try again shortly.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const backendUrl = this.config.get<string>('BACKEND_URL') ?? '';
    const purchased = await axios.post<IncomingNumberResponse>(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/IncomingPhoneNumbers.json`,
      new URLSearchParams({
        PhoneNumber: candidate.phone_number,
        VoiceUrl: `${backendUrl}/voice/webhook/incoming`,
        VoiceMethod: 'POST',
        StatusCallback: `${backendUrl}/voice/webhook/status`,
        StatusCallbackMethod: 'POST',
      }),
      { auth },
    );

    const phoneNumber = await this.tenantPrisma.client.phoneNumber.create({
      data: {
        businessId,
        twilioSid: purchased.data.sid,
        phoneNumber: purchased.data.phone_number,
      },
    });

    this.logger.log(
      `Provisioned voice number ${phoneNumber.phoneNumber} for business ${businessId}`,
    );
    return phoneNumber;
  }

  /**
   * Telnyx: search one US local number with voice + SMS, then order it onto the configured Voice
   * API application and messaging profile so calls and texts reach Noxtill. The order id is kept
   * in `twilioSid` with a `telnyx:` prefix so nothing mistakes it for a Twilio SID.
   */
  private async provisionViaTelnyx(businessId: string) {
    const apiKey = this.config.get<string>('TELNYX_API_KEY');
    const connectionId = this.config.get<string>('TELNYX_CONNECTION_ID');
    const messagingProfileId = this.config.get<string>(
      'TELNYX_MESSAGING_PROFILE_ID',
    );
    if (!apiKey || !connectionId || !messagingProfileId) {
      throw new AppException(
        VOICE_ERROR_CODES.PROVIDER_NOT_CONFIGURED,
        'Voice calling is not configured yet — contact support to enable it.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    const headers = { Authorization: `Bearer ${apiKey}` };

    const available = await axios.get<TelnyxAvailableNumbersResponse>(
      `${TELNYX_API_BASE}/available_phone_numbers`,
      {
        headers,
        params: {
          'filter[country_code]': 'US',
          'filter[phone_number_type]': 'local',
          'filter[features][0]': 'voice',
          'filter[features][1]': 'sms',
          'filter[limit]': 1,
        },
      },
    );
    const candidate = available.data.data[0];
    if (!candidate) {
      throw new AppException(
        VOICE_ERROR_CODES.NO_NUMBERS_AVAILABLE,
        'No phone numbers are currently available to provision — please try again shortly.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const order = await axios.post<TelnyxNumberOrderResponse>(
      `${TELNYX_API_BASE}/number_orders`,
      {
        phone_numbers: [{ phone_number: candidate.phone_number }],
        connection_id: connectionId,
        messaging_profile_id: messagingProfileId,
        customer_reference: businessId,
      },
      { headers },
    );

    const phoneNumber = await this.tenantPrisma.client.phoneNumber.create({
      data: {
        businessId,
        twilioSid: `${TELNYX_SID_PREFIX}${order.data.data.id}`,
        phoneNumber:
          order.data.data.phone_numbers[0]?.phone_number ??
          candidate.phone_number,
      },
    });

    this.logger.log(
      `Ordered Telnyx number ${phoneNumber.phoneNumber} for business ${businessId}`,
    );
    return phoneNumber;
  }

  getNumber(businessId: string) {
    return this.tenantPrisma.client.phoneNumber.findUnique({
      where: { businessId },
    });
  }
}
