import { randomUUID } from 'crypto';
import { createServer, Server } from 'http';
import { AddressInfo } from 'net';
import { once } from 'events';
import { ConfigService } from '@nestjs/config';
import WebSocket, { WebSocketServer } from 'ws';
import { PrismaService } from '../prisma/prisma.service';
import { VoiceRealtimeGateway } from './voice-realtime.gateway';
import { VoiceRealtimeService } from './voice-realtime.service';
import {
  VOICE_MEDIA_PATH,
  decodeVoiceSocketMessage,
} from './voice-realtime.protocol';

class LocalGeminiGateway extends VoiceRealtimeGateway {
  providerUrl = '';
  apiKeys: string[] = [];
  protected openGeminiSocket(apiKey: string) {
    this.apiKeys.push(apiKey);
    return new WebSocket(this.providerUrl);
  }
  protected openProviderSocket(): WebSocket {
    throw new Error('OpenAI must not be used when Gemini is selected');
  }
}

describe('Voice websocket bridge to Gemini Live over Telnyx (real MySQL, simulated Gemini)', () => {
  const prisma = new PrismaService();
  const config = new ConfigService({
    BACKEND_URL: 'https://voice.test/api/v1',
    TELEPHONY_PROVIDER: 'telnyx',
    TELNYX_API_KEY: 'telnyx-key-qa',
    TELNYX_STREAM_AUTH_TOKEN: 'stream-auth-qa',
    VOICE_AI_PROVIDER: 'gemini',
    GEMINI_API_KEY: 'gemini-key-qa',
    GEMINI_LIVE_VOICE: 'Kore',
  });
  const runtime = new VoiceRealtimeService(prisma, config, {
    checkGuardrails: jest.fn().mockResolvedValue(undefined),
  } as never);
  let http: Server;
  let upstream: Server;
  let providerServer: WebSocketServer;
  let gateway: LocalGeminiGateway;
  let address: string;
  let businessId: string;
  let versionId: string;
  let provider: WebSocket;
  const providerEvents: Record<string, unknown>[] = [];

  beforeAll(async () => {
    jest.spyOn(runtime, 'beginRecording').mockResolvedValue(undefined);
    await prisma.$connect();
    businessId = (
      await prisma.business.create({
        data: { name: 'Gemini socket QA', slug: `gsocket-${randomUUID()}` },
      })
    ).id;
    const agent = await prisma.voiceAiAgent.create({
      data: { businessId, name: 'Socket agent', template: 'receptionist' },
    });
    versionId = (
      await prisma.voiceAiAgentVersion.create({
        data: {
          businessId,
          agentId: agent.id,
          version: 1,
          checksum: 'qa',
          config: { runtimeMode: 'realtime', toolPermissions: [] },
        },
      })
    ).id;
    http = createServer();
    upstream = createServer();
    providerServer = new WebSocketServer({ server: upstream });
    providerServer.on('connection', (ws) => {
      provider = ws;
      ws.on('message', (data) => {
        const event = JSON.parse(decodeVoiceSocketMessage(data)) as Record<
          string,
          unknown
        >;
        providerEvents.push(event);
        // Gemini answers its setup message, and sends JSON as binary frames.
        if (event.setup)
          ws.send(Buffer.from(JSON.stringify({ setupComplete: {} })));
      });
    });
    await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
    await new Promise<void>((resolve) =>
      upstream.listen(0, '127.0.0.1', resolve),
    );
    gateway = new LocalGeminiGateway(
      { httpAdapter: { getHttpServer: () => http } } as never,
      config,
      runtime,
      { execute: jest.fn() } as never,
      { realtimeTransition: jest.fn() } as never,
    );
    gateway.providerUrl = `ws://127.0.0.1:${(upstream.address() as AddressInfo).port}`;
    gateway.onApplicationBootstrap();
    address = `ws://127.0.0.1:${(http.address() as AddressInfo).port}${VOICE_MEDIA_PATH}`;
  });

  afterAll(async () => {
    gateway.onModuleDestroy();
    for (const ws of providerServer.clients) ws.terminate();
    providerServer.close();
    await Promise.all([
      new Promise<void>((resolve) => http.close(() => resolve())),
      new Promise<void>((resolve) => upstream.close(() => resolve())),
    ]);
    await prisma.voiceUsageRecord.deleteMany({ where: { businessId } });
    await prisma.aiCallLog.deleteMany({ where: { businessId } });
    await prisma.phoneCall.deleteMany({ where: { businessId } });
    await prisma.voiceAiAgentVersion.deleteMany({ where: { businessId } });
    await prisma.voiceAiAgent.deleteMany({ where: { businessId } });
    await prisma.auditLog.deleteMany({ where: { businessId } });
    await prisma.business.delete({ where: { id: businessId } });
    await prisma.$disconnect();
  });

  async function waitFor(predicate: () => boolean) {
    const until = Date.now() + 4000;
    while (!predicate()) {
      if (Date.now() > until)
        throw new Error('Expected socket event was not observed');
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  it('answers a Telnyx call with Gemini Live, transcoding audio both ways', async () => {
    const call = await prisma.phoneCall.create({
      data: {
        businessId,
        voiceAgentVersionId: versionId,
        callSid: `v3:${randomUUID()}`,
        fromNumber: '+15555550112',
        recordingConsentStatus: 'granted',
      },
    });
    const xml = await runtime.maybeConnect(
      '<Response><Record /></Response>',
      call.callSid,
    );
    const sessionId = xml.match(/name="sessionId" value="([^"]+)"/)![1];
    const token = xml.match(/name="token" value="([^"]+)"/)![1];

    const peer = new WebSocket(address, {
      headers: { 'x-telnyx-streaming-auth-token': 'stream-auth-qa' },
    });
    const received: Record<string, unknown>[] = [];
    peer.on('message', (data) =>
      received.push(
        JSON.parse(decodeVoiceSocketMessage(data)) as Record<string, unknown>,
      ),
    );
    await once(peer, 'open');
    peer.send(
      JSON.stringify({
        event: 'start',
        stream_id: 'stream-gemini',
        start: {
          call_control_id: 'v3:control-gemini',
          custom_parameters: { sessionId, token, callSid: call.callSid },
          media_format: { encoding: 'PCMU', sample_rate: 8000, channels: 1 },
        },
      }),
    );
    await waitFor(() => providerEvents.some((e) => e.setup));
    expect(gateway.apiKeys).toEqual(['gemini-key-qa']);
    const setup = providerEvents.find((e) => e.setup)!.setup as Record<
      string,
      unknown
    >;
    expect(setup.model).toBe('models/gemini-3.8-live');
    expect(setup.generationConfig).toEqual({
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
      },
    });
    expect(setup.inputAudioTranscription).toEqual({});

    // Caller audio: 160 bytes of 8 kHz µ-law become 640 bytes of 16 kHz PCM.
    peer.send(
      JSON.stringify({
        event: 'media',
        stream_id: 'stream-gemini',
        media: {
          track: 'inbound',
          timestamp: '20',
          payload: Buffer.alloc(160, 0xff).toString('base64'),
        },
      }),
    );
    await waitFor(() => providerEvents.some((e) => e.realtimeInput));
    const input = (
      providerEvents.find((e) => e.realtimeInput)!.realtimeInput as {
        audio: { data: string; mimeType: string };
      }
    ).audio;
    expect(input.mimeType).toBe('audio/pcm;rate=16000');
    expect(Buffer.from(input.data, 'base64').length).toBe(640);

    // Gemini's 24 kHz PCM reply reaches the caller as 8 kHz µ-law (a third as many samples).
    provider.send(
      JSON.stringify({
        serverContent: { inputTranscription: { text: 'Hello?' } },
      }),
    );
    provider.send(
      JSON.stringify({
        serverContent: {
          modelTurn: {
            parts: [
              {
                inlineData: {
                  mimeType: 'audio/pcm;rate=24000',
                  data: Buffer.alloc(960).toString('base64'),
                },
              },
            ],
          },
          outputTranscription: { text: 'Hi, how can I help?' },
        },
      }),
    );
    await waitFor(() => received.some((e) => e.event === 'media'));
    const outbound = received.find((e) => e.event === 'media') as {
      media: { payload: string };
    };
    expect(outbound).toEqual({ event: 'media', media: outbound.media });
    expect(Buffer.from(outbound.media.payload, 'base64')).toEqual(
      Buffer.alloc(160, 0xff),
    );

    provider.send(
      JSON.stringify({
        serverContent: { turnComplete: true },
        usageMetadata: {
          promptTokenCount: 30,
          responseTokenCount: 50,
          totalTokenCount: 80,
        },
      }),
    );
    await waitFor(() => received.some((e) => e.event === 'mark'));
    let usage = null as Awaited<
      ReturnType<typeof prisma.voiceUsageRecord.findFirst>
    >;
    const until = Date.now() + 4000;
    while (usage?.state !== 'unpriced' && Date.now() < until) {
      usage = await prisma.voiceUsageRecord.findFirst({
        where: { businessId, callId: call.id },
      });
      if (usage?.state !== 'unpriced')
        await new Promise((r) => setTimeout(r, 20));
    }
    expect(usage).toMatchObject({
      provider: 'google',
      unit: 'realtime_tokens',
      eventKey: 'google:realtime:gemini-turn-1',
      state: 'unpriced',
    });
    expect(Number(usage!.quantity)).toBe(80);
    const transcript = (
      await prisma.phoneCall.findUniqueOrThrow({ where: { id: call.id } })
    ).transcript as { role?: string; text?: string }[];
    expect(transcript).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ text: 'Hello?' }),
        expect.objectContaining({ text: 'Hi, how can I help?' }),
      ]),
    );

    peer.send(JSON.stringify({ event: 'stop', stream_id: 'stream-gemini' }));
    await once(peer, 'close');
    const session = await prisma.voiceRealtimeSession.findUniqueOrThrow({
      where: { id: sessionId },
    });
    expect(session.status).toBe('completed');
    expect(session.model).toBe('gemini-3.8-live');
    expect(session.errorCode).toBeNull();
  });
});
