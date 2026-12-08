import type { Project } from '../core/types';
import type { StepEvents } from '../core/sequencer';
import { stepDuration } from '../core/sequencer';
import type { AcidVoice, ParamSetter } from './interfaces';
import { DrumMachine } from './instruments/drums';
import { PolySynth } from './instruments/synth';
import { Mixer } from './mixer';

/**
 * Motor de sonido. Depende de `BaseAudioContext` (D de SOLID), así que el
 * mismo código toca en vivo (AudioContext) y exporta (OfflineAudioContext).
 * La voz acid llega ya construida: el motor no sabe si es WASM o nodos.
 */
export class Engine {
  readonly mixer: Mixer;
  readonly drums: DrumMachine;
  readonly synth: PolySynth;
  private first = true;
  private project!: Project;

  constructor(readonly ctx: BaseAudioContext, readonly acid: AcidVoice) {
    this.mixer = new Mixer(ctx);
    this.drums = new DrumMachine(ctx);
    this.synth = new PolySynth(ctx);
    const ch = this.mixer.channels;
    this.drums.output.connect(ch.kick.input);
    this.drums.perc.connect(ch.perc.input);
    this.acid.output.connect(ch.acid.input);
    this.synth.output.connect(ch.synth.input);
    this.drums.onKick = (t) => this.mixer.duck(t);
  }

  get output() { return this.mixer.output; }

  /** Lee todos los ajustes del proyecto. La primera vez fija los valores al instante. */
  apply(p: Project) {
    this.project = p;
    const now = this.ctx.currentTime;
    const instant = this.first;
    this.first = false;
    const set: ParamSetter = instant
      ? (param, v) => param.setValueAtTime(v, 0)
      : (param, v) => param.setTargetAtTime(v, now, 0.015);
    this.mixer.apply(p, set);
    this.drums.apply(p, set);
    this.acid.apply(p, set);
    this.synth.apply(p, set);
  }

  /** Dispara todo lo que suena en un paso. */
  play(ev: StepEvents) {
    const sd = stepDuration(this.project.bpm);
    for (const d of ev.drums) this.drums.trigger(d, ev.time);
    this.acid.trigger({ step: ev.acid, stepDur: sd }, ev.time);
    if (ev.synth) this.synth.trigger({ ...ev.synth, stepDur: sd }, ev.time);
  }

  silence() {
    this.acid.silence?.(this.ctx.currentTime);
  }
}
