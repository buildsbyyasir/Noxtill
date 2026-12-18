import { HttpStatus } from '@nestjs/common';
import { AppException } from '../common/filters/app.exception';
import { resolvePolicies } from '../common/policies/policies.service';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { isAiNotConfiguredError } from '../ai/routing/ai-router.service';

export const SEO_AI_DRAFTS_OFF = 'SEO_AI_DRAFTS_OFF';

export interface SeoRules {
  aiDraftsEnabled: boolean;
  improveBelowRank: number;
  refreshDropPositions: number;
}

/** SEO Autopilot rules from Settings → SEO Autopilot (`Business.policies`), with their defaults. */
export async function seoRules(
  tenantPrisma: TenantPrismaService,
  businessId: string,
): Promise<SeoRules> {
  const business = await tenantPrisma.client.business.findUnique({
    where: { id: businessId },
    select: { policies: true },
  });
  const policies = resolvePolicies(business);
  return {
    aiDraftsEnabled: policies.bool('seo.aiDraftsEnabled'),
    improveBelowRank: policies.num('seo.improveBelowRank') ?? 10,
    refreshDropPositions: policies.num('seo.refreshDropPositions') ?? 5,
  };
}

/** Autopilot level L0 (observe only): AI may not draft anything. */
export async function assertSeoAiDraftsAllowed(
  tenantPrisma: TenantPrismaService,
  businessId: string,
): Promise<void> {
  if (!(await seoRules(tenantPrisma, businessId)).aiDraftsEnabled) {
    throw new AppException(
      SEO_AI_DRAFTS_OFF,
      'AI drafts are turned off in Settings → SEO Autopilot. Write the proposal yourself or turn AI drafts on.',
      HttpStatus.CONFLICT,
    );
  }
}

export const SEO_AI_NOT_CONFIGURED = 'SEO_AI_NOT_CONFIGURED';
export const SEO_AI_FAILED = 'SEO_AI_FAILED';

/**
 * Calls the AI provider and turns infrastructure failures into clear messages: a missing provider key
 * says so (instead of a generic 500), and any other provider failure says the draft wasn't created.
 */
export async function seoAiComplete(
  ai: {
    completeWithData(
      businessId: string,
      kind: 'seo_content',
      instructions: string,
      data: Record<string, unknown>,
      options: { temperature: number },
    ): Promise<string>;
  },
  businessId: string,
  instructions: string,
  data: Record<string, unknown>,
  temperature: number,
): Promise<string> {
  // Crawled pages, keywords and notes reach the model only as quoted data (prompt-injection defence).
  try {
    return await ai.completeWithData(
      businessId,
      'seo_content',
      instructions,
      data,
      { temperature },
    );
  } catch (error) {
    if (error instanceof AppException) throw error;
    if (isAiNotConfiguredError(error)) {
      throw new AppException(
        SEO_AI_NOT_CONFIGURED,
        'Noxtill AI drafting is not set up on this server. Write the content yourself, or ask your administrator to turn it on.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    throw new AppException(
      SEO_AI_FAILED,
      'Noxtill AI did not respond, so no draft was created. Try again in a moment.',
      HttpStatus.BAD_GATEWAY,
    );
  }
}

/**
 * Nobody can promise a search ranking, so SEO Autopilot never says it will get one. These patterns
 * catch the usual ways AI copy slips one in ("rank #1", "first page of Google", "guaranteed
 * traffic", "will boost your rankings").
 */
const RANKING_PROMISE_PATTERNS: RegExp[] = [
  /\b(?:rank|ranking|be|get|appear|land)\s+(?:at\s+)?(?:#|no\.?\s*|number\s+)1\b/i,
  /\b(?:#|no\.?\s*|number\s+)1\s+(?:on|in)\s+(?:google|bing|search)/i,
  /\b(?:first|1st|top)\s+(?:page|spot|position|result)s?\s+(?:of|on|in)\s+(?:google|bing|search)/i,
  /\btop\s+of\s+(?:google|bing|search(?:\s+results)?)\b/i,
  /\bguarantee[sd]?\b[^.!?\n]{0,60}\b(?:rank|ranking|rankings|position|positions|traffic|visibility|page\s+one|first\s+page|top)\b/i,
  /\b(?:rank|ranking|rankings|position|positions|traffic)\b[^.!?\n]{0,40}\bguarantee[sd]?\b/i,
  /\bwill\s+(?:definitely\s+|certainly\s+)?(?:rank|outrank|boost\s+(?:your\s+)?(?:ranking|rankings|position)|improve\s+(?:your\s+)?(?:ranking|rankings|position)|increase\s+(?:your\s+)?(?:ranking|rankings|traffic))/i,
  /\boutrank\s+(?:your\s+)?competitors\b/i,
];

const NEGATED_GUARANTEE =
  /\b(?:no|not|nothing|never|cannot|can't|can\u2019t|nobody|no one)\b[^.!?\n]{0,40}\bguarantee/i;

export function hasRankingPromise(text: string | null | undefined): boolean {
  if (!text) return false;
  return RANKING_PROMISE_PATTERNS.some(
    (pattern) =>
      pattern.test(text) &&
      // "Nothing here guarantees a ranking" is the honest disclaimer, not a promise.
      !(pattern.source.includes('guarantee') && NEGATED_GUARANTEE.test(text)),
  );
}

/**
 * Removes every sentence that promises a ranking outcome, keeping Markdown line structure. Returns
 * the cleaned text and how many sentences were dropped.
 */
export function stripRankingPromises(text: string): {
  text: string;
  removed: number;
} {
  let removed = 0;
  const lines = text.split('\n').map((line) => {
    if (!hasRankingPromise(line)) return line;
    const sentences = line.match(/[^.!?]+[.!?]*\s*/g) ?? [line];
    const kept = sentences.filter((sentence) => {
      if (hasRankingPromise(sentence)) {
        removed += 1;
        return false;
      }
      return true;
    });
    const joined = kept.join('').trimEnd();
    // A heading or bullet whose only words were the promise is dropped entirely.
    return /^\s*(?:#{1,6}|[-*+]|\d+\.)?\s*$/.test(joined) ? null : joined;
  });
  return {
    text: lines.filter((line): line is string => line !== null).join('\n'),
    removed,
  };
}
