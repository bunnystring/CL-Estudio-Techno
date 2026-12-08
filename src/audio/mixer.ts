import { CHANNELS, type ChannelKey, type ChannelParams, type Project } from '../core/types';
import type { Effect, ParamSetter } from './interfaces';
import { biquad, djFilter } from './util';
import { Flanger, Reverb, TempoDelay } from './effects';

/** Un canal: filtro DJ, paneo, sidechain, volumen y tres envíos. */
export class ChannelStrip {
  readonly input: GainNode;
  readonly analyser: AnalyserNode;
  private lp: BiquadFilterNode;
  private hp: BiquadFilterNode;
  private pan: StereoPannerNode;
  private duckGain: GainNode;
  private vol: GainNode;
  private sends: GainNode[];
  sidechain = 0;

  constructor(c: BaseAudioContext, out: AudioNode, fx: Effect[]) {
    this.input = c.createGain();
    this.lp = biquad(c, 'lowpass', 20000);
    this.hp = biquad(c, 'highpass', 20);
    this.pan = c.createStereoPanner();
    this.duckGain = c.createGain();
    this.vol = c.createGain();
    this.analyser = c.createAnalyser();
    this.analyser.fftSize = 512;
    this.input.connect(this.lp).connect(this.hp).connect(this.pan).connect(this.duckGain).connect(this.vol).connect(out);
    this.vol.connect(this.analyser);
    this.sends = fx.map((e) => {
      const g = c.createGain();
      this.vol.connect(g).connect(e.input);
      return g;
    });
  }

  apply(m: ChannelParams, anySolo: boolean, set: ParamSetter) {
    const audible = !m.mute && (!anySolo || m.solo);
    set(this.vol.gain, audible ? m.vol * m.vol * 1.25 : 0);
    set(this.pan.pan, m.pan);
    const f = djFilter(m.flt);
    set(this.lp.frequency, f.lp); set(this.hp.frequency, f.hp);
    set(this.lp.Q, f.q); set(this.hp.Q, f.q);
    const [d, r, fl] = this.sends;
    set(d.gain, m.dly); set(r.gain, m.rev * 1.4); set(fl.gain, m.flg);
    this.sidechain = m.sc;
  }

  /** Baja el canal con el bombo y lo recupera. */
  duck(t: number) {
    if (!this.sidechain) return;
    const g = this.duckGain.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(1 - this.sidechain * 0.92, t, 0.004);
    g.setTargetAtTime(1, t + 0.05, 0.07);
  }
}

/** Mezclador: canales, efectos de envío y bus master con compresor y limitador. */
export class Mixer {
  readonly channels: Record<ChannelKey, ChannelStrip>;
  readonly output: GainNode;
  readonly analyser: AnalyserNode;
  readonly effects: Effect[];
  private input: GainNode;
  private lp: BiquadFilterNode;
  private hp: BiquadFilterNode;

  constructor(c: BaseAudioContext) {
    this.input = c.createGain();
    this.lp = biquad(c, 'lowpass', 20000);
    this.hp = biquad(c, 'highpass', 20);
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3; comp.knee.value = 6; comp.attack.value = 0.01; comp.release.value = 0.2;
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -2; lim.ratio.value = 20; lim.knee.value = 0; lim.attack.value = 0.002; lim.release.value = 0.08;
    this.output = c.createGain();
    this.input.connect(this.lp).connect(this.hp).connect(comp).connect(lim).connect(this.output);
    this.analyser = c.createAnalyser();
    this.analyser.fftSize = 1024;
    this.output.connect(this.analyser);
    this.effects = [new TempoDelay(c), new Reverb(c), new Flanger(c)];
    for (const e of this.effects) e.output.connect(this.input);
    this.channels = Object.fromEntries(CHANNELS.map(({ k }) => [k, new ChannelStrip(c, this.input, this.effects)])) as Record<ChannelKey, ChannelStrip>;
  }

  apply(p: Project, set: ParamSetter) {
    const anySolo = CHANNELS.some(({ k }) => p.mix[k].solo);
    for (const { k } of CHANNELS) this.channels[k].apply(p.mix[k], anySolo, set);
    for (const e of this.effects) e.apply(p.fx, p.bpm, set);
    set(this.output.gain, p.master.vol);
    const f = djFilter(p.master.flt);
    set(this.lp.frequency, f.lp); set(this.hp.frequency, f.hp);
    set(this.lp.Q, f.q); set(this.hp.Q, f.q);
  }

  duck(t: number) {
    for (const { k } of CHANNELS) if (k !== 'kick') this.channels[k].duck(t);
  }
}
