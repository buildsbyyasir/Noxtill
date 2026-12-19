import axios from 'axios';
import { ConfigService } from '@nestjs/config';
import { SmsService } from './sms.service';
import { isolatedConfig } from '../../common/testing/isolated-config';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('SmsService (BE-017)', () => {
  it('posts to the Twilio Messages API and returns the SID as providerRef', async () => {
    mockedAxios.post.mockResolvedValue({ data: { sid: 'SM123' } });
    const config = new ConfigService({
      TWILIO_ACCOUNT_SID: 'AC123',
      TWILIO_AUTH_TOKEN: 'secret',
      TWILIO_FROM_NUMBER: '+10000000000',
    });
    const service = new SmsService(config);

    const result = await service.send({
      to: '+19999999999',
      text: 'hello',
      templateKey: 'owner_alert',
      locale: 'en',
      businessId: 'biz-1',
    });

    expect(result.providerRef).toBe('SM123');
    // eslint-disable-next-line @typescript-eslint/unbound-method -- jest.Mocked method reference, not a real `this`-bound call
    expect(mockedAxios.post).toHaveBeenCalledWith(
      expect.stringContaining('/Accounts/AC123/Messages.json'),
      expect.any(URLSearchParams),
      expect.objectContaining({
        auth: { username: 'AC123', password: 'secret' },
      }),
    );
  });

  describe('with TELEPHONY_PROVIDER=telnyx', () => {
    afterEach(() => mockedAxios.post.mockReset());

    it('posts to the Telnyx Messages API with a bearer key and returns the message id', async () => {
      mockedAxios.post.mockResolvedValue({ data: { data: { id: 'msg-1' } } });
      const config = isolatedConfig({
        TELEPHONY_PROVIDER: 'telnyx',
        TELNYX_API_KEY: 'KEY-test',
        TELNYX_FROM_NUMBER: '+16025550100',
        TELNYX_MESSAGING_PROFILE_ID: 'profile-1',
      });
      const service = new SmsService(config);

      const result = await service.send({
        to: '+19999999999',
        text: 'hello',
        templateKey: 'owner_alert',
        locale: 'en',
        businessId: 'biz-1',
      });

      expect(result.providerRef).toBe('msg-1');
      // eslint-disable-next-line @typescript-eslint/unbound-method -- jest.Mocked method reference, not a real `this`-bound call
      expect(mockedAxios.post).toHaveBeenCalledWith(
        'https://api.telnyx.com/v2/messages',
        {
          to: '+19999999999',
          text: 'hello',
          from: '+16025550100',
          messaging_profile_id: 'profile-1',
        },
        { headers: { Authorization: 'Bearer KEY-test' } },
      );
    });

    it('refuses to send (no provider call) when Telnyx is not configured', async () => {
      const service = new SmsService(
        isolatedConfig({ TELEPHONY_PROVIDER: 'telnyx' }),
      );
      await expect(
        service.send({
          to: '+19999999999',
          text: 'hello',
          templateKey: 'owner_alert',
          locale: 'en',
          businessId: 'biz-1',
        }),
      ).rejects.toThrow('Telnyx SMS is not configured');
      // eslint-disable-next-line @typescript-eslint/unbound-method -- jest.Mocked method reference, not a real `this`-bound call
      expect(mockedAxios.post).not.toHaveBeenCalled();
    });
  });
});
