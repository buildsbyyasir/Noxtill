import axios from 'axios';
import { ConfigService } from '@nestjs/config';
import {
  MetaAdLibraryService,
  publicAdLibraryUrl,
} from './meta-ad-library.service';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('MetaAdLibraryService', () => {
  const config = (token?: string) =>
    ({ get: jest.fn(() => token) }) as unknown as ConfigService;

  afterEach(() => jest.resetAllMocks());

  it('returns no ads and makes no call when the access token is not set', async () => {
    const service = new MetaAdLibraryService(config(undefined));
    await expect(service.fetchAds('123')).resolves.toEqual([]);
    // eslint-disable-next-line @typescript-eslint/unbound-method -- jest mock, not a real method
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  it('never passes Meta’s token-bearing snapshot link to the client', async () => {
    mockedAxios.get.mockResolvedValue({
      data: {
        data: [
          {
            id: '987654321',
            page_name: 'Rival Co',
            ad_creative_bodies: ['Spring sale'],
            ad_snapshot_url:
              'https://www.facebook.com/ads/archive/render_ad/?id=987654321&access_token=SECRET',
            ad_delivery_start_time: '2026-12-01',
          },
        ],
      },
    });
    const service = new MetaAdLibraryService(config('SECRET'));
    const ads = await service.fetchAds('123');
    expect(ads).toEqual([
      {
        adArchiveId: '987654321',
        pageName: 'Rival Co',
        body: 'Spring sale',
        snapshotUrl: 'https://www.facebook.com/ads/library/?id=987654321',
        startedAt: '2026-12-01',
        endedAt: null,
      },
    ]);
    expect(JSON.stringify(ads)).not.toContain('SECRET');
  });

  it('builds no link for an ad id that is not a plain number', () => {
    expect(publicAdLibraryUrl('12&x=1')).toBeNull();
  });
});
