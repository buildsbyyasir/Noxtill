import type { PrismaService } from '../../prisma/prisma.service';

/**
 * The specialist tool gateway re-checks, on every tool call, that the user who started the run
 * is still an active member with the agent's run capability. Specs that start runs with fixed
 * actor ids give those ids a real owner membership in the spec's business, so the check passes
 * for the right reason. Call after the business exists; call `removeSpecialistAgentTestActors`
 * before deleting it.
 */
export async function grantSpecialistAgentTestActors(
  prisma: PrismaService,
  businessId: string,
  userIds: readonly string[],
): Promise<void> {
  for (const userId of userIds) {
    await prisma.user.upsert({
      where: { id: userId },
      create: { id: userId, name: `Test actor ${userId}`, passwordHash: 'x' },
      update: {},
    });
    const existing = await prisma.businessUser.findFirst({
      where: { businessId, userId },
      select: { id: true },
    });
    if (!existing) {
      await prisma.businessUser.create({
        data: { businessId, userId, role: 'owner' },
      });
    }
  }
}

export async function removeSpecialistAgentTestActors(
  prisma: PrismaService,
  businessId: string,
): Promise<void> {
  await prisma.businessUser.deleteMany({ where: { businessId } });
}
