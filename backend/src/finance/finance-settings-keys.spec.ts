import { assertKnownSettingsKeys } from './finance-settings.service';

describe('assertKnownSettingsKeys (LEDGER F6)', () => {
  it('accepts real settings, including free-form expenseMap entries', () => {
    expect(() =>
      assertKnownSettingsKeys({
        posting: { softClose: false },
        sod: { sod1: true },
        expenseMap: { anyCategory: '6100' },
        departments: ['Kitchen'],
      }),
    ).not.toThrow();
  });

  it('refuses an unknown top-level key or section key', () => {
    expect(() => assertKnownSettingsKeys({ bogusKey: 1 })).toThrow(
      'Unknown setting: bogusKey.',
    );
    expect(() =>
      assertKnownSettingsKeys({ posting: { softClos: true } }),
    ).toThrow('Unknown setting: posting.softClos.');
  });

  it('refuses a patch that is not an object', () => {
    expect(() => assertKnownSettingsKeys([])).toThrow('must be an object');
  });
});
