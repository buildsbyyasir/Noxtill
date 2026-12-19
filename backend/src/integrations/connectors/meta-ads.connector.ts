import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import {
  CampaignStatsResult,
  CatalogProductInput,
  Connector,
  CreateCampaignParams,
  CreateCampaignResult,
  OAuthTokens,
  UpdateCampaignChanges,
} from '../connector.interface';
import { IntegrationProvider } from '@prisma/client';

const AUTHORIZE_URL = 'https://www.facebook.com/v19.0/dialog/oauth';
const TOKEN_URL = 'https://graph.facebook.com/v19.0/oauth/access_token';
const GRAPH = 'https://graph.facebook.com/v19.0';
const SCOPE = 'ads_management,business_management,catalog_management';

interface MetaTokenResponse {
  access_token: string;
  token_type: string;
  expires_in?: number;
}

/**
 * Meta Ads connector (BE-087) — distinct app registration from `META_WA_*` (WhatsApp Business
 * messaging, BE-016). Meta has no standard `refresh_token` grant like Google/most OAuth2
 * providers: short-lived tokens are extended via a separate `fb_exchange_token` call, which is
 * what `refreshToken()` performs here — a real quirk of this specific API, not a shortcut.
 */
@Injectable()
export class MetaAdsConnector implements Connector {
  readonly provider = IntegrationProvider.meta_ads;

  constructor(private readonly config: ConfigService) {}

  private redirectUri(): string {
    const backendUrl =
      this.config.get<string>('BACKEND_URL') ?? 'http://localhost:5000/api/v1';
    return `${backendUrl}/integrations/meta_ads/callback`;
  }

  authUrl(state: string): string {
    const params = new URLSearchParams({
      client_id:
        this.config.get<string>('META_ADS_APP_ID') ||
        this.config.get<string>('FACEBOOK_APP_ID') ||
        '',
      redirect_uri: this.redirectUri(),
      scope: SCOPE,
      state,
      response_type: 'code',
    });
    return `${AUTHORIZE_URL}?${params.toString()}`;
  }

  async handleCallback(code: string): Promise<OAuthTokens> {
    const response = await axios.get<MetaTokenResponse>(TOKEN_URL, {
      params: {
        client_id:
          this.config.get<string>('META_ADS_APP_ID') ||
          this.config.get<string>('FACEBOOK_APP_ID') ||
          '',
        client_secret:
          this.config.get<string>('META_ADS_APP_SECRET') ||
          this.config.get<string>('FACEBOOK_APP_SECRET') ||
          '',
        redirect_uri: this.redirectUri(),
        code,
      },
    });
    return this.mapTokenResponse(response.data);
  }

  /** Meta's long-lived-token exchange, not a literal `refresh_token` grant — see class doc. */
  async refreshToken(tokens: OAuthTokens): Promise<OAuthTokens> {
    const response = await axios.get<MetaTokenResponse>(TOKEN_URL, {
      params: {
        grant_type: 'fb_exchange_token',
        client_id:
          this.config.get<string>('META_ADS_APP_ID') ||
          this.config.get<string>('FACEBOOK_APP_ID') ||
          '',
        client_secret:
          this.config.get<string>('META_ADS_APP_SECRET') ||
          this.config.get<string>('FACEBOOK_APP_SECRET') ||
          '',
        fb_exchange_token: tokens.accessToken,
      },
    });
    return this.mapTokenResponse(response.data);
  }

  async sync(tokens: OAuthTokens): Promise<unknown> {
    const response = await axios.get(
      'https://graph.facebook.com/v19.0/me/adaccounts',
      {
        params: { access_token: tokens.accessToken },
      },
    );
    return response.data;
  }

  async disconnect(): Promise<void> {
    // Real revocation: DELETE https://graph.facebook.com/v19.0/me/permissions — left as a
    // documented no-op, same reasoning as GoogleOAuth2Connector.disconnect().
  }

  /** First active ad account this login can use (the one picked in Facebook Login for Business). */
  private async firstActiveAdAccountId(
    tokens: OAuthTokens,
  ): Promise<string | undefined> {
    const res = await axios.get<{
      data: { account_id: string; account_status: number }[];
    }>('https://graph.facebook.com/v19.0/me/adaccounts', {
      params: {
        access_token: tokens.accessToken,
        fields: 'account_id,account_status',
        limit: 25,
      },
    });
    const rows = res.data.data ?? [];
    return (rows.find((r) => r.account_status === 1) ?? rows[0])?.account_id;
  }

  /** `meta.adAccountId` (a real ad account id, e.g. from a prior `sync()` selection) is required — Meta campaigns always belong to one specific ad account. */
  async createCampaign(
    tokens: OAuthTokens,
    params: CreateCampaignParams,
    meta: Record<string, unknown>,
  ): Promise<CreateCampaignResult> {
    const adAccountId =
      (meta.adAccountId as string | undefined) ||
      (await this.firstActiveAdAccountId(tokens));
    if (!adAccountId) {
      throw new Error('No Meta ad account selected for this business');
    }
    const response = await axios
      .post<{ id: string }>(
        `https://graph.facebook.com/v19.0/act_${adAccountId}/campaigns`,
        {
          name: params.name,
          objective: this.mapGoalToObjective(params.goal),
          status: 'PAUSED',
          special_ad_categories: [],
          is_adset_budget_sharing_enabled: false,
          access_token: tokens.accessToken,
        },
      )
      .catch((e: unknown) => {
        const d = (
          e as {
            response?: {
              data?: { error?: { message?: string; error_user_msg?: string } };
            };
          }
        ).response?.data?.error;
        throw new Error(
          d?.error_user_msg || d?.message || (e as Error).message,
        );
      });
    return { externalId: response.data.id };
  }

  /**
   * `daily_budget` only actually moves spend when the campaign has Campaign Budget Optimization
   * enabled — this connector's own `createCampaign` doesn't request CBO, so a real budget change
   * sent here may be a no-op at Meta's end even though the call itself succeeds; status changes
   * are unconditionally real regardless.
   */
  async updateCampaign(
    tokens: OAuthTokens,
    externalId: string,
    changes: UpdateCampaignChanges,
  ): Promise<void> {
    const body: Record<string, unknown> = { access_token: tokens.accessToken };
    if (changes.status)
      body.status = changes.status === 'active' ? 'ACTIVE' : 'PAUSED';
    if (changes.dailyBudget !== undefined) {
      body.daily_budget = Math.round(changes.dailyBudget * 100); // Meta budgets are in the account currency's smallest unit
    }
    await axios.post(`https://graph.facebook.com/v19.0/${externalId}`, body);
  }

  /** Real Insights API, trailing 30 days. `results` sums every real `actions[]` value — Meta reports conversions as a list of typed actions, not one field. */
  async fetchCampaignStats(
    tokens: OAuthTokens,
    externalId: string,
  ): Promise<CampaignStatsResult> {
    const response = await axios.get<{
      data: {
        spend?: string;
        impressions?: string;
        clicks?: string;
        actions?: { action_type: string; value: string }[];
      }[];
    }>(`https://graph.facebook.com/v19.0/${externalId}/insights`, {
      params: {
        fields: 'spend,impressions,clicks,actions',
        date_preset: 'last_30d',
        access_token: tokens.accessToken,
      },
    });
    const row = response.data.data[0];
    if (!row) return { spend: 0, impressions: 0, clicks: 0, results: 0 };
    const results = (row.actions ?? []).reduce(
      (sum, a) => sum + Number(a.value || 0),
      0,
    );
    return {
      spend: Number(row.spend ?? 0),
      impressions: Number(row.impressions ?? 0),
      clicks: Number(row.clicks ?? 0),
      results,
    };
  }

  /**
   * The Meta product catalog this business sends products to: `meta.catalogId` when one was set,
   * otherwise the first catalog the connected Business owns, otherwise a new one named after the
   * business, created in that Business.
   */
  private async catalogId(
    tokens: OAuthTokens,
    meta: Record<string, unknown>,
    catalogName: string,
  ): Promise<string> {
    if (typeof meta.catalogId === 'string' && meta.catalogId)
      return meta.catalogId;
    const auth = { access_token: tokens.accessToken };
    const businesses: { id: string }[] = [];
    if (typeof meta.metaBusinessId === 'string' && meta.metaBusinessId)
      businesses.push({ id: meta.metaBusinessId });
    const adAcct =
      typeof meta.adAccountId === 'string'
        ? meta.adAccountId.replace(/^act_/, '')
        : '';
    if (adAcct) {
      const owner = await axios
        .get<{ business?: { id: string } }>(`${GRAPH}/act_${adAcct}`, {
          params: { ...auth, fields: 'business' },
        })
        .catch(() => null);
      if (owner?.data.business?.id)
        businesses.push({ id: owner.data.business.id });
    }
    const mine = await axios
      .get<{ data: { id: string }[] }>(`${GRAPH}/me/businesses`, {
        params: { ...auth, fields: 'id', limit: 25 },
      })
      .catch(() => null);
    for (const b of mine?.data.data ?? [])
      if (!businesses.some((x) => x.id === b.id)) businesses.push(b);
    if (!businesses.length) {
      throw new Error(
        'This Facebook login manages no Meta Business, so there is no catalog to send products to',
      );
    }
    for (const b of businesses) {
      for (const edge of [
        'owned_product_catalogs',
        'client_product_catalogs',
      ]) {
        const found = await axios
          .get<{ data: { id: string }[] }>(`${GRAPH}/${b.id}/${edge}`, {
            params: { ...auth, fields: 'id', limit: 1 },
          })
          .catch(() => null);
        if (found?.data.data[0]?.id) return found.data.data[0].id;
      }
    }
    let lastError: unknown;
    for (const b of businesses) {
      try {
        const created = await axios.post<{ id: string }>(
          `${GRAPH}/${b.id}/owned_product_catalogs`,
          { name: catalogName, ...auth },
        );
        return created.data.id;
      } catch (e) {
        lastError = e;
      }
    }
    throw lastError;
  }

  /**
   * Sends catalog products to the Meta catalog with the Catalog Batch API (`items_batch`, UPDATE
   * upserts by retailer id = SKU). Meta needs a picture for every item, so products without one
   * fail on their own with the reason and never block the rest.
   */
  async pushProducts(
    tokens: OAuthTokens,
    meta: Record<string, unknown>,
    products: CatalogProductInput[],
  ): Promise<{ pushed: number; failed: number; errors: string[] }> {
    const errors: string[] = [];
    const ready = products.filter((p) => {
      if (p.imageLink) return true;
      errors.push(
        `${p.sku}: add a product photo — Meta needs one for every item`,
      );
      return false;
    });
    if (!ready.length) return { pushed: 0, failed: errors.length, errors };
    const catalogId = await this.catalogId(
      tokens,
      meta,
      (meta.catalogName as string | undefined) ?? 'Noxtill products',
    );
    const response = await axios.post<{
      validation_status?: {
        retailer_id: string;
        errors?: { message: string }[];
      }[];
    }>(`${GRAPH}/${catalogId}/items_batch`, {
      item_type: 'PRODUCT_ITEM',
      allow_upsert: true,
      requests: ready.map((p) => ({
        method: 'UPDATE',
        data: {
          id: p.sku,
          title: p.title,
          description: p.description ?? p.title,
          availability: p.inStock ? 'in stock' : 'out of stock',
          condition: 'new',
          price: `${p.price.toFixed(2)} ${p.currency}`,
          link: p.link,
          image_link: p.imageLink,
        },
      })),
      access_token: tokens.accessToken,
    });
    for (const status of response.data.validation_status ?? []) {
      const message = status.errors?.[0]?.message;
      if (message) errors.push(`${status.retailer_id}: ${message}`);
    }
    const rejected = new Set(errors.map((e) => e.split(':')[0]));
    const pushed = ready.filter((p) => !rejected.has(p.sku)).length;
    return { pushed, failed: products.length - pushed, errors };
  }

  private mapGoalToObjective(goal: string): string {
    const known: Record<string, string> = {
      traffic: 'OUTCOME_TRAFFIC',
      leads: 'OUTCOME_LEADS',
      awareness: 'OUTCOME_AWARENESS',
      sales: 'OUTCOME_SALES',
      engagement: 'OUTCOME_ENGAGEMENT',
    };
    return known[goal.toLowerCase()] ?? 'OUTCOME_TRAFFIC';
  }

  private mapTokenResponse(data: MetaTokenResponse): OAuthTokens {
    return {
      accessToken: data.access_token,
      expiresAt: data.expires_in
        ? new Date(Date.now() + data.expires_in * 1000).toISOString()
        : undefined,
    };
  }
}
