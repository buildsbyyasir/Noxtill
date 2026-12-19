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

class LocalProviderGateway extends VoiceRealtimeGateway {
  providerUrl = '';
  protected openProviderSocket() {
    return new WebSocket(this.providerUrl);
  }
}

describe('Voice websocket bridge over Telnyx TeXML streams (real MySQL, simulated AI provider)', () => {
  const prisma = new PrismaService();
  const config = new ConfigService({
    BACKEND_URL: 'https://voice.test/api/v1',
    TELEPHONY_PROVIDER: 'telnyx',
    TELNYX_API_KEY: 'telnyx-key-qa',
    TELNYX_STREAM_AUTH_TOKEN: 'stream-auth-qa',
    OPENAI_API_KEY: 'not-real',
  });
  const runtime = new VoiceRealtimeService(prisma, config, {
    checkGuardrails: jest.fn().mockResolvedValue(undefined),
  } as never);
  let http: Server;
  let upstream: Server;
  let providerServer: WebSocketServer;
  let gateway: LocalProviderGateway;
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
        data: { name: 'Telnyx socket QA', slug: `tsocket-${randomUUID()}` },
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
        if (event.type === 'session.update')
          ws.send(JSON.stringify({ type: 'session.updated' }));
      });
      ws.send(JSON.stringify({ type: 'session.created' }));
    });
    await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
    await new Promise<void>((resolve) =>
      upstream.listen(0, '127.0.0.1', resolve),
    );
    gateway = new LocalProviderGateway(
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

  it('rejects an upgrade without the configured streaming auth token', async () => {
    const ws = new WebSocket(address);
    const error = await new Promise<Error>((resolve) =>
      ws.once('error', resolve),
    );
    expect(error.message).toContain('403');
    expect(providerServer.clients.size).toBe(0);
  });

  it('asks TeXML for a two-way PCMU stream and bridges Telnyx frames to the AI', async () => {
    const call = await prisma.phoneCall.create({
      data: {
        businessId,
        voiceAgentVersionId: versionId,
        callSid: `v3:${randomUUID()}`,
        fromNumber: '+15555550111',
        recordingConsentStatus: 'granted',
      },
    });
    const xml = await runtime.maybeConnect(
      '<Response><Record /></Response>',
      call.callSid,
      'f5586561-8ff0-4291-a51b-c7dfe4139ff9',
    );
    expect(xml).toContain('bidirectionalMode="rtp"');
    expect(xml).toContain(
      'name="accountSid" value="f5586561-8ff0-4291-a51b-c7dfe4139ff9"',
    );
    expect(xml).toContain('bidirectionalCodec="PCMU"');
    expect(xml).toContain(`name="callSid" value="${call.callSid}"`);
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
    peer.send(JSON.stringify({ event: 'connected', version: '1.0.0' }));
    peer.send(
      JSON.stringify({
        event: 'start',
        sequence_number: '1',
        stream_id: 'stream-qa',
        start: {
          user_id: 'user-qa',
          call_control_id: 'v3:control-qa',
          custom_parameters: { sessionId, token, callSid: call.callSid },
          media_format: { encoding: 'PCMU', sample_rate: 8000, channels: 1 },
        },
      }),
    );
    await waitFor(() =>
      providerEvents.some((e) => e.type === 'session.update'),
    );
    const audio = Buffer.alloc(800).toString('base64');
    peer.send(
      JSON.stringify({
        event: 'media',
        stream_id: 'stream-qa',
        media: { track: 'inbound', timestamp: '1000', payload: audio },
      }),
    );
    await waitFor(() =>
      providerEvents.some((e) => e.type === 'input_audio_buffer.append'),
    );
    provider.send(
      JSON.stringify({
        type: 'response.output_audio.delta',
        item_id: 'answer-1',
        delta: audio,
      }),
    );
    await waitFor(() => received.some((e) => e.event === 'media'));
    const outbound = received.find((e) => e.event === 'media')!;
    expect(outbound).toEqual({ event: 'media', media: { payload: audio } });

    peer.send(JSON.stringify({ event: 'stop', stream_id: 'stream-qa' }));
    await once(peer, 'close');
    const session = await prisma.voiceRealtimeSession.findUniqueOrThrow({
      where: { id: sessionId },
    });
    expect(session.status).toBe('completed');
    expect(session.streamSid).toBe('stream-qa');
    expect(session.model).toBe('gpt-realtime-2.1');
  });
});
