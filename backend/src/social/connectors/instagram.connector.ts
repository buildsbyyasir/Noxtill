import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import {
  StandardOAuth2Config,
  StandardOAuth2Connector,
} from './standard-oauth2.connector';
import {
  SocialAccountInfo,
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

/** Instagram Business accounts are managed through the same Meta Graph API as Facebook Pages. */
@Injectable()
export class InstagramConnector extends StandardOAuth2Connector {
  readonly platform = SocialPlatform.instagram;
  protected readonly oauth: StandardOAuth2Config = {
    authorizeUrl: 'https://www.facebook.com/v19.0/dialog/oauth',
    tokenUrl: `${GRAPH}/oauth/access_token`,
    scope: 'instagram_basic,instagram_content_publish,pages_show_list',
    clientIdEnvKey: 'FACEBOOK_APP_ID',
    clientSecretEnvKey: 'FACEBOOK_APP_SECRET',
    redirectSegment: 'instagram',
  };

  // Nest's DI does not reliably resolve an inherited constructor's parameter types for a subclass
  // that declares no constructor of its own -- an explicit one calling super() is required here
  // (same gotcha GmbConnector documents in src/integrations/connectors).
  constructor(config: ConfigService) {
    super(config);
  }

  private async findIgAccount(
    tokens: SocialOAuthTokens,
    wantedId?: string,
  ): Promise<{ id: string; username: string } | null> {
    const response = await axios.get<{
      data: {
        id: string;
        instagram_business_account?: { id: string; username?: string };
      }[];
    }>(`${GRAPH}/me/accounts`, {
      params: {
        access_token: tokens.accessToken,
        fields: 'id,instagram_business_account{id,username}',
        limit: 100,
      },
    });
    const accounts = (response.data.data ?? [])
      .map((p) => p.instagram_business_account)
      .filter((a): a is { id: string; username?: string } => !!a?.id);
    const hit =
      (wantedId && accounts.find((a) => a.id === wantedId)) || accounts[0];
    return hit ? { id: hit.id, username: hit.username ?? hit.id } : null;
  }

  private async resolveIgUserId(
    tokens: SocialOAuthTokens,
    meta: Record<string, unknown>,
  ): Promise<string | undefined> {
    const fromMeta = meta.igUserId as string | undefined;
    if (fromMeta) return fromMeta;
    return (await this.findIgAccount(tokens))?.id;
  }

  protected async fetchAccountInfo(
    tokens: SocialOAuthTokens,
  ): Promise<SocialAccountInfo> {
    // A Facebook user has no `username`; the Instagram Business account hangs
    // off one of the user's Facebook Pages.
    const ig = await this.findIgAccount(tokens);
    if (!ig) {
      throw new Error(
        'No Instagram Business account is linked to a Facebook Page you manage',
      );
    }
    const response = { data: ig };
    return {
      externalAccountId: response.data.id,
      externalAccountName: response.data.username,
    };
  }

  /** Real two-step Content Publishing API: create a media container, then publish it. */
  async publish(
    tokens: SocialOAuthTokens,
    post: SocialPublishPayload,
    meta: Record<string, unknown>,
  ): Promise<SocialPublishResult> {
    const igUserId = await this.resolveIgUserId(tokens, meta);
    if (!igUserId)
      throw new Error(
        'No Instagram Business account selected for this business',
      );

    const isVideo = post.mediaTypes?.[0] === 'video';
    const container = await axios.post<{ id: string }>(
      `${GRAPH}/${igUserId}/media`,
      isVideo
        ? {
            media_type: 'REELS',
            video_url: post.mediaUrls[0],
            caption: post.caption,
          }
        : { image_url: post.mediaUrls[0], caption: post.caption },
      { params: { access_token: tokens.accessToken } },
    );
    // Instagram processes media asynchronously; publishing before the container
    // is FINISHED fails with a 400, so wait for it (~60s for a photo, ~5 min for a video).
    const attempts = isVideo ? 150 : 30;
    for (let attempt = 0; attempt < attempts; attempt++) {
      const statusRes = await axios.get<{ status_code?: string }>(
        `${GRAPH}/${container.data.id}`,
        { params: { fields: 'status_code', access_token: tokens.accessToken } },
      );
      const code = statusRes.data.status_code;
      if (code === 'FINISHED' || code === 'PUBLISHED') break;
      if (code === 'ERROR' || code === 'EXPIRED') {
        throw new Error(`Instagram media container ${code}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    const published = await axios.post<{ id: string }>(
      `${GRAPH}/${igUserId}/media_publish`,
      { creation_id: container.data.id },
      { params: { access_token: tokens.accessToken } },
    );
    return { externalId: published.data.id };
  }

  async fetchInbox(
    tokens: SocialOAuthTokens,
    meta: Record<string, unknown>,
  ): Promise<SocialInboxFetchItem[]> {
    const mediaId = meta.recentMediaId as string | undefined;
    if (!mediaId) return [];
    const response = await axios.get<{
      data: { id: string; text: string; username: string; timestamp: string }[];
    }>(`${GRAPH}/${mediaId}/comments`, {
      params: { access_token: tokens.accessToken },
    });
    return response.data.data.map((c) => ({
      externalId: c.id,
      kind: 'comment',
      authorName: c.username,
      text: c.text,
      postExternalId: mediaId,
      receivedAt: c.timestamp,
    }));
  }

  async replyToInboxItem(
    tokens: SocialOAuthTokens,
    target: SocialInboxReplyTarget,
    text: string,
  ): Promise<void> {
    await axios.post(
      `${GRAPH}/${target.externalId}/replies`,
      { message: text },
      { params: { access_token: tokens.accessToken } },
    );
  }

  async fetchInsights(
    tokens: SocialOAuthTokens,
    meta: Record<string, unknown>,
  ): Promise<SocialInsights> {
    const igUserId = await this.resolveIgUserId(tokens, meta);
    const response = await axios.get<{
      data: { name: string; values: { value: number }[] }[];
    }>(`${GRAPH}/${igUserId}/insights`, {
      params: {
        access_token: tokens.accessToken,
        metric: 'impressions,reach,profile_views,follower_count',
        period: 'day',
      },
    });
    const byName = (name: string): number =>
      response.data.data.find((m) => m.name === name)?.values?.[0]?.value ?? 0;
    return {
      followers: byName('follower_count'),
      reach: byName('reach'),
      impressions: byName('impressions'),
      engagement: byName('profile_views'),
    };
  }

  /**
   * Published Posts, per-post analytics (UPD-BE-127) — real per-media metrics via the Graph API's
   * media-level `insights` edge (reach/likes/comments/saved/shares) plus a follow-up call for
   * `taps_forward`-style click data isn't universally available for feed media, so `clicks` comes
   * back `0` rather than fabricated.
   */
  async fetchPostInsights(
    tokens: SocialOAuthTokens,
    externalId: string,
  ): Promise<SocialPostInsights> {
    const response = await axios.get<{
      data: { name: string; values: { value: number }[] }[];
    }>(`${GRAPH}/${externalId}/insights`, {
      params: {
        access_token: tokens.accessToken,
        metric: 'reach,likes,comments,saved,shares',
      },
    });
    const byName = (name: string): number =>
      response.data.data.find((m) => m.name === name)?.values?.[0]?.value ?? 0;

    return {
      reach: byName('reach'),
      likes: byName('likes'),
      comments: byName('comments'),
      saves: byName('saved'),
      shares: byName('shares'),
      clicks: 0,
    };
  }
}
