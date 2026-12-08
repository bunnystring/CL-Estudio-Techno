import type { FxParams } from '../../core/types';
import type { Effect, ParamSetter } from '../interfaces';
import { biquad, impulse } from '../util';

/** Delay sincronizado al tempo, con realimentación filtrada. */
export class TempoDelay implements Effect {
  readonly input: GainNode;
  readonly output: GainNode;
  private delay: DelayNode;
  private tone: BiquadFilterNode;
  private fb: GainNode;
  constructor(c: BaseAudioContext) {
    this.input = c.createGain();
    this.output = c.createGain();
    this.delay = c.createDelay(4);
    this.tone = biquad(c, 'lowpass', 3000);
    this.fb = c.createGain();
    this.input.connect(this.delay);
    this.delay.connect(this.tone);
    this.tone.connect(this.fb).connect(this.delay);
    this.tone.connect(this.output);
  }
  apply(fx: FxParams, bpm: number, set: ParamSetter) {
    set(this.delay.delayTime, (fx.dTime * 60) / bpm);
    set(this.fb.gain, fx.dFb);
    set(this.tone.frequency, fx.dTone);
  }
}

/** Reverb por convolución con un impulso generado. */
export class Reverb implements Effect {
  readonly input: GainNode;
  readonly output: ConvolverNode;
  private size = 0;
  constructor(private readonly c: BaseAudioContext) {
    this.input = c.createGain();
    this.output = c.createConvolver();
    this.input.connect(biquad(c, 'highpass', 250)).connect(this.output);
  }
  apply(fx: FxParams) {
    if (fx.rSize !== this.size) {
      this.size = fx.rSize;
      this.output.buffer = impulse(this.c, fx.rSize);
    }
  }
}

/** Flanger: delay corto modulado por un LFO, con realimentación. */
export class Flanger implements Effect {
  readonly input: GainNode;
  readonly output: DelayNode;
  private lfo: OscillatorNode;
  private depth: GainNode;
  private fb: GainNode;
  constructor(c: BaseAudioContext) {
    this.input = c.createGain();
    this.output = c.createDelay(0.05);
    this.output.delayTime.value = 0.004;
    this.lfo = c.createOscillator();
    this.depth = c.createGain();
    this.lfo.connect(this.depth).connect(this.output.delayTime);
    this.lfo.start();
    this.fb = c.createGain();
    this.input.connect(this.output);
    this.output.connect(this.fb).connect(this.output);
  }
  apply(fx: FxParams, _bpm: number, set: ParamSetter) {
    set(this.lfo.frequency, fx.fRate);
    set(this.depth.gain, fx.fDepth * 0.0032);
    set(this.fb.gain, fx.fFb * 0.85);
  }
}
