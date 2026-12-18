import { EmailEventType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { bareAddress } from '../../common/mail/email-domain.util';

/**
 * One business's marketing-email suppression list, read in one pass (gate: unsubscribe honoured
 * globally). An address is suppressed for EVERY future marketing email from that business — email
 * campaigns and send-gate marketing alike — when any of these is true:
 *  - it unsubscribed from any of the business's campaigns (or complained, recorded as unsub),
 *  - a send to it hard-bounced,
 *  - a customer of the business with that address opted out or withdrew marketing consent.
 * Addresses compare case-insensitively.
 */
export async function suppressedAddresses(
  prisma: PrismaService,
  businessId: string,
  candidates: string[],
): Promise<Set<string>> {
  const wanted = [
    ...new Set(
      candidates.map((c) => bareAddress(c)).filter((c): c is string => !!c),
    ),
  ];
  if (wanted.length === 0) return new Set();

  const [events, optedOut] = await Promise.all([
    prisma.emailEvent.findMany({
      where: {
        type: { in: [EmailEventType.unsub, EmailEventType.bounce] },
        recipient: { in: wanted },
        emailCampaign: { businessId },
      },
      select: { recipient: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.customer.findMany({
      where: {
        businessId,
        email: { in: wanted },
        OR: [{ optedOut: true }, { consentMarketing: false }],
      },
      select: { email: true },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  const suppressed = new Set<string>();
  for (const e of events) {
    const a = bareAddress(e.recipient);
    if (a) suppressed.add(a);
  }
  for (const c of optedOut) {
    const a = bareAddress(c.email);
    if (a) suppressed.add(a);
  }
  return suppressed;
}
