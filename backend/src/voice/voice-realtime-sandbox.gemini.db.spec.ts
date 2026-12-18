import { randomUUID } from 'crypto';
import { once } from 'events';
import { AddressInfo } from 'net';
import WebSocket, { WebSocketServer } from 'ws';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { VoiceRealtimeSandboxService } from './voice-realtime-sandbox.service';
import { decodeVoiceSocketMessage } from './voice-realtime.protocol';

class LocalGeminiSandbox extends VoiceRealtimeSandboxService {
  port = 0;
  protected geminiSocket() {
    return new WebSocket(`ws://127.0.0.1:${this.port}`);
  }
}

type Setup = {
  model: string;
  generationConfig: {
    responseModalities: string[];
    speechConfig: {
      voiceConfig: { prebuiltVoiceConfig: { voiceName: string } };
    };
  };
};

describe('Owner voice test and preview on Gemini Live (MySQL, simulated Gemini server)', () => {
  const prisma = new PrismaService();
  const server = new WebSocketServer({ port: 0 });
  const sandbox = new LocalGeminiSandbox(
    prisma,
    new ConfigService({ GEMINI_API_KEY: 'qa-only' }),
    { checkGuardrails: jest.fn().mockResolvedValue(undefined) } as never,
  );
  const setups: Setup[] = [];
  let businessId: string;
  let versionId: string;

  beforeAll(async () => {
    if (!server.address()) await once(server, 'listening');
    sandbox.port = (server.address() as AddressInfo).port;
    server.on('connection', (ws) =>
      ws.on('message', (raw) => {
        const message = JSON.parse(decodeVoiceSocketMessage(raw)) as {
          setup?: Setup;
          clientContent?: unknown;
        };
        if (message.setup) {
          setups.push(message.setup);
          ws.send(JSON.stringify({ setupComplete: {} }));
        } else if (message.clientContent) {
          ws.send(
            JSON.stringify({
              serverContent: {
                modelTurn: {
                  parts: [
                    {
                      inlineData: {
                        mimeType: 'audio/pcm;rate=24000',
                        data: Buffer.from([0, 0, 1, 0, 2, 0]).toString(
                          'base64',
                        ),
                      },
                    },
                  ],
                },
                outputTranscription: { text: 'We open at nine.' },
              },
            }),
          );
          ws.send(
            JSON.stringify({
              serverContent: { turnComplete: true },
              usageMetadata: {
                promptTokenCount: 100,
                responseTokenCount: 40,
                promptTokensDetails: [{ modality: 'TEXT', tokenCount: 100 }],
                responseTokensDetails: [{ modality: 'AUDIO', tokenCount: 40 }],
              },
            }),
          );
        }
      }),
    );
    await prisma.$connect();
    businessId = (
      await prisma.business.create({
        data: { name: 'Gemini sandbox', slug: `g-sandbox-${randomUUID()}` },
      })
    ).id;
    const agent = await prisma.voiceAiAgent.create({
      data: { businessId, name: 'QA', template: 'receptionist' },
    });
    versionId = (
      await prisma.voiceAiAgentVersion.create({
        data: {
          businessId,
          agentId: agent.id,
          version: 1,
          checksum: 'qa',
          config: { runtimeMode: 'realtime' },
        },
      })
    ).id;
  });

  afterAll(async () => {
    for (const ws of server.clients) ws.terminate();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await prisma.voiceUsageRecord.deleteMany({ where: { businessId } });
    await prisma.aiCallLog.deleteMany({ where: { businessId } });
    await prisma.auditLog.deleteMany({ where: { businessId } });
    await prisma.voiceAiAgentVersion.deleteMany({ where: { businessId } });
    await prisma.voiceAiAgent.deleteMany({ where: { businessId } });
    await prisma.business.delete({ where: { id: businessId } });
    await prisma.$disconnect();
  });

  it('offers the Gemini voices to owners', () => {
    expect(sandbox.liveVoices()).toContain('kore');
    expect(sandbox.liveVoices()).not.toContain('marin');
  });

  it('answers the test chat with what the live voice said, and records priced usage', async () => {
    const result = await sandbox.test(
      businessId,
      versionId,
      'Only real facts',
      'When do you open?',
      64,
    );
    expect(result.content[0].text).toBe('We open at nine.');
    expect(result).toMatchObject({ inputTokens: 100, outputTokens: 40 });
    expect(setups[0].model).toBe('models/gemini-3.8-live');
    const usage = await prisma.voiceUsageRecord.findFirstOrThrow({
      where: { businessId, unit: 'sandbox_realtime_tokens' },
    });
    expect(usage).toMatchObject({ provider: 'gemini', state: 'estimated' });
    expect(Number(usage.cost)).toBeCloseTo(
      (100 * 0.75 + 40 * 12) / 1_000_000,
      6,
    );
  });

  it('returns a 24 kHz voice preview in the chosen voice', async () => {
    const result = await sandbox.previewVoice(
      businessId,
      'qa-owner',
      versionId,
      'kore',
    );
    expect(result).toMatchObject({ voice: 'kore', sampleRate: 24000 });
    expect(Buffer.from(result.audioBase64, 'base64')).toEqual(
      Buffer.from([0, 0, 1, 0, 2, 0]),
    );
    expect(
      setups[1].generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig
        .voiceName,
    ).toBe('Kore');
    expect(
      await prisma.auditLog.count({
        where: { businessId, action: 'voice.ai_agent_voice_previewed' },
      }),
    ).toBe(1);
  });
});
