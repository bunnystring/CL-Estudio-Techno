import {
  DRUMS, MAX_BARS, STEPS,
  type ChannelParams, type DrumHit, type LaneKey, type Pattern, type Project,
} from './types';

export const emptyPattern = (name: string): Pattern => ({
  name,
  slen: 2,
  drums: Object.fromEntries(DRUMS.map((d) => [d.k, Array<DrumHit>(STEPS).fill(0)])) as Pattern['drums'],
  acid: Array.from({ length: STEPS }, () => ({ n: -1, o: 0, a: 0 as const, s: 0 as const })),
  synth: Array.from({ length: STEPS }, () => []),
});

/** "X...x..." → [2,0,0,0,1,...] */
export const hits = (s: string): DrumHit[] =>
  Array.from({ length: STEPS }, (_, i) => (s[i] === 'X' ? 2 : s[i] === 'x' ? 1 : 0));

type AcidSpec = [n: number, o?: number, a?: number, s?: number] | 0;

function demoPatterns(): Pattern[] {
  const names = ['Intro', 'Groove', 'Acid A', 'Acid B', 'Break', 'Stabs', 'Redoble', 'Libre'];
  const P = names.map(emptyPattern);
  const D = (p: number, o: Partial<Record<keyof Pattern['drums'], string>>) => {
    for (const k in o) P[p].drums[k as keyof Pattern['drums']] = hits(o[k as keyof typeof o]!);
  };
  const g = { kick: 'X...x...X...x...', clap: '....x.......x...', ch: 'x.xXx.xXx.xXx.xX', oh: '..x...x...x...x.', rim: '...x.....x....x.' };
  D(0, { kick: 'X...x...X...x...', ch: '..x...x...x...x.' });
  D(1, g); D(2, g); D(3, { ...g, perc: '......x.......x.' });
  D(4, { ch: '..x...x...x...x.', rim: 'x..x..x.....x...' });
  D(5, { ...g, oh: '..X...X...X...X.', perc: '..........x.....' });
  D(6, { kick: 'X...x...X...x...', clap: '....x.......xxxX', ch: 'xxxxxxxxxxxxxxxx', perc: '..........x.x.xX' });
  const A = (p: number, line: AcidSpec[]) =>
    line.forEach((v, i) => {
      if (v) P[p].acid[i] = { n: v[0], o: v[1] ?? 0, a: (v[2] ? 1 : 0), s: (v[3] ? 1 : 0) };
    });
  A(2, [[9, 0, 1], [9], 0, [9, 1], [9], [12, 0, 0, 1], [9], 0, [9, 0, 1], [7], [9], [9, 1, 1], 0, [4], [7, 0, 0, 1], [9]]);
  A(3, [[9, 0, 1], [9, 1], [9], [12], [9, 0, 1, 1], [10], [9], [7, 0, 1], [9], [9, 1, 1, 1], [9], [3], [9, 0, 1], [5, 0, 0, 1], [7], [9, 1]]);
  A(5, [[9, 0, 1], 0, [9], 0, [9, 1, 1], 0, [9], [12, 0, 0, 1], [9], 0, [9], 0, [7, 0, 1], 0, [9], [10, 0, 0, 1]]);
  P[4].synth[0] = [9, 12, 16]; P[4].synth[8] = [5, 9, 12]; P[4].slen = 8;
  for (const i of [2, 6, 10, 14]) P[5].synth[i] = [9, 12, 16, 19];
  P[5].slen = 1;
  P[3].synth[3] = [21]; P[3].synth[11] = [19]; P[3].slen = 2;
  return P;
}

function demoLanes(): Record<LaneKey, number[]> {
  const L: Record<LaneKey, number[]> = { dr: Array(MAX_BARS).fill(-1), ac: Array(MAX_BARS).fill(-1), sy: Array(MAX_BARS).fill(-1) };
  const f = (k: LaneKey, a: number, b: number, v: number) => { for (let i = a; i <= b; i++) L[k][i] = v; };
  f('dr', 0, 3, 0); f('dr', 4, 14, 1); f('dr', 15, 15, 6); f('dr', 16, 19, 4); f('dr', 20, 30, 5); f('dr', 31, 31, 6);
  f('ac', 8, 15, 2); f('ac', 20, 27, 3); f('ac', 28, 31, 2);
  f('sy', 12, 15, 3); f('sy', 16, 19, 4); f('sy', 20, 31, 5);
  return L;
}

const ch = (o: Partial<ChannelParams>): ChannelParams =>
  ({ vol: 0.8, pan: 0, flt: 0, dly: 0, rev: 0, flg: 0, sc: 0, mute: 0, solo: 0, ...o });

/** Proyecto de ejemplo: un tema de 32 compases a 132 BPM. */
export function demoProject(): Project {
  return {
    v: 1, bpm: 132, swing: 0.06, mode: 'pat', cur: 3,
    patterns: demoPatterns(),
    song: { len: 32, lanes: demoLanes() },
    drumP: {
      kick: { tune: 48, dec: 0.5, lvl: 1 }, clap: { tune: 1400, dec: 0.22, lvl: 0.75 },
      ch: { tune: 8000, dec: 0.05, lvl: 0.5 }, oh: { tune: 7000, dec: 0.3, lvl: 0.4 },
      rim: { tune: 1100, dec: 0.05, lvl: 0.45 }, perc: { tune: 190, dec: 0.25, lvl: 0.55 },
    },
    acidP: { wave: 'sawtooth', cut: 300, res: 0.72, env: 0.6, dec: 0.3, acc: 0.6, dist: 0.35, tr: 0, vol: 0.7 },
    synthP: { wave: 'sawtooth', det: 14, cut: 1800, res: 0.2, env: 0.4, att: 0.02, rel: 0.7, tr: 0, vol: 0.6 },
    mix: {
      kick: ch({ vol: 0.92 }), perc: ch({ vol: 0.78, rev: 0.12, dly: 0.05 }),
      acid: ch({ vol: 0.8, dly: 0.22, rev: 0.08, sc: 0.3 }),
      synth: ch({ vol: 0.72, dly: 0.3, rev: 0.45, sc: 0.6, flg: 0.15 }),
      deck: ch({ vol: 0.8 }),
    },
    fx: { dTime: 0.75, dFb: 0.45, dTone: 2800, rSize: 2.8, fRate: 0.25, fDepth: 0.6, fFb: 0.5 },
    master: { vol: 0.9, flt: 0 },
  };
}

/** Mezcla un proyecto guardado sobre los valores por defecto (tolera versiones viejas). */
export function mergeProject(saved: unknown): Project {
  const merge = (d: unknown, s: unknown): unknown => {
    if (Array.isArray(d) || typeof d !== 'object' || d === null) return s === undefined ? d : s;
    const out: Record<string, unknown> = {};
    const so = (s ?? {}) as Record<string, unknown>;
    for (const k in d as Record<string, unknown>) out[k] = merge((d as Record<string, unknown>)[k], so[k]);
    for (const k in so) if (!(k in out)) out[k] = so[k];
    return out;
  };
  return merge(demoProject(), saved) as Project;
}

export function isProject(x: unknown): boolean {
  return typeof x === 'object' && x !== null && Array.isArray((x as Project).patterns);
}
