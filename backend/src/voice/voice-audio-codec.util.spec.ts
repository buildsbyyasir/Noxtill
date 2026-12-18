import {
  Pcm24kToMulaw8k,
  mulawBase64ToPcm16Base64,
  mulawByteToPcm,
  pcmSampleToMulaw,
} from './voice-audio-codec.util';

describe('voice audio codec', () => {
  it('round-trips mu-law within the codec step size', () => {
    for (const sample of [
      0, 100, -100, 1000, -1000, 8000, -8000, 30000, -30000,
    ]) {
      const back = mulawByteToPcm(pcmSampleToMulaw(sample));
      expect(Math.abs(back - sample)).toBeLessThanOrEqual(
        Math.max(16, Math.abs(sample) * 0.07),
      );
    }
  });

  it('decodes the standard silence byte to zero', () => {
    expect(mulawByteToPcm(0xff)).toBe(0);
    expect(pcmSampleToMulaw(0)).toBe(0xff);
  });

  it('turns phone audio into 16-bit PCM of twice the length', () => {
    const pcm = Buffer.from(
      mulawBase64ToPcm16Base64(
        Buffer.from([0xff, 0x00, 0x80]).toString('base64'),
      ),
      'base64',
    );
    expect(pcm.length).toBe(6);
    expect(pcm.readInt16LE(0)).toBe(0);
    expect(pcm.readInt16LE(2)).toBeLessThan(-30000);
    expect(pcm.readInt16LE(4)).toBeGreaterThan(30000);
  });

  it('drops 24 kHz PCM to a third as many mu-law samples, carrying leftovers across chunks', () => {
    const converter = new Pcm24kToMulaw8k();
    const samples = Buffer.alloc(14); // 7 samples: two full groups of three, one left over
    for (let i = 0; i < 7; i++) samples.writeInt16LE(3000, i * 2);
    const first = Buffer.from(
      converter.push(samples.toString('base64')),
      'base64',
    );
    expect(first.length).toBe(2);
    expect(mulawByteToPcm(first[0])).toBeGreaterThan(2800);
    const rest = Buffer.alloc(4);
    rest.writeInt16LE(3000, 0);
    rest.writeInt16LE(3000, 2);
    const second = Buffer.from(
      converter.push(rest.toString('base64')),
      'base64',
    );
    expect(second.length).toBe(1);
  });

  it('keeps an odd byte for the next chunk', () => {
    const converter = new Pcm24kToMulaw8k();
    expect(converter.push(Buffer.alloc(5).toString('base64'))).toBe('');
    expect(
      Buffer.from(converter.push(Buffer.alloc(1).toString('base64')), 'base64')
        .length,
    ).toBe(1);
  });
});
