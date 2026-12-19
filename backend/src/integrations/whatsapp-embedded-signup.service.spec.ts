import { findMetaAppSubscription } from './whatsapp-embedded-signup.service';

describe('findMetaAppSubscription', () => {
  const appId = '1483427100424014';

  it('recognizes the Meta WhatsApp subscribed_apps response shape', () => {
    expect(
      findMetaAppSubscription(
        [
          {
            whatsapp_business_api_data: {
              id: appId,
              name: 'Noxtill',
              link: 'https://www.facebook.com/app-id',
            },
          },
        ],
        appId,
      ),
    ).toEqual({
      whatsapp_business_api_data: {
        id: appId,
        name: 'Noxtill',
        link: 'https://www.facebook.com/app-id',
      },
    });
  });

  it('does not treat app-level webhook fields as WABA subscription evidence', () => {
    const legacyResponse = [
      { id: appId, subscribed_fields: ['messages'] },
    ] as unknown as Parameters<typeof findMetaAppSubscription>[0];
    expect(
      // Older assumption: WABA subscribed_apps returns id and fields
      // directly. Meta instead nests the WhatsApp app ID.
      findMetaAppSubscription(legacyResponse, appId),
    ).toBeUndefined();
  });

  it('rejects an app subscription for a different Meta app', () => {
    expect(
      findMetaAppSubscription(
        [{ whatsapp_business_api_data: { id: 'different-app' } }],
        appId,
      ),
    ).toBeUndefined();
  });

  it('rejects missing subscription data', () => {
    expect(findMetaAppSubscription(undefined, appId)).toBeUndefined();
  });
});
