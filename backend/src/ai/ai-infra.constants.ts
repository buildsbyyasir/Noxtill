export const AI_ERROR_CODES = {
  RATE_LIMITED: 'AI_RATE_LIMITED',
  COST_CAP_EXCEEDED: 'AI_COST_CAP_EXCEEDED',
  FEATURE_DISABLED: 'AI_FEATURE_DISABLED',
} as const;

/**
 * AI Settings (UPD-BE-115) — named owner-controlled AI feature toggles. A key not present in
 * `Business.aiFeatureToggles` defaults to enabled, so adding a new feature here never silently
 * disables it for existing businesses.
 */
export type AiFeatureKey =
  | 'voiceEntry'
  | 'voiceQualityAssist'
  | 'voiceMeetingSummary'
  | 'photoDigitizer'
  | 'reviewReplies'
  | 'campaignCopy'
  | 'insights'
  | 'whatIf'
  | 'assistant'
  /** Unified Inbox drafts, translations and long-thread summaries. */
  | 'inboxReplies'
  | 'workflowAgents'
  | 'inventoryAgent'
  | 'financeAgent'
  | 'customerAgent'
  | 'seoAgent'
  | 'commerceAgent';

export const AI_FEATURE_KEYS: AiFeatureKey[] = [
  'voiceEntry',
  'voiceQualityAssist',
  'voiceMeetingSummary',
  'photoDigitizer',
  'reviewReplies',
  'campaignCopy',
  'insights',
  'whatIf',
  'assistant',
  'inboxReplies',
  'workflowAgents',
  'inventoryAgent',
  'financeAgent',
  'customerAgent',
  'seoAgent',
  'commerceAgent',
];

/**
 * Maps every `AiCallLog.kind` this codebase actually writes into one of the toggleable
 * features, for both enforcement (`AiInfraService.checkGuardrails`) and the AI Settings screen's
 * per-feature usage figures. Deliberately incomplete: several real AI call sites (branch advisor,
 * pricing-rationale phrasing, segment personas, competitive opportunities, the AI phone
 * receptionist, bundle-pitch copy, the pre-signup business-type mapper) don't correspond to any of
 * the named features and are left off this map on purpose — their usage isn't
 * independently toggleable and is reported under "Other" rather than force-fit into a bucket that
 * doesn't really describe it.
 */
export const KIND_TO_FEATURE: Record<string, AiFeatureKey> = {
  voice_entry: 'voiceEntry',
  voice_copilot: 'voiceEntry',
  pos_voice_entry: 'voiceEntry',
  voice_realtime: 'voiceEntry',
  voice_quality_assist: 'voiceQualityAssist',
  voice_meeting_summary: 'voiceMeetingSummary',
  digitizer_scan: 'photoDigitizer',
  digitizer_assistant: 'photoDigitizer',
  review_reply: 'reviewReplies',
  campaign_copy: 'campaignCopy',
  // Usage & Limits split these out of `campaign_copy`/`ai_insights` so each is billed as its own
  // credit operation; they keep the toggle they were always governed by.
  social_post: 'campaignCopy',
  social_caption: 'campaignCopy',
  ad_copy: 'campaignCopy',
  offer_copy: 'campaignCopy',
  generate_image: 'campaignCopy',
  ai_insights: 'insights',
  bi_insights: 'insights',
  marketing_reallocation: 'insights',
  what_if: 'whatIf',
  assistant_chat: 'assistant',
  help_ask: 'assistant',
  projects_plan: 'assistant',
  projects_insight: 'insights',
  inbox_draft: 'inboxReplies',
  inbox_translate: 'inboxReplies',
  inbox_summary: 'inboxReplies',
  workflow_agent: 'workflowAgents',
  workflow_ai_draft: 'workflowAgents',
  inventory_agent: 'inventoryAgent',
  finance_agent: 'financeAgent',
  customer_agent: 'customerAgent',
  seo_agent: 'seoAgent',
  commerce_agent: 'commerceAgent',
};

/**
 * EU AI Act transparency requirement (UPD-BE-115) — shown verbatim on the AI Settings screen.
 * The provider list follows `routing/ai-routing.config.ts`.
 */
/**
 * Owner-facing disclosure. The owner decided (18 Dec 2026) that it names no AI vendor: it speaks of
 * Noxtill AI and the Noxtill Receptionist, and which providers process data is set out on the
 * legal pages instead.
 */
export const AI_USAGE_DISCLOSURE_TEXT =
  'Noxtill AI powers text features, reading photos and documents, transcription and image ' +
  'generation, and the Noxtill Receptionist answers calls with live voice. Our AI service ' +
  'providers are listed on our legal pages. AI-generated text and suggestions are based on this ' +
  "business's own data and are clearly presented as AI-generated. Bank-transaction category " +
  'suggestions are never applied without a person confirming them. Workflow AI drafts are saved ' +
  'to run history and are not sent automatically. Meeting audio is transcribed and summarized ' +
  'only when the published policy allows it and every participant consents; those results are ' +
  'for human review. AI features never take an irreversible action (sending a message, writing a ' +
  'sale, changing stock) without a human explicitly confirming it first. Usage is metered per ' +
  'business against the monthly cost cap and per-minute rate limit set below. Voice QA ' +
  'suggestions send the selected transcript (with email, phone and payment-card-like numbers ' +
  'masked) and rubric to Noxtill AI; a human reviewer must verify every suggestion before saving.';

export const RATE_LIMIT_WINDOW_MS = 60_000;

/** OpenAI DALL-E 3 standard-quality 1024x1024 public list price (UPD-BE-048) — flat per-image cost. */
export const IMAGE_GENERATION_COST_USD = 0.04;
