import type { Project } from '../../core/types';
import { acidFreq } from '../../core/sequencer';
import type { AcidEvent, AcidVoice, ParamSetter } from '../interfaces';

/** Ids de parámetros: deben coincidir con `Param` en dsp/src/acid.rs. */
export const ACID_PARAM = { wave: 0, cut: 1, res: 2, env: 3, dec: 4, acc: 5, dist: 6, slide: 7 } as const;

export type AcidWorkletEvent =
  | { t: number; type: 'on'; f: number; a: number; s: number }
  | { t: number; type: 'off' };

/**
 * Voz acid que corre el DSP de Rust (WebAssembly) dentro de un AudioWorklet.
 * En tiempo real manda los eventos por el puerto; al exportar los junta y
 * se los entrega al crear el nodo, para que el render sea exacto.
 */
export class WasmAcid implements AcidVoice {
  readonly kind = 'wasm' as const;
  readonly output: GainNode;
  private node: AudioWorkletNode | null = null;
  private pending: AcidWorkletEvent[] = [];
  private params: Record<number, number> = {};
  private p!: Project['acidP'];
  private sliding = false;

  constructor(private readonly c: BaseAudioContext, private readonly wasm: ArrayBuffer, offline: boolean) {
    this.output = c.createGain();
    if (!offline) this.createNode();
  }

  private createNode() {
    this.node = new AudioWorkletNode(this.c, 'acid-processor', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      processorOptions: { wasm: this.wasm, events: this.pending, params: this.params },
    });
    this.pending = [];
    this.node.connect(this.output);
  }

  finalize() {
    if (!this.node) this.createNode();
  }

  private send(ev: AcidWorkletEvent) {
    if (this.node) this.node.port.postMessage({ type: 'ev', ev });
    else this.pending.push(ev);
  }

  apply(pr: Project, set: ParamSetter) {
    const A = (this.p = pr.acidP);
    this.params = {
      [ACID_PARAM.wave]: A.wave === 'square' ? 1 : 0,
      [ACID_PARAM.cut]: A.cut, [ACID_PARAM.res]: A.res, [ACID_PARAM.env]: A.env,
      [ACID_PARAM.dec]: A.dec, [ACID_PARAM.acc]: A.acc, [ACID_PARAM.dist]: A.dist,
    };
    this.node?.port.postMessage({ type: 'params', params: this.params });
    set(this.output.gain, A.vol * 1.4);
  }

  trigger({ step: st, stepDur: sd }: AcidEvent, t: number) {
    if (!st || st.n < 0) { this.send({ t, type: 'off' }); this.sliding = false; return; }
    this.send({ t, type: 'on', f: acidFreq(st, this.p.tr), a: st.a, s: this.sliding ? 1 : 0 });
    if (!st.s) this.send({ t: t + sd * 0.72, type: 'off' });
    this.sliding = !!st.s;
  }

  silence(_t: number) {
    this.node?.port.postMessage({ type: 'clear' });
    this.sliding = false;
  }
}
