/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-argument -- free-form simulated provider messages */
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
import { GeminiLiveSocket } from './voice-gemini-live.adapter';

/** The real Gemini adapter, pointed at a local simulated Gemini Live server. */
class LocalGeminiGateway extends VoiceRealtimeGateway {
  providerUrl = '';
  seen: { url: string; headers: Record<string, string> }[] = [];
  protected openProviderSocket(model: string, apiKey: string) {
    return new GeminiLiveSocket(apiKey, model, undefined, (url, headers) => {
      this.seen.push({ url, headers });
      return new WebSocket(this.providerUrl, { headers });
    }) as unknown as WebSocket;
  }
}

describe('Voice websocket bridge on Gemini Live over Telnyx TeXML (real MySQL, simulated Gemini server)', () => {
  const prisma = new PrismaService();
  const config = new ConfigService({
    BACKEND_URL: 'https://voice.test/api/v1',
    TELEPHONY_PROVIDER: 'telnyx',
    TELNYX_API_KEY: 'telnyx-key-qa',
    TELNYX_STREAM_AUTH_TOKEN: 'stream-auth-qa',
    GEMINI_API_KEY: 'not-real-gemini',
  });
  const runtime = new VoiceRealtimeService(prisma, config, {
    checkGuardrails: jest.fn().mockResolvedValue(undefined),
  } as never);
  const tools = {
    execute: jest.fn().mockResolvedValue({
      status: 'ok',
      result: { services: [{ name: 'Haircut' }] },
    }),
  };
  let http: Server;
  let upstream: Server;
  let geminiServer: WebSocketServer;
  let gateway: LocalGeminiGateway;
  let address: string;
  let businessId: string;
  let versionId: string;
  let gemini: WebSocket;
  const geminiMessages: Record<string, any>[] = [];

  beforeAll(async () => {
    jest.spyOn(runtime, 'beginRecording').mockResolvedValue(undefined);
    await prisma.$connect();
    businessId = (
      await prisma.business.create({
        data: { name: 'Gemini socket QA', slug: `gsocket-${randomUUID()}` },
      })
    ).id;
    const agent = await prisma.voiceAiAgent.create({
      data: { businessId, name: 'Gemini agent', template: 'receptionist' },
    });
    versionId = (
      await prisma.voiceAiAgentVersion.create({
        data: {
          businessId,
          agentId: agent.id,
          version: 1,
          checksum: 'qa',
          config: {
            runtimeMode: 'realtime',
            toolPermissions: ['catalog'],
            realtimeVoice: 'puck',
          },
        },
      })
    ).id;
    http = createServer();
    upstream = createServer();
    geminiServer = new WebSocketServer({ server: upstream });
    geminiServer.on('connection', (ws) => {
      gemini = ws;
      ws.on('message', (data) => {
        const message = JSON.parse(decodeVoiceSocketMessage(data)) as Record<
          string,
          any
        >;
        geminiMessages.push(message);
        if (message.setup) ws.send(JSON.stringify({ setupComplete: {} }));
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
      tools as never,
      { realtimeTransition: jest.fn() } as never,
    );
    gateway.providerUrl = `ws://127.0.0.1:${(upstream.address() as AddressInfo).port}`;
    gateway.onApplicationBootstrap();
    address = `ws://127.0.0.1:${(http.address() as AddressInfo).port}${VOICE_MEDIA_PATH}`;
  });

  afterAll(async () => {
    gateway.onModuleDestroy();
    for (const ws of geminiServer.clients) ws.terminate();
    geminiServer.close();
    await Promise.all([
      new Promise<void>((resolve) => http.close(() => resolve())),
      new Promise<void>((resolve) => upstream.close(() => resolve())),
    ]);
    await prisma.voiceUsageRecord.deleteMany({ where: { businessId } });
    await prisma.aiCallLog.deleteMany({ where: { businessId } });
    await prisma.voiceRealtimeSession.deleteMany({ where: { businessId } });
    await prisma.phoneCall.deleteMany({ where: { businessId } });
    await prisma.voiceAiAgentVersion.deleteMany({ where: { businessId } });
    await prisma.voiceAiAgent.deleteMany({ where: { businessId } });
    await prisma.auditLog.deleteMany({ where: { businessId } });
    await prisma.business.delete({ where: { id: businessId } });
    await prisma.$disconnect();
  });

  async function waitFor(predicate: () => boolean | Promise<boolean>) {
    const until = Date.now() + 4000;
    while (!(await predicate())) {
      if (Date.now() > until)
        throw new Error('Expected socket event was not observed');
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  it('answers a call on Gemini Live: setup, audio both ways, a tool call, transcripts and priced usage', async () => {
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
      'acct-uuid-qa',
    );
    expect(xml).toContain('<Connect><Stream');
    expect(xml).toContain('bidirectionalMode="rtp" bidirectionalCodec="PCMU"');
    const sessionId = xml.match(/name="sessionId" value="([^"]+)"/)![1];
    const token = xml.match(/name="token" value="([^"]+)"/)![1];
    expect(
      (
        await prisma.voiceRealtimeSession.findUniqueOrThrow({
          where: { id: sessionId },
        })
      ).model,
    ).toBe('gemini-3.8-live');
    const peer = new WebSocket(address, {
      headers: { 'x-telnyx-streaming-auth-token': 'stream-auth-qa' },
    });
    const received: Record<string, any>[] = [];
    peer.on('message', (data) =>
      received.push(
        JSON.parse(decodeVoiceSocketMessage(data)) as Record<string, any>,
      ),
    );
    await once(peer, 'open');
    peer.send(JSON.stringify({ event: 'connected', version: '1.0.0' }));
    peer.send(
      JSON.stringify({
        event: 'start',
        stream_id: 'stream-gemini',
        start: {
          call_control_id: 'v3:control-gemini',
          custom_parameters: {
            sessionId,
            token,
            callSid: call.callSid,
            accountSid: 'acct-uuid-qa',
          },
          media_format: { encoding: 'PCMU', sample_rate: 8000, channels: 1 },
        },
      }),
    );
    await waitFor(() => geminiMessages.some((m) => m.setup));
    const setup = geminiMessages.find((m) => m.setup)!.setup;
    expect(setup.model).toBe('models/gemini-3.8-live');
    expect(setup.generationConfig.responseModalities).toEqual(['AUDIO']);
    expect(
      setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig
        .voiceName,
    ).toBe('Puck');
    expect(setup.tools[0].functionDeclarations[0]).toMatchObject({
      name: 'catalog',
      behavior: 'BLOCKING',
    });
    expect(setup.inputAudioTranscription).toEqual({});
    // The key travels in a header, never in the address.
    expect(gateway.seen[0].headers['x-goog-api-key']).toBe('not-real-gemini');
    expect(gateway.seen[0].url).not.toContain('not-real-gemini');

    const phoneAudio = Buffer.alloc(160, 0xff).toString('base64');
    peer.send(
      JSON.stringify({
        event: 'media',
        media: { timestamp: '1000', payload: phoneAudio },
      }),
    );
    await waitFor(() => geminiMessages.some((m) => m.realtimeInput?.audio));
    const sent = geminiMessages.find((m) => m.realtimeInput?.audio)!
      .realtimeInput.audio;
    expect(sent.mimeType).toBe('audio/pcm;rate=8000');
    expect(Buffer.from(sent.data, 'base64').length).toBe(320);

    // The caller asks; Gemini calls a tool first.
    gemini.send(
      JSON.stringify({
        serverContent: { inputTranscription: { text: 'What do you offer?' } },
      }),
    );
    gemini.send(
      JSON.stringify({
        toolCall: {
          functionCalls: [{ id: 'call-1', name: 'catalog', args: {} }],
        },
      }),
    );
    await waitFor(() => geminiMessages.some((m) => m.toolResponse));
    expect(tools.execute).toHaveBeenCalledWith(
      sessionId,
      'call-1',
      'catalog',
      {},
      false,
    );
    expect(
      geminiMessages.find((m) => m.toolResponse)!.toolResponse
        .functionResponses[0],
    ).toMatchObject({ id: 'call-1', name: 'catalog' });

    // Then it speaks: 24 kHz PCM in, 8 kHz mu-law out to the phone.
    const pcm = Buffer.alloc(960);
    for (let i = 0; i < 480; i++) pcm.writeInt16LE(2000, i * 2);
    gemini.send(
      JSON.stringify({
        serverContent: {
          modelTurn: {
            parts: [
              {
                inlineData: {
                  mimeType: 'audio/pcm;rate=24000',
                  data: pcm.toString('base64'),
                },
              },
            ],
          },
          outputTranscription: { text: 'We offer haircuts.' },
        },
      }),
    );
    await waitFor(() => received.some((e) => e.event === 'media'));
    const media = received.find((e) => e.event === 'media')!;
    expect(media.streamSid).toBeUndefined();
    expect(Buffer.from(media.media.payload, 'base64').length).toBe(160);

    gemini.send(
      JSON.stringify({
        serverContent: { turnComplete: true },
        usageMetadata: {
          promptTokenCount: 300,
          responseTokenCount: 60,
          promptTokensDetails: [
            { modality: 'AUDIO', tokenCount: 250 },
            { modality: 'TEXT', tokenCount: 50 },
          ],
          responseTokensDetails: [{ modality: 'AUDIO', tokenCount: 60 }],
        },
      }),
    );
    await waitFor(() => received.some((e) => e.event === 'mark'));
    await waitFor(
      async () =>
        (await prisma.voiceUsageRecord.count({
          where: { callId: call.id, state: 'estimated' },
        })) === 1,
    );
    const usage = await prisma.voiceUsageRecord.findFirstOrThrow({
      where: { callId: call.id, state: 'estimated' },
    });
    expect(usage.provider).toBe('gemini');
    expect(usage.eventKey.startsWith('gemini:realtime:')).toBe(true);
    expect(Number(usage.cost)).toBeCloseTo(
      (250 * 3 + 50 * 0.75 + 60 * 12) / 1_000_000,
      5,
    );

    // A barge-in clears what the phone is still playing.
    gemini.send(JSON.stringify({ serverContent: { interrupted: true } }));
    await waitFor(() => received.some((e) => e.event === 'clear'));

    peer.send(JSON.stringify({ event: 'stop' }));
    await once(peer, 'close');
    const session = await prisma.voiceRealtimeSession.findUniqueOrThrow({
      where: { id: sessionId },
    });
    expect(session.status).toBe('completed');
    const saved = await prisma.phoneCall.findUniqueOrThrow({
      where: { id: call.id },
    });
    const transcript = JSON.stringify(saved.transcript);
    expect(transcript).toContain('What do you offer?');
    expect(transcript).toContain('We offer haircuts.');
  });
});
