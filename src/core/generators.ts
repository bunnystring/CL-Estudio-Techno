import { STEPS, type AcidStep, type DrumHit, type Pattern } from './types';
import { hits } from './project';

/** Generadores de variaciones. `rand` se inyecta para poder probarlos. */
export type Rand = () => number;

export function randomDrums(rand: Rand = Math.random): Pattern['drums'] {
  const ch = (p: number) => rand() < p;
  return {
    kick: hits(ch(0.25) ? 'X...x...X...x.x.' : 'X...x...X...x...'),
    clap: hits(ch(0.6) ? '....x.......x...' : '............x...'),
    ch: Array.from({ length: STEPS }, (_, i) => (i % 4 === 2 ? 0 : ch(0.55) ? (ch(0.3) ? 2 : 1) : 0) as DrumHit),
    oh: Array.from({ length: STEPS }, (_, i) => (i % 4 === 2 && ch(0.85) ? 1 : 0) as DrumHit),
    rim: Array.from({ length: STEPS }, () => (ch(0.16) ? 1 : 0) as DrumHit),
    perc: Array.from({ length: STEPS }, (_, i) => (i % 4 && ch(0.12) ? (ch(0.4) ? 2 : 1) : 0) as DrumHit),
  };
}

export function randomAcid(rand: Rand = Math.random): AcidStep[] {
  const scale = [9, 9, 9, 12, 14, 16, 7, 10, 4];
  const ch = (p: number) => rand() < p;
  return Array.from({ length: STEPS }, () =>
    ch(0.78)
      ? { n: scale[Math.floor(rand() * scale.length)], o: ch(0.18) ? 1 : ch(0.08) ? -1 : 0, a: ch(0.3) ? 1 : 0, s: ch(0.2) ? 1 : 0 }
      : { n: -1, o: 0, a: 0, s: 0 });
}

export function randomSynth(rand: Rand = Math.random): { synth: number[][]; slen: number } {
  const progs = [[[9, 12, 16], [5, 9, 12]], [[9, 12, 16, 19], [7, 11, 14]], [[9, 13, 16], [4, 8, 11]], [[2, 5, 9], [9, 12, 16]]];
  const prog = progs[Math.floor(rand() * progs.length)];
  const synth: number[][] = Array.from({ length: STEPS }, () => []);
  if (rand() < 0.5) { synth[0] = prog[0]; synth[8] = prog[1]; return { synth, slen: 8 }; }
  const pos = [[2, 6, 10, 14], [3, 7, 11], [0, 3, 6, 10, 13]][Math.floor(rand() * 3)];
  for (const i of pos) synth[i] = prog[i < 8 ? 0 : 1].slice();
  return { synth, slen: 1 };
}
