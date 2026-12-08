import { describe, expect, it } from 'vitest';
import { crc32, encodeWav16, zipSingle } from '../src/export/encoders';

const fakeBuffer = (frames: number, sr = 44100) => {
  const l = new Float32Array(frames).map((_, i) => Math.sin(i / 10) * 0.5);
  const r = new Float32Array(frames).fill(2); // fuera de rango: debe recortarse
  return { length: frames, sampleRate: sr, numberOfChannels: 2, duration: frames / sr, getChannelData: (c: number) => (c ? r : l) } as unknown as AudioBuffer;
};

describe('exportación', () => {
  it('crc32 coincide con el valor de referencia', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('escribe un WAV estéreo de 16 bits válido', () => {
    const w = encodeWav16(fakeBuffer(100));
    const v = new DataView(w.buffer);
    expect(String.fromCharCode(...w.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...w.slice(8, 12))).toBe('WAVE');
    expect(v.getUint16(22, true)).toBe(2);
    expect(v.getUint32(24, true)).toBe(44100);
    expect(v.getUint32(40, true)).toBe(400);
    expect(w.length).toBe(444);
    expect(v.getInt16(46, true)).toBe(32767);
  });

  it('el zip guarda el WAV sin comprimir con su nombre', async () => {
    const wav = encodeWav16(fakeBuffer(10));
    const zip = new Uint8Array(await zipSingle('tema.wav', wav).arrayBuffer());
    const v = new DataView(zip.buffer);
    expect(v.getUint32(0, true)).toBe(0x04034b50);
    expect(new TextDecoder().decode(zip.slice(30, 38))).toBe('tema.wav');
    expect(v.getUint32(14, true)).toBe(crc32(wav));
    expect(v.getUint32(zip.length - 22, true)).toBe(0x06054b50);
  });
});
