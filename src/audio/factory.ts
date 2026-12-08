import type { AcidVoice } from './interfaces';
import { Engine } from './engine';
import { NodeAcid } from './instruments/acid-nodes';
import { WasmAcid } from './instruments/acid-wasm';

const base = import.meta.env?.BASE_URL ?? '/';
export const WORKLET_URL = `${base}worklets/acid-processor.js`;
export const WASM_URL = `${base}dsp/estudio_dsp.wasm`;

let wasmBytes: Promise<ArrayBuffer | null> | null = null;
/** Descarga el DSP de Rust una sola vez. `null` si no está disponible. */
export function loadDsp(): Promise<ArrayBuffer | null> {
  wasmBytes ??= fetch(WASM_URL)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .catch(() => null);
  return wasmBytes;
}

export interface EngineOptions {
  offline?: boolean;
  /** Forzar la voz acid con nodos Web Audio */
  preferNodes?: boolean;
}

/**
 * Patrón Factory: elige la voz acid (WASM si se puede, nodos si no)
 * y arma el motor. Quien lo usa solo ve `Engine`.
 */
export async function createEngine(ctx: BaseAudioContext, opts: EngineOptions = {}): Promise<Engine> {
  let acid: AcidVoice | null = null;
  if (!opts.preferNodes && ctx.audioWorklet) {
    try {
      const bytes = await loadDsp();
      if (bytes) {
        await ctx.audioWorklet.addModule(WORKLET_URL);
        acid = new WasmAcid(ctx, bytes.slice(0), !!opts.offline);
      }
    } catch (e) {
      console.warn('DSP de Rust no disponible, uso la voz con nodos', e);
    }
  }
  return new Engine(ctx, acid ?? new NodeAcid(ctx));
}
