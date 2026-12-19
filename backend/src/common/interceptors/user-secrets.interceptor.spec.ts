import { stripUserSecrets } from './user-secrets.interceptor';

describe('stripUserSecrets (LEDGER B1)', () => {
  it('removes secrets from a nested raw User row', () => {
    const body = {
      data: [
        {
          id: 'o1',
          total: 10,
          createdAt: new Date('2026-01-01'),
          staffUser: {
            id: 'bu1',
            user: {
              id: 'u1',
              name: 'Sam',
              email: 's@example.test',
              passwordHash: '$2b$12$abc',
              totpSecretEnc: 'enc',
              totpLastStep: 5,
              recoveryCodes: ['h1'],
              passwordHistory: ['h0'],
            },
          },
        },
      ],
    };
    stripUserSecrets(body);
    expect(body.data[0].staffUser.user).toEqual({
      id: 'u1',
      name: 'Sam',
      email: 's@example.test',
    });
    expect(body.data[0].createdAt).toBeInstanceOf(Date);
  });

  it('keeps a recoveryCodes list that is not part of a User row', () => {
    const body = { recoveryCodes: ['AAAA-BBBB'], otpauthUrl: 'otpauth://x' };
    stripUserSecrets(body);
    expect(body.recoveryCodes).toEqual(['AAAA-BBBB']);
  });

  it('leaves primitives, null and class instances alone', () => {
    expect(stripUserSecrets(null)).toBeNull();
    expect(stripUserSecrets('x')).toBe('x');
    class Box {
      passwordHash = 'kept-not-a-response-row';
    }
    const box = new Box();
    stripUserSecrets({ box });
    expect(box.passwordHash).toBe('kept-not-a-response-row');
  });
});
