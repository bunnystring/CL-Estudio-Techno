import type { Project } from '../../core/types';
import { synthFreq } from '../../core/sequencer';
import type { Instrument, ParamSetter, SynthEvent } from '../interfaces';
import { biquad } from '../util';

/** Sinte polifónico de 3 osciladores desafinados por nota (pads, stabs, leads). */
export class PolySynth implements Instrument<SynthEvent> {
  readonly output: GainNode;
  private p!: Project['synthP'];

  constructor(private readonly c: BaseAudioContext) {
    this.output = c.createGain();
  }

  apply(pr: Project, _set: ParamSetter) {
    this.p = pr.synthP;
  }

  trigger({ notes, len, stepDur }: SynthEvent, t: number) {
    if (!notes.length) return;
    const c = this.c, P = this.p;
    const end = t + Math.max(P.att, len * stepDur);
    const lvl = (P.vol * 0.15) / Math.sqrt(notes.length);
    for (const n of notes) {
      const f = synthFreq(n, P.tr);
      const fl = biquad(c, 'lowpass', P.cut, P.res * 12 + 0.5);
      const vg = c.createGain();
      for (const d of [-1, 0, 1]) {
        const o = c.createOscillator();
        o.type = P.wave;
        o.frequency.value = f;
        o.detune.value = d * P.det;
        o.connect(fl);
        o.start(t);
        o.stop(end + P.rel * 1.5 + 0.1);
      }
      fl.frequency.setValueAtTime(Math.min(16000, P.cut * (1 + P.env * 6)), t);
      fl.frequency.setTargetAtTime(P.cut, t, 0.04 + P.att);
      vg.gain.setValueAtTime(0, t);
      vg.gain.linearRampToValueAtTime(lvl, t + P.att);
      vg.gain.setValueAtTime(lvl, end);
      vg.gain.setTargetAtTime(0, end, P.rel / 4);
      fl.connect(vg).connect(this.output);
    }
  }
}
