import type { Project } from '../../core/types';
import type { DrumEvent, Instrument, ParamSetter } from '../interfaces';
import { biquad, envelope, noise } from '../util';

/**
 * Caja de ritmos sintetizada. El bombo va a su propia salida (para mezclarlo
 * aparte y para el sidechain); el resto sale por `perc`.
 */
export class DrumMachine implements Instrument<DrumEvent> {
  readonly output: GainNode;
  readonly perc: GainNode;
  private params!: Project['drumP'];
  private openHat: GainNode | null = null;
  /** Observer: avisa cada golpe de bombo (lo usa el sidechain). */
  onKick: (time: number) => void = () => {};

  constructor(private readonly c: BaseAudioContext) {
    this.output = c.createGain();
    this.perc = c.createGain();
  }

  apply(p: Project, _set: ParamSetter) {
    this.params = p.drumP;
  }

  private noiseSrc(t: number, dur: number) {
    const n = this.c.createBufferSource();
    n.buffer = noise(this.c);
    n.start(t, Math.random() * 1.2);
    n.stop(t + dur);
    return n;
  }

  trigger({ k, vel }: DrumEvent, t: number) {
    const c = this.c;
    const P = this.params[k];
    const g = (vel > 1 ? 1 : 0.68) * P.lvl;
    const out = k === 'kick' ? this.output : this.perc;
    switch (k) {
      case 'kick': {
        const o = c.createOscillator(), a = c.createGain();
        o.frequency.setValueAtTime(P.tune * 3.6, t);
        o.frequency.exponentialRampToValueAtTime(P.tune * 1.15, t + 0.07);
        o.frequency.exponentialRampToValueAtTime(P.tune, t + P.dec);
        envelope(a, t, g, P.dec);
        o.connect(a).connect(out);
        o.start(t); o.stop(t + P.dec + 0.05);
        const click = c.createGain();
        envelope(click, t, 0.28 * g, 0.012, 0.001);
        this.noiseSrc(t, 0.03).connect(biquad(c, 'highpass', 2500)).connect(click).connect(out);
        this.onKick(t);
        break;
      }
      case 'clap': {
        const a = c.createGain();
        a.gain.setValueAtTime(0.0001, t);
        for (const d of [0, 0.011, 0.022]) {
          a.gain.setValueAtTime(g, t + d);
          a.gain.exponentialRampToValueAtTime(0.1 * g + 0.0001, t + d + 0.009);
        }
        a.gain.setValueAtTime(0.8 * g, t + 0.033);
        a.gain.exponentialRampToValueAtTime(0.0001, t + 0.033 + P.dec);
        this.noiseSrc(t, P.dec + 0.06).connect(biquad(c, 'bandpass', P.tune, 1.3)).connect(a).connect(out);
        break;
      }
      case 'ch':
      case 'oh': {
        if (this.openHat) { // el hat cerrado corta al abierto (choke)
          const og = this.openHat.gain;
          og.cancelScheduledValues(t);
          og.setTargetAtTime(0.0001, t, 0.01);
          this.openHat = null;
        }
        const a = c.createGain();
        envelope(a, t, g, P.dec, 0.001);
        this.noiseSrc(t, P.dec + 0.03).connect(biquad(c, 'highpass', P.tune)).connect(a).connect(out);
        if (k === 'oh') this.openHat = a;
        break;
      }
      case 'rim': {
        const o = c.createOscillator(), a = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(P.tune, t);
        o.frequency.exponentialRampToValueAtTime(P.tune * 0.62, t + 0.04);
        envelope(a, t, 0.8 * g, P.dec, 0.001);
        o.connect(biquad(c, 'highpass', 400)).connect(a).connect(out);
        o.start(t); o.stop(t + P.dec + 0.05);
        break;
      }
      case 'perc': {
        const o = c.createOscillator(), a = c.createGain();
        o.frequency.setValueAtTime(P.tune * 1.7, t);
        o.frequency.exponentialRampToValueAtTime(P.tune, t + 0.05);
        envelope(a, t, g, P.dec);
        o.connect(a).connect(out);
        o.start(t); o.stop(t + P.dec + 0.05);
        break;
      }
    }
  }
}
