import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { Connector, OAuthTokens } from '../connector.interface';
import { IntegrationProvider } from '@prisma/client';

/** WhatsApp Business Platform connection established through Meta Embedded Signup v4. */
@Injectable()
export class WhatsAppConnector implements Connector {
  readonly provider = IntegrationProvider.whatsapp;

  constructor(private readonly config: ConfigService) {}

  authUrl(): null {
    return null;
  }

  private version(): string {
    return (
      this.config.get<string>('META_GRAPH_API_VERSION') ??
      this.config.get<string>('META_WA_API_VERSION') ??
      'v27.0'
    );
  }

  // eslint-disable-next-line @typescript-eslint/require-await -- always refuses; Embedded Signup is the only way in
  async handleCallback(
    _code: string,
    _rawQuery: Record<string, string> = {},
  ): Promise<OAuthTokens> {
    throw new Error(
      'WhatsApp connects through Embedded Signup. Do not paste access tokens or phone number IDs.',
    );
  }

  /** A permanent system-user token does not expire. */
  // eslint-disable-next-line @typescript-eslint/require-await -- nothing to renew
  async refreshToken(tokens: OAuthTokens): Promise<OAuthTokens> {
    return tokens;
  }

  async sync(tokens: OAuthTokens): Promise<unknown> {
    const phoneNumberId = tokens.providerMeta?.phoneNumberId as
      string | undefined;
    if (!phoneNumberId) return { connected: false };
    const response = await axios.get(
      `https://graph.facebook.com/${this.version()}/${phoneNumberId}`,
      {
        params: { fields: 'display_phone_number,verified_name,quality_rating' },
        headers: { Authorization: `Bearer ${tokens.accessToken}` },
      },
    );
    return response.data;
  }

  async disconnect(tokens?: OAuthTokens): Promise<void> {
    const wabaId = tokens?.providerMeta?.wabaId as string | undefined;
    if (!wabaId || !tokens?.accessToken) return;
    await axios.delete(
      `https://graph.facebook.com/${this.version()}/${wabaId}/subscribed_apps`,
      {
        headers: { Authorization: `Bearer ${tokens.accessToken}` },
        timeout: 15_000,
      },
    );
  }
}
