/**
 * Telephone audio helpers for the live voice bridge. The phone line carries 8 kHz G.711 mu-law;
 * the Gemini Live API takes 16-bit little-endian PCM in and returns 24 kHz 16-bit PCM out.
 */
const MULAW_BIAS = 0x84;
const MULAW_CLIP = 32635;

const DECODE_TABLE = (() => {
  const table = new Int16Array(256);
  for (let i = 0; i < 256; i++) {
    const value = ~i & 0xff;
    const sign = value & 0x80;
    const exponent = (value >> 4) & 0x07;
    const mantissa = value & 0x0f;
    const magnitude = (((mantissa << 3) + MULAW_BIAS) << exponent) - MULAW_BIAS;
    table[i] = sign ? -magnitude : magnitude;
  }
  return table;
})();

export function mulawByteToPcm(byte: number): number {
  return DECODE_TABLE[byte & 0xff];
}

export function pcmSampleToMulaw(sample: number): number {
  let value = Math.max(-32768, Math.min(32767, Math.round(sample)));
  const sign = value < 0 ? 0x80 : 0;
  if (value < 0) value = -value;
  if (value > MULAW_CLIP) value = MULAW_CLIP;
  value += MULAW_BIAS;
  let exponent = 7;
  for (let mask = 0x4000; (value & mask) === 0 && exponent > 0; mask >>= 1)
    exponent--;
  const mantissa = (value >> (exponent + 3)) & 0x0f;
  return ~(sign | (exponent << 4) | mantissa) & 0xff;
}

/** 8 kHz mu-law bytes (base64) to 8 kHz 16-bit little-endian PCM (base64). */
export function mulawBase64ToPcm16Base64(payload: string): string {
  const input = Buffer.from(payload, 'base64');
  const output = Buffer.alloc(input.length * 2);
  for (let i = 0; i < input.length; i++)
    output.writeInt16LE(DECODE_TABLE[input[i]], i * 2);
  return output.toString('base64');
}

/**
 * Turns a stream of 24 kHz 16-bit PCM chunks into 8 kHz mu-law chunks. Each output sample is the
 * average of three input samples (a simple low-pass before dropping to a third of the rate). Odd
 * bytes and samples left over at the end of a chunk are kept for the next one.
 */
export class Pcm24kToMulaw8k {
  private carry = Buffer.alloc(0);

  push(base64: string): string {
    const data = Buffer.concat([this.carry, Buffer.from(base64, 'base64')]);
    const usable = data.length - (data.length % 6);
    this.carry = Buffer.from(data.subarray(usable));
    const output = Buffer.alloc(usable / 6);
    for (let i = 0, o = 0; i < usable; i += 6, o++) {
      const average =
        (data.readInt16LE(i) +
          data.readInt16LE(i + 2) +
          data.readInt16LE(i + 4)) /
        3;
      output[o] = pcmSampleToMulaw(average);
    }
    return output.toString('base64');
  }

  reset() {
    this.carry = Buffer.alloc(0);
  }
}
