import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { updateLiveCall } from './voice-rest';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

const config = (values: Record<string, string>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;

describe('updateLiveCall', () => {
  beforeEach(() => {
    mockedAxios.post.mockReset();
    mockedAxios.post.mockResolvedValue({ data: {} });
  });

  it('updates a Telnyx call under the account UUID the call webhook sent', async () => {
    await updateLiveCall(
      config({ TELEPHONY_PROVIDER: 'telnyx', TELNYX_API_KEY: 'key-qa' }),
      'v3:call-qa',
      '<Response><Hangup/></Response>',
      'acct-from-webhook',
    );
    const [url, body, options] = mockedAxios.post.mock.calls[0];
    expect(url).toBe(
      'https://api.telnyx.com/v2/texml/Accounts/acct-from-webhook/Calls/v3%3Acall-qa',
    );
    expect(new URLSearchParams(body as string).get('Texml')).toBe(
      '<Response><Hangup/></Response>',
    );
    expect(options?.headers?.Authorization).toBe('Bearer key-qa');
  });

  it('falls back to TELNYX_ACCOUNT_ID when no account UUID came with the call', async () => {
    await updateLiveCall(
      config({
        TELEPHONY_PROVIDER: 'telnyx',
        TELNYX_API_KEY: 'key-qa',
        TELNYX_ACCOUNT_ID: 'acct-from-config',
      }),
      'call-qa',
      '<Response/>',
    );
    expect(mockedAxios.post.mock.calls[0][0]).toBe(
      'https://api.telnyx.com/v2/texml/Accounts/acct-from-config/Calls/call-qa',
    );
  });

  it('keeps Twilio on its Calls resource with TwiML', async () => {
    await updateLiveCall(
      config({ TWILIO_ACCOUNT_SID: 'AC-qa', TWILIO_AUTH_TOKEN: 'token-qa' }),
      'CA-qa',
      '<Response/>',
      'ignored',
    );
    const [url, body] = mockedAxios.post.mock.calls[0];
    expect(url).toBe(
      'https://api.twilio.com/2010-04-01/Accounts/AC-qa/Calls/CA-qa.json',
    );
    expect(new URLSearchParams(body as string).get('Twiml')).toBe(
      '<Response/>',
    );
  });
});
