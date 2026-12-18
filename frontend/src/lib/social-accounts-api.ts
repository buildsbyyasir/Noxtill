import { apiFetch } from "@/lib/api-client";

export const SOCIAL_PLATFORMS = [
  "facebook",
  "instagram",
  "twitter",
  "linkedin",
  "tiktok",
  "youtube",
  "pinterest",
  "snapchat",
  "threads",
  "reddit",
  "tumblr",
  "telegram",
  "discord",
  "wechat",
  "line",
] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

export const SOCIAL_PLATFORM_LABELS: Record<SocialPlatform, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  twitter: "X (Twitter)",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  youtube: "YouTube",
  pinterest: "Pinterest",
  snapchat: "Snapchat",
  threads: "Threads",
  reddit: "Reddit",
  tumblr: "Tumblr",
  telegram: "Telegram",
  discord: "Discord",
  wechat: "WeChat",
  line: "LINE",
};

/**
 * What Noxtill really does on each network once it is connected, mirroring the backend connectors
 * (`backend/src/social/connectors`). Comments: the network's API (or Meta's webhook) delivers
 * comments into the Social inbox. Messages: direct messages arrive too. Analytics: account-level
 * figures can be pulled. Snapchat has no public organic API for any of these, so it only publishes.
 */
export const SOCIAL_CAPABILITIES: Record<SocialPlatform, { comments: boolean; messages: boolean; analytics: boolean }> = {
  facebook: { comments: true, messages: true, analytics: true },
  instagram: { comments: true, messages: true, analytics: true },
  threads: { comments: true, messages: false, analytics: true },
  twitter: { comments: true, messages: false, analytics: true },
  linkedin: { comments: true, messages: false, analytics: true },
  tiktok: { comments: true, messages: false, analytics: true },
  youtube: { comments: true, messages: false, analytics: true },
  pinterest: { comments: true, messages: false, analytics: true },
  tumblr: { comments: true, messages: false, analytics: true },
  reddit: { comments: true, messages: true, analytics: true },
  discord: { comments: true, messages: false, analytics: true },
  telegram: { comments: false, messages: true, analytics: true },
  line: { comments: false, messages: false, analytics: true },
  wechat: { comments: false, messages: false, analytics: true },
  snapchat: { comments: false, messages: false, analytics: false },
};

/** telegram/discord/wechat/line are token-based (no OAuth redirect) — connect() returns `requiresToken: true` for these. */
export const TOKEN_BASED_PLATFORMS: SocialPlatform[] = [
  "telegram",
  "discord",
  "wechat",
  "line",
];

export type SocialAccountStatus = "not_connected" | "connected" | "needs_attention";

export interface SocialAccountRow {
  platform: SocialPlatform;
  status: SocialAccountStatus;
  externalAccountName: string | null;
  updatedAt: string | null;
}

/** GET /social/accounts */
export function fetchSocialAccounts(): Promise<SocialAccountRow[]> {
  return apiFetch<SocialAccountRow[]>("/social/accounts");
}

export interface SocialConnectResult {
  authUrl?: string;
  requiresToken?: true;
}

/** POST /social/:platform/connect */
export function connectSocialAccount(platform: SocialPlatform): Promise<SocialConnectResult> {
  return apiFetch<SocialConnectResult>(`/social/${platform}/connect`, { method: "POST" });
}

/** POST /social/:platform/connect-with-token */
export function connectSocialAccountWithToken(platform: SocialPlatform, token: string): Promise<{ connected: true }> {
  return apiFetch<{ connected: true }>(`/social/${platform}/connect-with-token`, {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

/** POST /social/:platform/disconnect */
export function disconnectSocialAccount(platform: SocialPlatform): Promise<void> {
  return apiFetch<void>(`/social/${platform}/disconnect`, { method: "POST" });
}
