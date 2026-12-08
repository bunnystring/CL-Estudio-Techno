import type { Project, FxParams } from '../core/types';

/**
 * Cómo se fija un parámetro de audio: al instante (al crear o exportar)
 * o suavizado (mientras suena). Lo decide el motor, no cada módulo.
 */
export type ParamSetter = (param: AudioParam, value: number) => void;

/** Algo que suena cuando se le dispara (I de SOLID: interfaz pequeña). */
export interface Triggerable<E> {
  trigger(event: E, time: number): void;
}

/** Algo que lee sus ajustes del proyecto. */
export interface Configurable {
  apply(project: Project, set: ParamSetter): void;
}

/** Un instrumento: dispara eventos y tiene una salida de audio. */
export interface Instrument<E> extends Triggerable<E>, Configurable {
  readonly output: AudioNode;
  /** Corta lo que esté sonando (al parar el transporte). */
  silence?(time: number): void;
}

/** Un efecto de envío: entrada, salida y sus parámetros. */
export interface Effect {
  readonly input: AudioNode;
  readonly output: AudioNode;
  apply(fx: FxParams, bpm: number, set: ParamSetter): void;
}

/** Eventos de cada instrumento */
export interface DrumEvent { k: import('../core/types').DrumKey; vel: number }
export interface AcidEvent { step: import('../core/types').AcidStep | null; stepDur: number }
export interface SynthEvent { notes: number[]; len: number; stepDur: number }

/**
 * La voz acid tiene dos implementaciones intercambiables (Strategy):
 * una con nodos Web Audio y otra con el DSP de Rust en WebAssembly.
 */
export type AcidVoice = Instrument<AcidEvent> & {
  readonly kind: 'wasm' | 'nodes';
  /** Para la exportación: se llama justo antes de renderizar. */
  finalize?(): void;
};
