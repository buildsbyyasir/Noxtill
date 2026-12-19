import { PrismaService } from '../../prisma/prisma.service';
import { AppException } from '../../common/filters/app.exception';
import { AuthService } from '../../auth/auth.service';
import {
  buildAuthKit,
  resetRateLimits,
} from '../../auth/testing/auth-test-kit';
import type { AiInfraService } from '../../ai/ai-infra.service';
import type { AuthenticatedUser } from '../../common/tenancy/auth-context';
import { OnboardingV2Service } from './onboarding-v2.service';
import { navKeysForModules, REAL_NAV_KEYS } from './module-nav-map';
import { NOXTILL_MODULE_REGISTRY } from './shared/modules';

process.env.AUTH_SKIP_EMAIL_VERIFICATION = 'false';

const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => 'resolved',
    (e: unknown) =>
      e instanceof AppException
        ? (e.getResponse() as { code: string }).code
        : String(e),
  );

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Business onboarding v2 — real MySQL, real service; only the external AI call is stubbed (unavailable). */
describe('Onboarding v2 integration', () => {
  let prisma: PrismaService;
  let auth: AuthService;
  let svc: OnboardingV2Service;
  const email = `onbv2-${Date.now()}@example.com`;
  let userId: string;
  let businessId: string;

  const owner = (): AuthenticatedUser => ({
    sub: userId,
    businessId,
    role: 'owner',
    capabilities: [],
  });

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    await resetRateLimits(prisma);
    auth = buildAuthKit(prisma).auth;
    const ai = {
      completeWithData: jest
        .fn()
        .mockRejectedValue(new Error('AI not configured')),
    } as unknown as AiInfraService;
    svc = new OnboardingV2Service(prisma, ai);
    const res = await auth.signup({ email, password: 'Dental clinic 2026' });
    userId = res.user.id;
    businessId = res.business.id;
  });

  afterAll(async () => {
    if (userId) {
      await prisma.session.deleteMany({ where: { userId } });
      await prisma.businessUser.deleteMany({ where: { userId } });
      await prisma.user.delete({ where: { id: userId } });
    }
    if (businessId) await prisma.business.delete({ where: { id: businessId } });
    await prisma.$disconnect();
  });

  async function waitFor<T>(fn: () => Promise<T | null | undefined | false>) {
    for (let i = 0; i < 60; i++) {
      const v = await fn();
      if (v) return v;
      await wait(100);
    }
    throw new Error('timed out');
  }

  it('every mapped nav key is a real sidebar key and every registry module is mapped', () => {
    for (const m of NOXTILL_MODULE_REGISTRY) {
      const keys = navKeysForModules([m.id]).filter(
        (k) => k !== 'dashboard' && k !== 'settings',
      );
      expect(keys.length).toBeGreaterThan(0);
      keys.forEach((k) => expect(REAL_NAV_KEYS.has(k)).toBe(true));
    }
  });

  it('refuses everything until the owner has confirmed their email', async () => {
    expect(await codeOf(svc.startAnalysis(owner()))).toBe('EMAIL_NOT_VERIFIED');
    await prisma.user.update({
      where: { id: userId },
      data: { emailVerifiedAt: new Date() },
    });
  });

  it('only the owner can run onboarding', async () => {
    expect(await codeOf(svc.startAnalysis({ ...owner(), role: 'staff' }))).toBe(
      'ONBOARDING_OWNER_ONLY',
    );
  });

  it('validates the phone number and website', async () => {
    const base = {
      businessName: 'Lopez Dental Care',
      businessDescription:
        'We operate a dental clinic offering general dentistry and teeth cleaning.',
    };
    expect(
      await codeOf(svc.saveDetails(owner(), { ...base, phoneRaw: 'abc' })),
    ).toBe('INVALID_PHONE');
    expect(
      await codeOf(
        svc.saveDetails(owner(), { ...base, businessWebsite: 'http://' }),
      ),
    ).toBe('INVALID_WEBSITE');
  });

  it('records SMS opt-in evidence only for the number it was given for', async () => {
    const base = {
      businessName: 'Lopez Dental Care',
      businessDescription:
        'We operate a dental clinic offering general dentistry and teeth cleaning.',
      dialCode: '+1',
    };
    const consentOf = async () =>
      (
        (await prisma.business.findUniqueOrThrow({ where: { id: businessId } }))
          .onboardingState as { v2?: { smsConsent?: unknown } } | null
      )?.v2?.smsConsent;

    // Not ticked: nothing recorded.
    let res = await svc.saveDetails(owner(), {
      ...base,
      phoneRaw: '(555) 987-6543',
      smsConsent: false,
    });
    expect(res.session.smsConsent).toBe(false);

    // Ticked: the exact wording, version and number are stored as evidence.
    res = await svc.saveDetails(owner(), {
      ...base,
      phoneRaw: '(555) 987-6543',
      smsConsent: true,
    });
    expect(res.session.smsConsent).toBe(true);
    expect(res.session.smsConsentText).toContain(
      'Reply HELP for help, STOP to opt out',
    );
    const stored = (await consentOf()) as Record<string, unknown>;
    expect(stored.phoneE164).toBe('+15559876543');
    expect(stored.text).toBe(res.session.smsConsentText);
    expect(typeof stored.version).toBe('string');
    expect(typeof stored.at).toBe('string');

    // A different number does not inherit the consent.
    res = await svc.saveDetails(owner(), {
      ...base,
      phoneRaw: '(555) 111-2222',
    });
    expect(res.session.smsConsent).toBe(false);

    // Unticking clears it.
    await svc.saveDetails(owner(), {
      ...base,
      phoneRaw: '(555) 987-6543',
      smsConsent: true,
    });
    res = await svc.saveDetails(owner(), {
      ...base,
      phoneRaw: '(555) 987-6543',
      smsConsent: false,
    });
    expect(res.session.smsConsent).toBe(false);
    expect(await consentOf()).toBeNull();
  });

  it('saves details, classifies deterministically without AI, and resumes', async () => {
    await svc.saveDetails(owner(), {
      businessName: 'Lopez Dental Care',
      businessDescription:
        'We operate a dental clinic offering general dentistry, teeth cleaning and cosmetic dental treatments.',
      businessCountry: 'us',
      dialCode: '+1',
      phoneRaw: '(555) 987-6543',
    });
    await svc.startAnalysis(owner());
    const done = await waitFor(async () => {
      const r = await svc.get(owner());
      return r.session.analysis?.status === 'done' ? r : null;
    });
    expect(done.session.step).toBe('category');
    expect(done.session.businessPhoneE164).toBe('+15559876543');
    expect(done.session.classification?.subcategoryId).toBe(
      'healthcare.dental',
    );
    // The model's confidence never reaches the client.
    expect(JSON.stringify(done.session)).not.toMatch(/confidence/i);
    expect(
      done.session.analysis?.tasks.every((t) => t.status === 'completed'),
    ).toBe(true);
  });

  it('rejects a category/subcategory pair that does not belong together', async () => {
    expect(
      await codeOf(
        svc.confirmCategory(owner(), 'healthcare', 'salons_beauty.spa'),
      ),
    ).toBe('INVALID_CATEGORY');
  });

  it('confirming a category seeds the recommended modules and moves on', async () => {
    const r = await svc.confirmCategory(
      owner(),
      'healthcare',
      'healthcare.dental',
    );
    expect(['operations', 'team_locations']).toContain(r.session.step);
    expect(r.session.selectedModuleIds.length).toBeGreaterThan(0);
  });

  it('operations answers only keep real questions and real options', async () => {
    const { session } = await svc.get(owner());
    if (session.operationsQuestions.length === 0) return;
    const q = session.operationsQuestions[0];
    const r = await svc.saveOperations(owner(), {
      [q.id]: q.options[0].value,
      bogus: 'x',
    });
    expect(r.session.operationsAnswers.bogus).toBeUndefined();
    expect(r.session.operationsAnswers[q.id]).toBe(q.options[0].value);
    expect(r.session.step).toBe('team_locations');
  });

  it('team step validates its options and recommends a plan from the real plan limits', async () => {
    expect(
      await codeOf(
        svc.saveTeam(owner(), { teamSize: '9', locationsRange: '1' }),
      ),
    ).toBe('INVALID_TEAM');
    await svc.saveTeam(owner(), {
      teamSize: '6_15',
      locationsRange: '1',
      businessCountry: 'US',
      cityAddress: 'Phoenix, AZ',
    });
    const p = await svc.preview(owner());
    expect(p.recommendedPlanKey).toBe('professional'); // userLimit 15 covers a 6–15 team
    expect(p.plans.map((x) => x.key)).toEqual([
      'starter',
      'growth',
      'professional',
      'business',
    ]);
    expect(p.systemModules.map((s) => s.id)).toEqual([
      'sys.dashboard',
      'sys.settings',
    ]);
  });

  it('selection always pulls in the modules a module depends on', async () => {
    const r = await svc.saveSelection(owner(), ['mod.bookings']);
    expect(r.selectedModuleIds).toEqual(
      expect.arrayContaining(['mod.bookings', 'mod.crm', 'mod.catalogue']),
    );
  });

  it('provisioning writes the real business profile and sidebar, then completes', async () => {
    await svc.saveSelection(owner(), ['mod.bookings', 'mod.team']);
    await svc.startProvisioning(owner());
    const done = await waitFor(async () => {
      const r = await svc.get(owner());
      return r.session.provisioning?.status === 'done' ? r : null;
    });
    expect(done.completed).toBe(true);
    const b = await prisma.business.findUniqueOrThrow({
      where: { id: businessId },
    });
    expect(b.name).toBe('Lopez Dental Care');
    expect(b.phone).toBe('+15559876543');
    expect(b.country).toBe('US');
    expect(b.currency).toBe('USD');
    expect(b.city).toBe('Phoenix, AZ');
    expect(b.onboardingCompletedAt).not.toBeNull();
    const keys = b.enabledModules as string[];
    expect(keys).toEqual(
      expect.arrayContaining([
        'dashboard',
        'settings',
        'bookings',
        'customers',
        'products',
        'staff',
      ]),
    );
    expect(keys).not.toContain('inventory');
  });
});
