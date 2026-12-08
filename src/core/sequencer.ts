import { DRUMS, STEPS, type AcidStep, type DrumKey, type PlayMode, type Project } from './types';

/** Lo que suena en un paso. Puro: se prueba sin audio. */
export interface StepEvents {
  /** Paso absoluto desde el inicio */
  step: number;
  /** Posición 0..15 dentro del compás */
  pos: number;
  bar: number;
  /** Tiempo de disparo (con swing aplicado) */
  time: number;
  drums: { k: DrumKey; vel: number }[];
  acid: AcidStep | null;
  synth: { notes: number[]; len: number } | null;
  lanes: { dr: number; ac: number; sy: number };
}

export const stepDuration = (bpm: number) => 60 / bpm / 4;

/** Qué patrón suena en cada pista para un paso absoluto. */
export function lanesAt(p: Project, step: number, mode: PlayMode) {
  const bar = Math.floor(step / STEPS);
  if (mode === 'song') {
    const L = p.song.len;
    const b = ((bar % L) + L) % L;
    const l = p.song.lanes;
    return { bar: b, dr: l.dr[b], ac: l.ac[b], sy: l.sy[b] };
  }
  return { bar, dr: p.cur, ac: p.cur, sy: p.cur };
}

export function eventsAt(p: Project, step: number, time: number, mode: PlayMode): StepEvents {
  const sd = stepDuration(p.bpm);
  const pos = ((step % STEPS) + STEPS) % STEPS;
  const t = time + (pos % 2 ? p.swing * sd : 0);
  const L = lanesAt(p, step, mode);
  const drums: StepEvents['drums'] = [];
  if (L.dr >= 0) {
    const d = p.patterns[L.dr].drums;
    for (const { k } of DRUMS) if (d[k][pos]) drums.push({ k, vel: d[k][pos] });
  }
  const acid = L.ac >= 0 ? p.patterns[L.ac].acid[pos] : null;
  let synth: StepEvents['synth'] = null;
  if (L.sy >= 0) {
    const P = p.patterns[L.sy];
    if (P.synth[pos].length) synth = { notes: P.synth[pos], len: P.slen };
  }
  return { step, pos, bar: L.bar, time: t, drums, acid, synth, lanes: { dr: L.dr, ac: L.ac, sy: L.sy } };
}

/** Número de compases que se exportan según el modo. */
export const exportBars = (p: Project) => (p.mode === 'song' ? p.song.len : 4);

/** Frecuencia de una nota acid (base C2). */
export const acidFreq = (st: AcidStep, transpose: number) => 65.41 * Math.pow(2, (st.n + 12 * st.o + transpose) / 12);
/** Frecuencia de una nota del sinte (base C3). */
export const synthFreq = (n: number, transpose: number) => 130.81 * Math.pow(2, (n + transpose) / 12);
