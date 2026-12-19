import { ForbiddenException, Injectable, Optional } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { PrismaService } from '../../prisma/prisma.service';
import { CLS_KEY_USER_ID } from './tenant.constants';

/**
 * Resolves which real business id(s) a Profit & Analytics read should query, given an optional
 * explicitly-requested branch (UPD-BE-114). "Branches" in this schema are separate sibling
 * `Business` rows linked by `parentId`, not a column on Order/Expense/Appointment — so unlike
 * every other tenant-scoped read in this codebase (which trusts `TenantPrismaService`'s
 * CLS-bound auto-scoping), a branch-aware read must resolve its own explicit business-id list and
 * use the raw `PrismaService` directly; `TenantPrismaService`'s extension would otherwise silently
 * overwrite any `businessId` it's given with the caller's own CLS value (see
 * `tenant-prisma.extension.ts`), making cross-branch reads impossible through it by design.
 *
 * `requestedBranchId` has three meanings, deliberately distinct so an internal caller that never
 * threads a branch through (e.g. `HealthScoreSnapshotProcessor` scoring one specific business in a
 * background job with no request context) keeps today's exact single-business behavior by doing
 * nothing differently:
 *  - omitted/undefined — just the caller's own business (unchanged from before this existed).
 *  - the literal string `"all"` — the caller's whole real branch group (itself, its root business
 *    if it's a branch, and every sibling under that root); the UI's "All branches" option sends
 *    this explicitly rather than relying on an omitted param, so the two cases never collide.
 *  - a specific business id — validated against that same real group before being honoured, so a
 *    business can never read a branch outside its own group.
 *
 * Who may widen past their own business: inside a request (CLS carries the user), only a person
 * with an active membership in the group's root business sees every branch. A person who only
 * belongs to one or more branches sees just those branches, so a branch's staff or manager can't
 * read head office's or a sibling branch's numbers. Background jobs (no user in CLS) keep the
 * whole group, as before.
 */
@Injectable()
export class BranchScopeService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly cls?: ClsService,
  ) {}

  async resolveIds(
    callerBusinessId: string,
    requestedBranchId?: string,
  ): Promise<string[]> {
    if (!requestedBranchId || requestedBranchId === callerBusinessId) {
      return [callerBusinessId];
    }

    const caller = await this.prisma.business.findUniqueOrThrow({
      where: { id: callerBusinessId },
      select: { id: true, parentId: true },
    });
    const rootId = caller.parentId ?? caller.id;
    const group = await this.prisma.business.findMany({
      where: { OR: [{ id: rootId }, { parentId: rootId }] },
      select: { id: true },
    });
    const groupIds = await this.visibleToActor(
      rootId,
      callerBusinessId,
      group.map((b) => b.id),
    );

    if (requestedBranchId === 'all') return groupIds;

    if (!groupIds.includes(requestedBranchId)) {
      throw new ForbiddenException(
        'That branch is not part of your business group',
      );
    }
    return [requestedBranchId];
  }

  /** The part of the group the requesting person may read (see the class comment). */
  private async visibleToActor(
    rootId: string,
    callerBusinessId: string,
    groupIds: string[],
  ): Promise<string[]> {
    const userId = this.cls?.isActive()
      ? this.cls.get<string | undefined>(CLS_KEY_USER_ID)
      : undefined;
    if (!userId) return groupIds;
    const memberships = await this.prisma.businessUser.findMany({
      where: { userId, active: true, businessId: { in: groupIds } },
      select: { businessId: true },
    });
    const memberOf = new Set(memberships.map((m) => m.businessId));
    if (memberOf.has(rootId)) return groupIds;
    return groupIds.filter((id) => id === callerBusinessId || memberOf.has(id));
  }
}
