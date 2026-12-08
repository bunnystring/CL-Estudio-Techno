/** Modelo de dominio del proyecto. No depende de audio ni de la interfaz. */

export type DrumKey = 'kick' | 'clap' | 'ch' | 'oh' | 'rim' | 'perc';
export type ChannelKey = 'kick' | 'perc' | 'acid' | 'synth' | 'deck';
export type LaneKey = 'dr' | 'ac' | 'sy';
export type PlayMode = 'pat' | 'song';

/** Valor de un paso de batería: 0 apagado, 1 normal, 2 acento. */
export type DrumHit = 0 | 1 | 2;

export interface AcidStep {
  /** Nota 0..12 (C a C), -1 = silencio */
  n: number;
  /** Octava -1, 0, +1 */
  o: number;
  /** Acento */
  a: 0 | 1;
  /** Slide hacia el paso siguiente */
  s: 0 | 1;
}

export interface Pattern {
  name: string;
  /** Duración de las notas del sinte, en pasos */
  slen: number;
  drums: Record<DrumKey, DrumHit[]>;
  acid: AcidStep[];
  /** Notas del sinte por paso (0..24, desde C3) */
  synth: number[][];
}

export interface DrumParams { tune: number; dec: number; lvl: number }

export interface AcidParams {
  wave: 'sawtooth' | 'square';
  cut: number; res: number; env: number; dec: number;
  acc: number; dist: number; tr: number; vol: number;
}

export interface SynthParams {
  wave: 'sawtooth' | 'square' | 'triangle';
  det: number; cut: number; res: number; env: number;
  att: number; rel: number; tr: number; vol: number;
}

export interface ChannelParams {
  vol: number; pan: number; flt: number;
  dly: number; rev: number; flg: number; sc: number;
  mute: 0 | 1; solo: 0 | 1;
}

export interface FxParams {
  /** Tiempo de delay en tiempos (0.75 = 3/16) */
  dTime: number; dFb: number; dTone: number;
  rSize: number;
  fRate: number; fDepth: number; fFb: number;
}

export interface Song { len: number; lanes: Record<LaneKey, number[]> }

export interface Project {
  v: number;
  bpm: number;
  swing: number;
  mode: PlayMode;
  /** Patrón seleccionado (índice) */
  cur: number;
  patterns: Pattern[];
  song: Song;
  drumP: Record<DrumKey, DrumParams>;
  acidP: AcidParams;
  synthP: SynthParams;
  mix: Record<ChannelKey, ChannelParams>;
  fx: FxParams;
  master: { vol: number; flt: number };
}

export const STEPS = 16;
export const MAX_BARS = 64;
export const PATTERN_COUNT = 8;

export const DRUMS: ReadonlyArray<{ k: DrumKey; n: string; t: string; range: [number, number] }> = [
  { k: 'kick', n: 'Bombo', t: 'Afinación', range: [35, 70] },
  { k: 'clap', n: 'Clap', t: 'Tono', range: [700, 3000] },
  { k: 'ch', n: 'Hat cerrado', t: 'Tono', range: [4000, 12000] },
  { k: 'oh', n: 'Hat abierto', t: 'Tono', range: [4000, 12000] },
  { k: 'rim', n: 'Rim', t: 'Afinación', range: [400, 2500] },
  { k: 'perc', n: 'Perc', t: 'Afinación', range: [70, 600] },
];

export const CHANNELS: ReadonlyArray<{ k: ChannelKey; n: string; c: string }> = [
  { k: 'kick', n: 'Bombo', c: 'var(--dr)' },
  { k: 'perc', n: 'Percusión', c: 'var(--pc)' },
  { k: 'acid', n: 'Acid', c: 'var(--ac)' },
  { k: 'synth', n: 'Sinte', c: 'var(--sy)' },
  { k: 'deck', n: 'Deck', c: 'var(--dk)' },
];

export const LANES: ReadonlyArray<{ k: LaneKey; n: string; c: string }> = [
  { k: 'dr', n: 'Batería', c: 'var(--dr)' },
  { k: 'ac', n: 'Acid', c: 'var(--ac)' },
  { k: 'sy', n: 'Sinte', c: 'var(--sy)' },
];
