import { describe, expect, it } from 'vitest';
import { detectBpm } from '../src/deck/bpm';

/** Pista sintética: bombos de 60 Hz a un tempo dado, con un desfase inicial. */
function kickTrack(bpm: number, seconds: number, offset: number, sr = 22050) {
  const d = new Float32Array(Math.floor(seconds * sr));
  const beat = 60 / bpm;
  for (let t = offset; t < seconds; t += beat) {
    const s0 = Math.floor(t * sr);
    for (let i = 0; i < sr * 0.15 && s0 + i < d.length; i++) {
      d[s0 + i] += Math.sin((2 * Math.PI * 60 * i) / sr) * Math.exp(-i / (sr * 0.05));
    }
  }
  return d;
}

describe('detección de tempo', () => {
  for (const bpm of [124, 128, 132, 140]) {
    it(`detecta ${bpm} BPM`, () => {
      const r = detectBpm(kickTrack(bpm, 40, 0.1), 22050);
      expect(Math.abs(r.bpm - bpm)).toBeLessThan(0.6);
    });
  }

  it('encuentra el primer tiempo', () => {
    const r = detectBpm(kickTrack(128, 40, 0.2), 22050);
    expect(Math.abs(r.first - 0.2)).toBeLessThan(0.03);
  });

  it('una pista muy corta devuelve un valor por defecto', () => {
    expect(detectBpm(new Float32Array(1000), 22050)).toEqual({ bpm: 128, first: 0 });
  });
});
