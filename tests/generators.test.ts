import { describe, expect, it } from 'vitest';
import { randomAcid, randomDrums, randomSynth } from '../src/core/generators';

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe('generadores', () => {
  it('la batería aleatoria mantiene el bombo en los tiempos', () => {
    const d = randomDrums(seeded(7));
    for (const i of [0, 4, 8, 12]) expect(d.kick[i]).toBeGreaterThan(0);
    expect(Object.values(d).every((r) => r.length === 16)).toBe(true);
  });

  it('el acid aleatorio tiene 16 pasos válidos', () => {
    const a = randomAcid(seeded(3));
    expect(a).toHaveLength(16);
    for (const st of a) expect(st.n === -1 || (st.n >= 0 && st.n <= 24)).toBe(true);
  });

  it('el sinte aleatorio devuelve acordes y una duración', () => {
    const r = randomSynth(seeded(11));
    expect(r.synth.some((n) => n.length >= 3)).toBe(true);
    expect([1, 8]).toContain(r.slen);
  });
});
