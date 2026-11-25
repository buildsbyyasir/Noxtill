import { isAllowedOrigin, parseCorsAllowlist } from './cors';

/**
 * SEC-03 — an untrusted Origin receives no credentialed CORS grant on /api/*.
 *
 * What this tests: the exact origin predicate `main.ts` hands to
 * `app.enableCors()` (`origin: (origin, cb) => cb(null,
 * isAllowedOrigin(origin, allowlist))`). It does NOT spin up the HTTP
 * server — a live-header check (`curl -H "Origin: https://evil.example"
 * https://noxtill.com/api/v1/health` expecting no
 * `Access-Control-Allow-Origin` header) still needs staging; see
 * snap-o/README.md. The predicate is the enforcement point, so a regression
 * here (wildcard, suffix match, reflection) fails this suite before it can
 * reach a deploy.
 *
 * The allow-list itself is NOT changed by this test or by the refactor that
 * introduced the predicate: production is
 * `https://noxtill.com, https://www.noxtill.com, https://noxill.zentraai.tech`
 * (`deploy/aws/single-node.yml`), default when unset is
 * `http://localhost:3000`.
 */
const PRODUCTION_ALLOWLIST = parseCorsAllowlist(
  'https://noxtill.com, https://www.noxtill.com, https://noxill.zentraai.tech',
);

describe('parseCorsAllowlist', () => {
  it('defaults to localhost:3000 when the env var is unset', () => {
    expect(parseCorsAllowlist(undefined)).toEqual(['http://localhost:3000']);
  });

  it('trims entries, drops empties, and dedupes', () => {
    expect(
      parseCorsAllowlist(
        'https://noxtill.com, https://noxtill.com ,, https://www.noxtill.com ',
      ),
    ).toEqual(['https://noxtill.com', 'https://www.noxtill.com']);
  });

  it('the production list contains no wildcard entry', () => {
    expect(PRODUCTION_ALLOWLIST).toHaveLength(3);
    expect(PRODUCTION_ALLOWLIST).not.toContain('*');
    expect(
      PRODUCTION_ALLOWLIST.some((entry) => entry.includes('*')),
    ).toBe(
      false,
    );
  });
});

describe('isAllowedOrigin', () => {
  it('grants exactly the listed origins', () => {
    for (const origin of PRODUCTION_ALLOWLIST) {
      expect(isAllowedOrigin(origin, PRODUCTION_ALLOWLIST)).toBe(true);
    }
    expect(
      isAllowedOrigin('http://localhost:3000', PRODUCTION_ALLOWLIST),
    ).toBe(
      false,
    );
  });

  it('grants the localhost default when that is the configured list', () => {
    const allowlist = parseCorsAllowlist(undefined);
    expect(isAllowedOrigin('http://localhost:3000', allowlist)).toBe(true);
  });

  it('grants nothing to an untrusted origin', () => {
    const untrusted = [
      'https://evil.example.com',
      'https://attacker-noxtill.com',
      'http://localhost:3000.evil.com',
      'https://noxtill.com.evil.com',
      'https://noxtill.com@evil.com',
      'https://www.noxtill.com.evil.com',
      'https://noxill.zentraai.tech.evil.com',
    ];
    for (const origin of untrusted) {
      expect(isAllowedOrigin(origin, PRODUCTION_ALLOWLIST)).toBe(false);
    }
  });

  it('does not grant on a partial or suffix match', () => {
    expect(isAllowedOrigin('https://noxtill.com', PRODUCTION_ALLOWLIST)).toBe(
      true,
    );
    // Suffix / substring of a listed origin is not the listed origin.
    expect(isAllowedOrigin('https://noxtill.co', PRODUCTION_ALLOWLIST)).toBe(
      false,
    );
    expect(
      isAllowedOrigin('https://sub.noxtill.com', PRODUCTION_ALLOWLIST),
    ).toBe(false);
  });

  it('grants nothing when there is no Origin header', () => {
    expect(isAllowedOrigin(undefined, PRODUCTION_ALLOWLIST)).toBe(false);
    expect(isAllowedOrigin(null, PRODUCTION_ALLOWLIST)).toBe(false);
    expect(isAllowedOrigin('', PRODUCTION_ALLOWLIST)).toBe(false);
  });

  it('never grants via a wildcard, even if one were present in the list', () => {
    // A literal '*' entry must not become a grant for an arbitrary origin:
    // the predicate only ever does exact matching.
    expect(isAllowedOrigin('https://anything.example', ['*'])).toBe(false);
    expect(isAllowedOrigin('https://noxtill.com', ['*'])).toBe(false);
  });
});
