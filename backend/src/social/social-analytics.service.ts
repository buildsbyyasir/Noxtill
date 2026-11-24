import { Injectable } from '@nestjs/common';
import { TenantPrismaService } from '../common/tenancy/tenant-prisma.service';
import { SocialAccountsService } from './social-accounts.service';
import { SocialConnectorRegistry } from './connectors/social-connector-registry';
import { SocialPlatform } from '@prisma/client';

/** Social Analytics (UPD-BE-050) — same shape as `GmbManagementService.pullInsights()`. */
@Injectable()
export class SocialAnalyticsService {
  constructor(
    private readonly tenantPrisma: TenantPrismaService,
    private readonly accounts: SocialAccountsService,
    private readonly connectors: SocialConnectorRegistry,
  ) {}

  list(businessId: string, platform?: SocialPlatform) {
    return this.tenantPrisma.client.socialAnalyticsSnapshot.findMany({
      where: { businessId, ...(platform ? { platform } : {}) },
      orderBy: { date: 'desc' },
      take: 90,
    });
  }

  /** Aggregated across every connected platform — the `GET /social/analytics` overview. */
  async summary(businessId: string) {
    const latestPerPlatform =
      await this.tenantPrisma.client.socialAnalyticsSnapshot.findMany({
        where: { businessId },
        orderBy: { date: 'desc' },
        distinct: ['platform'],
      });
    return {
      totalFollowers: latestPerPlatform.reduce(
        (sum, row) => sum + row.followers,
        0,
      ),
      totalReach: latestPerPlatform.reduce((sum, row) => sum + row.reach, 0),
      totalEngagement: latestPerPlatform.reduce(
        (sum, row) => sum + row.engagement,
        0,
      ),
      totalImpressions: latestPerPlatform.reduce(
        (sum, row) => sum + row.impressions,
        0,
      ),
      byPlatform: latestPerPlatform,
    };
  }

  /**
   * Real per-day totals across every connected platform, from the same `SocialAnalyticsSnapshot`
   * rows `summary()` reads — for a trend chart. Before this existed, the Overview screen faked a
   * trend line by multiplying today's all-time reach/engagement/followers total by a fixed,
   * made-up shape, which produced the same-looking "trend" no matter what actually happened.
   */
  async history(businessId: string, days = 14) {
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    since.setUTCDate(since.getUTCDate() - (days - 1));

    const snapshots =
      await this.tenantPrisma.client.socialAnalyticsSnapshot.findMany({
        where: { businessId, date: { gte: since } },
        orderBy: { date: 'asc' },
      });

    const byDay = new Map<
      string,
      { reach: number; engagement: number; followers: number }
    >();
    for (const s of snapshots) {
      const key = s.date.toISOString().slice(0, 10);
      const row = byDay.get(key) ?? { reach: 0, engagement: 0, followers: 0 };
      row.reach += s.reach;
      row.engagement += s.engagement;
      row.followers += s.followers;
      byDay.set(key, row);
    }

    const points: {
      date: string;
      reach: number;
      engagement: number;
      followers: number;
    }[] = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(since);
      d.setUTCDate(since.getUTCDate() + i);
      const key = d.toISOString().slice(0, 10);
      const row = byDay.get(key);
      points.push({
        date: key,
        reach: row?.reach ?? 0,
        engagement: row?.engagement ?? 0,
        followers: row?.followers ?? 0,
      });
    }
    return points;
  }

  async pullForAccount(businessId: string, platform: SocialPlatform) {
    const tokens = await this.accounts.getTokens(businessId, platform);
    if (!tokens)
      throw new Error(
        `${platform} is not connected for business ${businessId}`,
      );

    const account = await this.accounts.getAccount(businessId, platform);
    const connector = this.connectors.get(platform);
    const insights = await connector.fetchInsights(
      tokens,
      (account?.meta as Record<string, unknown>) ?? {},
    );

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    return this.tenantPrisma.client.socialAnalyticsSnapshot.upsert({
      where: {
        businessId_platform_date: { businessId, platform, date: today },
      },
      create: { businessId, platform, date: today, ...insights },
      update: insights,
    });
  }
}
