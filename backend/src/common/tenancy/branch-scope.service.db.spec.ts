import { ForbiddenException } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { BranchScopeService } from './branch-scope.service';
import { CLS_KEY_USER_ID } from './tenant.constants';

/**
 * Branch reads widen past the caller's own business only for a member of the group's root; a
 * person who belongs to one branch sees that branch, never head office or a sibling.
 */
describe('BranchScopeService root-membership check (MySQL)', () => {
  let prisma: PrismaService;
  const stamp = `${Date.now()}${process.pid}`;
  let rootId: string;
  let branchAId: string;
  let branchBId: string;
  let rootUserId: string;
  let branchUserId: string;
  let currentUser: string | undefined;

  const cls = {
    isActive: () => true,
    get: (key: string) => (key === CLS_KEY_USER_ID ? currentUser : undefined),
  } as unknown as ClsService;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    const root = await prisma.business.create({
      data: { name: 'Scope root', slug: `scope-root-${stamp}` },
    });
    rootId = root.id;
    const [a, b] = await Promise.all([
      prisma.business.create({
        data: {
          name: 'Scope branch A',
          slug: `scope-a-${stamp}`,
          parentId: rootId,
        },
      }),
      prisma.business.create({
        data: {
          name: 'Scope branch B',
          slug: `scope-b-${stamp}`,
          parentId: rootId,
        },
      }),
    ]);
    branchAId = a.id;
    branchBId = b.id;
    const [rootUser, branchUser] = await Promise.all([
      prisma.user.create({
        data: {
          email: `scope-root-${stamp}@example.test`,
          name: 'Root manager',
          passwordHash: 'x',
        },
      }),
      prisma.user.create({
        data: {
          email: `scope-branch-${stamp}@example.test`,
          name: 'Branch A manager',
          passwordHash: 'x',
        },
      }),
    ]);
    rootUserId = rootUser.id;
    branchUserId = branchUser.id;
    await prisma.businessUser.createMany({
      data: [
        { businessId: rootId, userId: rootUserId, role: Role.manager },
        { businessId: branchAId, userId: branchUserId, role: Role.manager },
      ],
    });
  });

  afterAll(async () => {
    const ids = [rootId, branchAId, branchBId].filter(Boolean);
    await prisma.businessUser.deleteMany({
      where: { businessId: { in: ids } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [rootUserId, branchUserId].filter(Boolean) } },
    });
    await prisma.business.deleteMany({
      where: { id: { in: [branchAId, branchBId].filter(Boolean) } },
    });
    await prisma.business.deleteMany({ where: { id: rootId } });
    await prisma.$disconnect();
  });

  it('gives a member of the root business the whole group', async () => {
    currentUser = rootUserId;
    const scope = new BranchScopeService(prisma, cls);
    await expect(scope.resolveIds(rootId, 'all')).resolves.toEqual(
      expect.arrayContaining([rootId, branchAId, branchBId]),
    );
    await expect(scope.resolveIds(rootId, branchBId)).resolves.toEqual([
      branchBId,
    ]);
  });

  it("keeps a branch-only member to their own branch on 'all'", async () => {
    currentUser = branchUserId;
    const scope = new BranchScopeService(prisma, cls);
    await expect(scope.resolveIds(branchAId, 'all')).resolves.toEqual([
      branchAId,
    ]);
  });

  it('refuses a branch-only member a sibling branch or head office', async () => {
    currentUser = branchUserId;
    const scope = new BranchScopeService(prisma, cls);
    await expect(scope.resolveIds(branchAId, branchBId)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(scope.resolveIds(branchAId, rootId)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('keeps the whole group for background jobs with no user in context', async () => {
    currentUser = undefined;
    const withCls = new BranchScopeService(prisma, cls);
    const withoutCls = new BranchScopeService(prisma);
    for (const scope of [withCls, withoutCls]) {
      const ids = await scope.resolveIds(branchAId, 'all');
      expect(ids).toEqual(
        expect.arrayContaining([rootId, branchAId, branchBId]),
      );
    }
  });

  it('still answers just the caller when no branch is asked for', async () => {
    currentUser = branchUserId;
    const scope = new BranchScopeService(prisma, cls);
    await expect(scope.resolveIds(branchAId)).resolves.toEqual([branchAId]);
  });
});
