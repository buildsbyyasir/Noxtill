import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { inboxReplyToAddress } from '../../unified-inbox/inbox.constants';
import {
  ChannelSendParams,
  ChannelSendResult,
  ChannelSender,
} from './channel-sender.interface';

function humanize(templateKey: string): string {
  return templateKey
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/** Resend email adapter (BE-017) — SES is a drop-in alternative behind the same ChannelSender contract. */
@Injectable()
export class EmailService implements ChannelSender {
  private readonly logger = new Logger(EmailService.name);

  constructor(private readonly config: ConfigService) {}

  async send(params: ChannelSendParams): Promise<ChannelSendResult> {
    const apiKey = this.config.get<string>('EMAIL_PROVIDER_KEY');
    const fromAddress = this.config.get<string>('EMAIL_FROM_ADDRESS');
    const inboundDomain = this.config.get<string>('EMAIL_INBOUND_DOMAIN');

    const response = await axios.post<{ id: string }>(
      'https://api.resend.com/emails',
      {
        from: fromAddress,
        to: params.to,
        subject: humanize(params.templateKey),
        text: params.text,
        // A customer's reply lands in the business's Unified Inbox (S2.1), not the platform mailbox.
        ...(inboundDomain && params.businessId
          ? { reply_to: inboxReplyToAddress(params.businessId, inboundDomain) }
          : {}),
      },
      {
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
      },
    );

    this.logger.debug(`Email sent, provider_ref=${response.data.id}`);
    return { providerRef: response.data.id };
  }
}
