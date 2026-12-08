import type { Project } from '../../core/types';
import { acidFreq } from '../../core/sequencer';
import type { AcidEvent, AcidVoice, ParamSetter } from '../interfaces';
import { biquad, driveCurve } from '../util';

/** Voz acid con nodos Web Audio. Se usa si el WebAssembly no está disponible. */
export class NodeAcid implements AcidVoice {
  readonly kind = 'nodes' as const;
  readonly output: GainNode;
  private osc: OscillatorNode;
  private f1: BiquadFilterNode;
  private f2: BiquadFilterNode;
  private shaper: WaveShaperNode;
  private vca: GainNode;
  private p!: Project['acidP'];
  private dist = -1;
  private sliding = false;
  private lastF = 0;

  constructor(c: BaseAudioContext) {
    this.osc = c.createOscillator();
    this.f1 = biquad(c, 'lowpass', 400);
    this.f2 = biquad(c, 'lowpass', 400, 0.5);
    this.shaper = c.createWaveShaper();
    this.vca = c.createGain();
    this.vca.gain.value = 0;
    this.output = c.createGain();
    this.osc.connect(this.f1).connect(this.f2).connect(this.shaper).connect(this.vca).connect(this.output);
    this.osc.start();
  }

  apply(pr: Project, set: ParamSetter) {
    const A = (this.p = pr.acidP);
    if (this.osc.type !== A.wave) this.osc.type = A.wave;
    set(this.f1.Q, A.res * 17);
    if (A.dist !== this.dist) { this.dist = A.dist; this.shaper.curve = driveCurve(A.dist); }
    set(this.output.gain, A.vol * (1 - A.dist * 0.45));
  }

  trigger({ step: st, stepDur: sd }: AcidEvent, t: number) {
    const A = this.p, vg = this.vca.gain;
    if (!st || st.n < 0) { vg.cancelScheduledValues(t); vg.setTargetAtTime(0, t, 0.006); this.sliding = false; return; }
    const f = acidFreq(st, A.tr), acc = st.a ? A.acc : 0;
    this.osc.frequency.cancelScheduledValues(t);
    if (this.sliding && this.lastF) {
      this.osc.frequency.setValueAtTime(this.lastF, t);
      this.osc.frequency.exponentialRampToValueAtTime(f, t + sd * 0.55);
    } else {
      this.osc.frequency.setValueAtTime(f, t);
      const peak = Math.min(15000, A.cut * (1 + A.env * 9 * (1 + acc * 1.5)));
      for (const fl of [this.f1, this.f2]) {
        fl.frequency.cancelScheduledValues(t);
        fl.frequency.setValueAtTime(peak, t);
        fl.frequency.setTargetAtTime(A.cut, t + 0.002, Math.max(0.02, (A.dec * (st.a ? 0.55 : 1)) / 3));
      }
      vg.cancelScheduledValues(t);
      vg.setValueAtTime(0, t);
      vg.linearRampToValueAtTime(0.42 * (1 + acc * 0.8), t + 0.004);
    }
    if (!st.s) vg.setTargetAtTime(0, t + sd * 0.72, 0.008);
    this.sliding = !!st.s;
    this.lastF = f;
  }

  silence(t: number) {
    this.vca.gain.cancelScheduledValues(t);
    this.vca.gain.setTargetAtTime(0, t, 0.01);
    this.sliding = false;
  }
}
