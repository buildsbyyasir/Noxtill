import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import {
  ChannelSendParams,
  ChannelSendResult,
  ChannelSender,
} from './channel-sender.interface';
import {
  TELNYX_API_BASE,
  telephonyProvider,
} from '../../common/telephony/telephony-provider';

/**
 * SMS adapter (BE-017). Implements the same ChannelSender contract as
 * WhatsApp/Email so the send gate can pick any of the three interchangeably.
 * Sends through Twilio by default, or Telnyx when `TELEPHONY_PROVIDER=telnyx`.
 */
@Injectable()
export class SmsService implements ChannelSender {
  private readonly logger = new Logger(SmsService.name);

  constructor(private readonly config: ConfigService) {}

  async send(params: ChannelSendParams): Promise<ChannelSendResult> {
    if (telephonyProvider(this.config) === 'telnyx') {
      return this.sendViaTelnyx(params);
    }
    const accountSid = this.config.get<string>('TWILIO_ACCOUNT_SID');
    const authToken = this.config.get<string>('TWILIO_AUTH_TOKEN');
    const fromNumber = this.config.get<string>('TWILIO_FROM_NUMBER');

    const response = await axios.post<{ sid: string }>(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
      new URLSearchParams({
        To: params.to,
        From: fromNumber ?? '',
        Body: params.text,
      }),
      { auth: { username: accountSid ?? '', password: authToken ?? '' } },
    );

    this.logger.debug(`SMS sent, provider_ref=${response.data.sid}`);
    return { providerRef: response.data.sid };
  }

  /** Telnyx Messaging API v2. `from` or a messaging profile (number pool) must be configured. */
  private async sendViaTelnyx(
    params: ChannelSendParams,
  ): Promise<ChannelSendResult> {
    const apiKey = this.config.get<string>('TELNYX_API_KEY');
    const from = this.config.get<string>('TELNYX_FROM_NUMBER');
    const messagingProfileId = this.config.get<string>(
      'TELNYX_MESSAGING_PROFILE_ID',
    );
    if (!apiKey || (!from && !messagingProfileId)) {
      throw new Error(
        'Telnyx SMS is not configured: set TELNYX_API_KEY and TELNYX_FROM_NUMBER or TELNYX_MESSAGING_PROFILE_ID',
      );
    }
    const body: Record<string, string> = { to: params.to, text: params.text };
    if (from) body.from = from;
    if (messagingProfileId) body.messaging_profile_id = messagingProfileId;

    const response = await axios.post<{ data: { id: string } }>(
      `${TELNYX_API_BASE}/messages`,
      body,
      { headers: { Authorization: `Bearer ${apiKey}` } },
    );

    this.logger.debug(
      `SMS sent via Telnyx, provider_ref=${response.data.data.id}`,
    );
    return { providerRef: response.data.data.id };
  }
}
