/**
 * Email address / domain helpers for deliverability separation (seam C14, gate 18).
 *
 * Marketing email must never leave from the same domain that sends transactional mail (OTP,
 * receipts, reminders): a spam complaint or blocklisting earned by a campaign then lands on that
 * domain's reputation and takes every customer's sign-in codes down with it.
 */

/** Bare address from `Name <user@host>` or `user@host`, lower-cased; null when unparseable. */
export function bareAddress(value: string | undefined | null): string | null {
  if (!value) return null;
  const angle = /<([^<>\s]+@[^<>\s]+)>/.exec(value);
  const candidate = (angle ? angle[1] : value).trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(candidate) ? candidate : null;
}

/** Domain part of an email address (`Name <a@mail.example.com>` -> `mail.example.com`). */
export function emailDomain(value: string | undefined | null): string | null {
  const address = bareAddress(value);
  return address ? address.slice(address.lastIndexOf('@') + 1) : null;
}

/**
 * True when two sending domains share reputation in a way that defeats separation: the same
 * domain exactly. A subdomain of the transactional domain (`news.example.com` beside
 * `example.com`) is the recommended setup and is allowed — mailbox providers score DKIM `d=`
 * domains and their subdomains independently.
 */
export function sameSendingDomain(a: string | null, b: string | null): boolean {
  return !!a && !!b && a.toLowerCase() === b.toLowerCase();
}
