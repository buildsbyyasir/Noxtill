import {
  GeminiLiveBridge,
  Pcm24kDownsampler,
  UlawUpsampler,
  linearToUlaw,
  ulawToLinear,
} from './gemini-live.bridge';

describe('G.711 µ-law codec', () => {
  it('round-trips every µ-law byte through linear PCM', () => {
    for (let byte = 0; byte < 256; byte++) {
      const back = linearToUlaw(ulawToLinear(byte));
      // 0x7f and 0xff both decode to zero; every other code maps back to itself.
      if (ulawToLinear(byte) === 0) expect(ulawToLinear(back)).toBe(0);
      else expect(back).toBe(byte);
    }
  });

  it('decodes the standard silence code to zero and keeps sign', () => {
    expect(ulawToLinear(0xff)).toBe(0);
    expect(ulawToLinear(0x00)).toBe(-32124);
    expect(ulawToLinear(0x80)).toBe(32124);
  });
});

describe('phone audio resampling', () => {
  it('turns 8 kHz µ-law into twice as many 16-bit samples', () => {
    const up = new UlawUpsampler();
    const pcm = Buffer.from(
      up.convert(Buffer.from([0xff, 0x80, 0xff]).toString('base64')),
      'base64',
    );
    expect(pcm.length).toBe(12); // 3 input samples -> 6 output samples x 2 bytes
    expect(pcm.readInt16LE(2)).toBe(0);
    expect(pcm.readInt16LE(6)).toBe(32124);
    expect(pcm.readInt16LE(4)).toBe(16062); // midpoint between 0 and 32124
  });

  it('turns 24 kHz PCM into one µ-law byte per three samples, carrying leftovers', () => {
    const down = new Pcm24kDownsampler();
    const pcm = Buffer.alloc(14); // 7 samples: two full groups plus one leftover
    for (let i = 0; i < 6; i++) pcm.writeInt16LE(8000, i * 2);
    pcm.writeInt16LE(8000, 12);
    const first = Buffer.from(down.convert(pcm.toString('base64')), 'base64');
    expect(first.length).toBe(2);
    expect(ulawToLinear(first[0])).toBeCloseTo(8000, -3);
    const rest = Buffer.alloc(4);
    rest.writeInt16LE(8000, 0);
    rest.writeInt16LE(8000, 2);
    const second = Buffer.from(down.convert(rest.toString('base64')), 'base64');
    expect(second.length).toBe(1);
  });
});

describe('GeminiLiveBridge', () => {
  const tools = [
    {
      type: 'function',
      name: 'slots',
      description: 'Read slots.',
      parameters: {
        type: 'object',
        properties: { serviceId: { type: 'string' }, date: { type: 'string' } },
        required: ['serviceId', 'date'],
        additionalProperties: false,
      },
    },
    {
      type: 'function',
      name: 'end',
      description: 'End the call.',
      parameters: {
        type: 'object',
        properties: {},
        required: [],
        additionalProperties: false,
      },
    },
  ];

  it('turns the session update into a Gemini setup with tools and transcription', () => {
    const bridge = new GeminiLiveBridge('gemini-3.8-live', 'Kore');
    const [message] = bridge.toGemini({
      type: 'session.update',
      session: { instructions: 'Be brief.', tools },
    });
    expect(message).toEqual({
      setup: {
        model: 'models/gemini-3.8-live',
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
          },
        },
        systemInstruction: { parts: [{ text: 'Be brief.' }] },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        tools: [
          {
            functionDeclarations: [
              {
                name: 'slots',
                description: 'Read slots.',
                parameters: {
                  type: 'OBJECT',
                  properties: {
                    serviceId: { type: 'STRING' },
                    date: { type: 'STRING' },
                  },
                  required: ['serviceId', 'date'],
                },
              },
              { name: 'end', description: 'End the call.' },
            ],
          },
        ],
      },
    });
  });

  it('sends caller audio as 16 kHz PCM and ignores OpenAI-only commands', () => {
    const bridge = new GeminiLiveBridge('gemini-3.8-live');
    const [message] = bridge.toGemini({
      type: 'input_audio_buffer.append',
      audio: Buffer.from([0xff, 0xff]).toString('base64'),
    }) as { realtimeInput: { audio: { data: string; mimeType: string } } }[];
    expect(message.realtimeInput.audio.mimeType).toBe('audio/pcm;rate=16000');
    expect(Buffer.from(message.realtimeInput.audio.data, 'base64').length).toBe(
      8,
    );
    expect(bridge.toGemini({ type: 'response.create' })).toEqual([]);
    expect(
      bridge.toGemini({ type: 'conversation.item.truncate', item_id: 'x' }),
    ).toEqual([]);
  });

  it('maps a spoken turn onto response events with transcripts and usage', () => {
    const bridge = new GeminiLiveBridge('gemini-3.8-live');
    expect(bridge.fromGemini({ setupComplete: {} })).toEqual([
      { type: 'session.updated' },
    ]);
    expect(
      bridge.fromGemini({
        serverContent: { inputTranscription: { text: 'Are you open ' } },
      }),
    ).toEqual([{ type: 'input_audio_buffer.committed' }]);
    bridge.fromGemini({
      serverContent: { inputTranscription: { text: 'today?' } },
    });
    const audio = Buffer.alloc(12).toString('base64'); // 6 samples at 24 kHz -> 2 bytes
    const start = bridge.fromGemini({
      serverContent: {
        modelTurn: {
          parts: [
            { inlineData: { mimeType: 'audio/pcm;rate=24000', data: audio } },
          ],
        },
        outputTranscription: { text: 'Yes, until six.' },
      },
    });
    expect(start).toEqual([
      {
        type: 'conversation.item.input_audio_transcription.completed',
        transcript: 'Are you open today?',
      },
      { type: 'response.created', response: { id: 'gemini-turn-1' } },
      {
        type: 'response.output_audio.delta',
        item_id: 'gemini-turn-1',
        delta: Buffer.from([0xff, 0xff]).toString('base64'),
      },
    ]);
    expect(
      bridge.fromGemini({
        serverContent: { turnComplete: true },
        usageMetadata: {
          promptTokenCount: 40,
          responseTokenCount: 60,
          totalTokenCount: 100,
        },
      }),
    ).toEqual([
      { type: 'response.output_audio.done', item_id: 'gemini-turn-1' },
      {
        type: 'response.output_audio_transcript.done',
        transcript: 'Yes, until six.',
      },
      {
        type: 'response.done',
        response: {
          id: 'gemini-turn-1',
          usage: { input_tokens: 40, output_tokens: 60, total_tokens: 100 },
        },
      },
    ]);
  });

  it('reports barge-in and closes the cut-off turn', () => {
    const bridge = new GeminiLiveBridge('gemini-3.8-live');
    bridge.fromGemini({
      serverContent: {
        modelTurn: {
          parts: [{ inlineData: { data: Buffer.alloc(6).toString('base64') } }],
        },
      },
    });
    const events = bridge.fromGemini({ serverContent: { interrupted: true } });
    expect(events.map((e) => e.type)).toEqual([
      'input_audio_buffer.speech_started',
      'response.output_audio.done',
      'response.done',
    ]);
  });

  it('round-trips a tool call to a Gemini tool response, guarding unsafe ids', () => {
    const bridge = new GeminiLiveBridge('gemini-3.8-live');
    const [call] = bridge.fromGemini({
      toolCall: {
        functionCalls: [
          {
            id: 'abc/123?',
            name: 'slots',
            args: { serviceId: 's1', date: 'd' },
          },
        ],
      },
    });
    expect(call).toEqual({
      type: 'response.function_call_arguments.done',
      call_id: 'gemini-call-1',
      name: 'slots',
      arguments: JSON.stringify({ serviceId: 's1', date: 'd' }),
    });
    expect(
      bridge.toGemini({
        type: 'conversation.item.create',
        item: {
          type: 'function_call_output',
          call_id: 'gemini-call-1',
          output: JSON.stringify({ status: 'ok', slots: [] }),
        },
      }),
    ).toEqual([
      {
        toolResponse: {
          functionResponses: [
            {
              id: 'abc/123?',
              name: 'slots',
              response: { output: { status: 'ok', slots: [] } },
            },
          ],
        },
      },
    ]);
    // A second output for the same call is dropped rather than answered twice.
    expect(
      bridge.toGemini({
        type: 'conversation.item.create',
        item: {
          type: 'function_call_output',
          call_id: 'gemini-call-1',
          output: '{}',
        },
      }),
    ).toEqual([]);
  });

  it('passes server notes to the model as realtime text', () => {
    const bridge = new GeminiLiveBridge('gemini-3.8-live');
    expect(
      bridge.toGemini({
        type: 'conversation.item.create',
        item: {
          type: 'message',
          role: 'user',
          content: [
            { type: 'input_text', text: 'Keypad decision: cancelled.' },
          ],
        },
      }),
    ).toEqual([{ realtimeInput: { text: 'Keypad decision: cancelled.' } }]);
  });
});
