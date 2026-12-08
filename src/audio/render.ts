import type { Project } from '../core/types';
import { eventsAt, exportBars, stepDuration } from '../core/sequencer';
import { createEngine } from './factory';

export interface RenderOptions {
  sampleRate?: number;
  /** Segundos extra para colas de reverb y delay */
  tail?: number;
  onProgress?: (fraction: number) => void;
}

/** Renderiza la canción (o el patrón ×4) más rápido que en tiempo real. */
export async function renderProject(p: Project, o: RenderOptions = {}): Promise<AudioBuffer> {
  const sr = o.sampleRate ?? 44100;
  const bars = exportBars(p);
  const sd = stepDuration(p.bpm);
  const dur = bars * 16 * sd + (o.tail ?? 3);
  const ctx = new OfflineAudioContext(2, Math.ceil(dur * sr), sr);
  const engine = await createEngine(ctx, { offline: true });
  engine.output.connect(ctx.destination);
  engine.apply(p);
  for (let s = 0; s < bars * 16; s++) engine.play(eventsAt(p, s, 0.02 + s * sd, p.mode));
  engine.acid.finalize?.();
  if (o.onProgress) {
    for (let x = 2; x < dur; x += 2) {
      ctx.suspend(x).then(() => { o.onProgress!(x / dur); ctx.resume(); }).catch(() => {});
    }
  }
  return ctx.startRendering();
}
