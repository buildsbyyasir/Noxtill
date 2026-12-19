import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import {
  StandardOAuth2Config,
  StandardOAuth2Connector,
} from './standard-oauth2.connector';
import {
  SocialAccountInfo,
  MetaLeadRecord,
  SocialInboxFetchItem,
  SocialInboxReplyTarget,
  SocialInsights,
  SocialOAuthTokens,
  SocialPostInsights,
  SocialPublishPayload,
  SocialPublishResult,
} from './social-connector.interface';
import { SocialPlatform } from '@prisma/client';

const GRAPH = 'https://graph.facebook.com/v19.0';

@Injectable()
export class FacebookConnector extends StandardOAuth2Connector {
  readonly platform = SocialPlatform.facebook;
  protected readonly oauth: StandardOAuth2Config = {
    authorizeUrl: 'https://www.facebook.com/v19.0/dialog/oauth',
    tokenUrl: `${GRAPH}/oauth/access_token`,
    scope:
      'pages_manage_posts,pages_read_engagement,pages_show_list,pages_manage_metadata,pages_manage_engagement,pages_read_user_content,pages_messaging,pages_manage_ads,leads_retrieval,business_management,facebook_branded_content_ads_brand,instagram_branded_content_ads_brand',
    clientIdEnvKey: 'FACEBOOK_APP_ID',
    clientSecretEnvKey: 'FACEBOOK_APP_SECRET',
    redirectSegment: 'facebook',
  };

  // Nest's DI does not reliably resolve an inherited constructor's parameter types for a subclass
  // that declares no constructor of its own -- an explicit one calling super() is required here
  // (same gotcha GmbConnector documents in src/integrations/connectors).
  constructor(config: ConfigService) {
    super(config);
  }

  /**
   * Page posts, comments and insights act on a Facebook Page, so they need the
   * Page's own id and Page access token (the login only returns a user token).
   */
  private async resolvePage(
    tokens: SocialOAuthTokens,
    meta: Record<string, unknown> = {},
  ): Promise<{ id: string; name: string; token: string } | null> {
    const response = await axios.get<{
      data: { id: string; name: string; access_token: string }[];
    }>(`${GRAPH}/me/accounts`, {
      params: {
        access_token: tokens.accessToken,
        fields: 'id,name,access_token',
        limit: 100,
      },
    });
    const pages = response.data.data ?? [];
    const wanted = meta.pageId as string | undefined;
    const page = (wanted && pages.find((p) => p.id === wanted)) || pages[0];
    return page
      ? { id: page.id, name: page.name, token: page.access_token }
      : null;
  }

  /**
   * Subscribes the Page to this app's webhooks: comments (`feed`), Messenger (`messages`) and
   * Lead Ads (`leadgen`). Meta rejects the whole call if one field's permission is missing, so it
   * falls back to fewer fields rather than losing comments too. Non-fatal either way.
   */
  private async subscribePage(pageId: string, pageToken: string) {
    for (const fields of [
      'feed,messages,leadgen',
      'feed,messages',
      'feed,leadgen',
      'feed',
    ]) {
      try {
        await axios.post(`${GRAPH}/${pageId}/subscribed_apps`, null, {
          params: { subscribed_fields: fields, access_token: pageToken },
        });
        return;
      } catch {
        // try the next, smaller set
      }
    }
  }

  private async pageScope(
    tokens: SocialOAuthTokens,
    meta: Record<string, unknown> = {},
  ): Promise<{ pageId: string; tokens: SocialOAuthTokens }> {
    const page = await this.resolvePage(tokens, meta);
    if (!page) {
      return { pageId: (meta.pageId as string | undefined) ?? 'me', tokens };
    }
    return { pageId: page.id, tokens: { ...tokens, accessToken: page.token } };
  }

  protected async fetchAccountInfo(
    tokens: SocialOAuthTokens,
  ): Promise<SocialAccountInfo> {
    const page = await this.resolvePage(tokens);
    if (page) {
      await this.subscribePage(page.id, page.token);
      return { externalAccountId: page.id, externalAccountName: page.name };
    }
    const response = await axios.get<{ id: string; name: string }>(
      `${GRAPH}/me`,
      {
        params: { access_token: tokens.accessToken, fields: 'id,name' },
      },
    );
    return {
      externalAccountId: response.data.id,
      externalAccountName: response.data.name,
    };
  }

  /**
   * Real Page publish. A video file goes to the Page's `/videos` endpoint (Meta fetches it from
   * `file_url`); anything else is a feed post with the first media URL as a link attachment.
   */
  async publish(
    tokens: SocialOAuthTokens,
    post: SocialPublishPayload,
    meta: Record<string, unknown>,
  ): Promise<SocialPublishResult> {
    const scope = await this.pageScope(tokens, meta);
    const pageId = scope.pageId;
    tokens = scope.tokens;
    if (post.mediaTypes?.[0] === 'video' && post.mediaUrls[0]) {
      const video = await axios.post<{ id: string }>(
        `${GRAPH}/${pageId}/videos`,
        { file_url: post.mediaUrls[0], description: post.caption },
        { params: { access_token: tokens.accessToken } },
      );
      return { externalId: video.data.id };
    }
    const response = await axios.post<{ id: string }>(
      `${GRAPH}/${pageId}/feed`,
      { message: post.caption, link: post.mediaUrls[0] },
      { params: { access_token: tokens.accessToken } },
    );
    return { externalId: response.data.id };
  }

  async fetchInbox(
    tokens: SocialOAuthTokens,
    meta: Record<string, unknown>,
  ): Promise<SocialInboxFetchItem[]> {
    const scope = await this.pageScope(tokens, meta);
    const pageId = scope.pageId;
    tokens = scope.tokens;
    const response = await axios.get<{
      data: {
        id: string;
        message?: string;
        from?: { name: string };
        created_time: string;
      }[];
    }>(`${GRAPH}/${pageId}/comments`, {
      params: { access_token: tokens.accessToken },
    });
    return response.data.data.map((c) => ({
      externalId: c.id,
      kind: 'comment',
      authorName: c.from?.name,
      text: c.message ?? '',
      receivedAt: c.created_time,
    }));
  }

  async replyToInboxItem(
    tokens: SocialOAuthTokens,
    target: SocialInboxReplyTarget,
    text: string,
  ): Promise<void> {
    tokens = (await this.pageScope(tokens)).tokens;
    if (target.kind === 'dm') {
      if (!target.authorId) {
        throw new Error('This Messenger message has no sender to reply to');
      }
      // Messenger Send API: a standard reply inside the 24-hour window after the person wrote.
      await axios.post(
        `${GRAPH}/me/messages`,
        {
          recipient: { id: target.authorId },
          message: { text },
          messaging_type: 'RESPONSE',
        },
        { params: { access_token: tokens.accessToken } },
      );
      return;
    }
    await axios.post(
      `${GRAPH}/${target.externalId}/comments`,
      { message: text },
      { params: { access_token: tokens.accessToken } },
    );
  }

  async fetchInsights(
    tokens: SocialOAuthTokens,
    meta: Record<string, unknown>,
  ): Promise<SocialInsights> {
    const scope = await this.pageScope(tokens, meta);
    const pageId = scope.pageId;
    tokens = scope.tokens;
    const response = await axios.get<{
      data: { name: string; values: { value: number }[] }[];
    }>(`${GRAPH}/${pageId}/insights`, {
      params: {
        access_token: tokens.accessToken,
        metric:
          'page_fans,page_impressions,page_engaged_users,page_post_engagements',
      },
    });
    const byName = (name: string): number =>
      response.data.data.find((m) => m.name === name)?.values?.[0]?.value ?? 0;
    return {
      followers: byName('page_fans'),
      impressions: byName('page_impressions'),
      engagement: byName('page_engaged_users'),
      reach: byName('page_post_engagements'),
    };
  }

  /**
   * Published Posts, per-post analytics (UPD-BE-127) — real per-post metrics via the Graph API's
   * post-level `insights` edge (reach) plus the post object's own `likes`/`comments`/`shares`
   * summary fields. Facebook's post-level API has no real "saves" or "clicks" metric for a plain
   * feed post, so those come back `0`, never fabricated.
   */
  async fetchPostInsights(
    tokens: SocialOAuthTokens,
    externalId: string,
  ): Promise<SocialPostInsights> {
    tokens = (await this.pageScope(tokens)).tokens;
    const [insights, summary] = await Promise.all([
      axios.get<{ data: { name: string; values: { value: number }[] }[] }>(
        `${GRAPH}/${externalId}/insights`,
        {
          params: {
            access_token: tokens.accessToken,
            metric: 'post_impressions_unique,post_clicks',
          },
        },
      ),
      axios.get<{
        likes?: { summary?: { total_count?: number } };
        comments?: { summary?: { total_count?: number } };
        shares?: { count?: number };
      }>(`${GRAPH}/${externalId}`, {
        params: {
          access_token: tokens.accessToken,
          fields: 'likes.summary(true),comments.summary(true),shares',
        },
      }),
    ]);
    const byName = (name: string): number =>
      insights.data.data.find((m) => m.name === name)?.values?.[0]?.value ?? 0;

    return {
      reach: byName('post_impressions_unique'),
      clicks: byName('post_clicks'),
      likes: summary.data.likes?.summary?.total_count ?? 0,
      comments: summary.data.comments?.summary?.total_count ?? 0,
      shares: summary.data.shares?.count ?? 0,
      saves: 0,
    };
  }

  /** Reads one Lead Ads submission (webhook `leadgen` event) with the Page's own token. */
  async fetchLead(
    tokens: SocialOAuthTokens,
    pageId: string,
    leadgenId: string,
  ): Promise<MetaLeadRecord> {
    tokens = (await this.pageScope(tokens, { pageId })).tokens;
    const response = await axios.get<{
      id: string;
      created_time?: string;
      form_id?: string;
      ad_id?: string;
      campaign_id?: string;
      field_data?: { name: string; values?: string[] }[];
    }>(`${GRAPH}/${leadgenId}`, {
      params: {
        access_token: tokens.accessToken,
        fields: 'id,created_time,form_id,ad_id,campaign_id,field_data',
      },
    });
    const fields: Record<string, string> = {};
    for (const field of response.data.field_data ?? []) {
      fields[field.name] = (field.values ?? []).join(', ');
    }
    return {
      id: response.data.id,
      createdTime: response.data.created_time,
      formId: response.data.form_id,
      adId: response.data.ad_id,
      campaignId: response.data.campaign_id,
      fields,
    };
  }

  /** The Page's Lead Ads forms (pages_manage_ads), with how many leads each has collected. */
  async fetchLeadForms(
    tokens: SocialOAuthTokens,
    meta: Record<string, unknown> = {},
  ): Promise<
    {
      id: string;
      name: string;
      status?: string;
      leadsCount?: number;
      createdTime?: string;
    }[]
  > {
    const scope = await this.pageScope(tokens, meta);
    const response = await axios.get<{
      data: {
        id: string;
        name: string;
        status?: string;
        leads_count?: number;
        created_time?: string;
      }[];
    }>(`${GRAPH}/${scope.pageId}/leadgen_forms`, {
      params: {
        access_token: scope.tokens.accessToken,
        fields: 'id,name,status,leads_count,created_time',
        limit: 50,
      },
    });
    return (response.data.data ?? []).map((f) => ({
      id: f.id,
      name: f.name,
      status: f.status,
      leadsCount: f.leads_count,
      createdTime: f.created_time,
    }));
  }

  /**
   * Creator posts that tag this Page or its Instagram account as a paid partner, and whether the
   * brand may run them as partnership ads (facebook/instagram_branded_content_ads_brand).
   */
  async fetchPartnershipContent(
    tokens: SocialOAuthTokens,
    meta: Record<string, unknown> = {},
  ): Promise<
    {
      id: string;
      platform?: string;
      mediaType?: string;
      caption?: string;
      permalink?: string;
      createdTime?: string;
      creator?: string;
      adEligibility?: string;
      permissionStatus?: string;
    }[]
  > {
    const userToken = tokens.accessToken;
    const businesses = await axios.get<{ data: { id: string }[] }>(
      `${GRAPH}/me/businesses`,
      { params: { access_token: userToken, fields: 'id', limit: 1 } },
    );
    const businessId = businesses.data.data[0]?.id;
    if (!businessId) {
      throw new Error(
        'This Facebook login manages no Meta Business, so there is no partnership content to show',
      );
    }
    const page = await this.resolvePage(tokens, meta);
    if (!page) throw new Error('No Facebook Page is connected');
    let igUserId: string | undefined;
    try {
      const ig = await axios.get<{
        instagram_business_account?: { id: string };
      }>(`${GRAPH}/${page.id}`, {
        params: {
          access_token: page.token,
          fields: 'instagram_business_account',
        },
      });
      igUserId = ig.data.instagram_business_account?.id;
    } catch {
      igUserId = undefined;
    }
    const response = await axios.get<{
      data: {
        content_id: string;
        platform?: string;
        media_type?: string;
        caption?: string;
        permalink?: string;
        creation_time?: string;
        author?: { display_name?: string };
        partnership_info?: {
          ad_eligibility?: string;
          permission_status?: string;
        };
      }[];
    }>(`${GRAPH}/${businessId}/partnership-ads-advertisable-content`, {
      params: {
        access_token: userToken,
        fb_page_id: page.id,
        ...(igUserId ? { ig_user_id: igUserId } : {}),
        fields:
          'content_id,platform,media_type,caption,permalink,creation_time,author,partnership_info',
        limit: 25,
      },
    });
    return (response.data.data ?? []).map((c) => ({
      id: c.content_id,
      platform: c.platform,
      mediaType: c.media_type,
      caption: c.caption,
      permalink: c.permalink,
      createdTime: c.creation_time,
      creator: c.author?.display_name,
      adEligibility: c.partnership_info?.ad_eligibility,
      permissionStatus: c.partnership_info?.permission_status,
    }));
  }
}
