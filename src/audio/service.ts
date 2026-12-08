import type { Project } from '../core/types';
import type { Store } from '../core/store';
import { Deck } from '../deck/deck';
import type { Engine } from './engine';
import { createEngine } from './factory';
import { Transport } from './transport';

/**
 * Punto único de acceso al audio en vivo. Crea el contexto en el primer gesto
 * del usuario (los navegadores lo exigen) y mantiene el motor al día con el estado.
 */
export class AudioService {
  ctx: AudioContext | null = null;
  engine: Engine | null = null;
  deck: Deck | null = null;
  readonly transport: Transport;
  private ready: Promise<Engine> | null = null;

  constructor(private readonly store: Store<Project>) {
    this.transport = new Transport(store, () => this.engine!);
    store.subscribe((topic) => {
      if (!this.engine) return;
      if (topic === 'params' || topic === 'all') {
        this.engine.apply(store.state);
        this.deck?.updateRate();
      }
    });
  }

  ensure(): Promise<Engine> {
    if (!this.ready) {
      const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
      this.ready = createEngine(ctx).then((e) => {
        e.output.connect(ctx.destination);
        e.apply(this.store.state);
        this.engine = e;
        this.deck = new Deck(ctx, e.mixer.channels.deck.input, {
          bpm: () => this.store.state.bpm,
          running: () => this.transport.playing,
          nextBeat: () => this.transport.nextBeatTime(),
        });
        return e;
      });
    }
    if (this.ctx!.state !== 'running') void this.ctx!.resume();
    return this.ready;
  }

  /** Para pruebas rápidas de sonido (preescucha al editar). */
  async now(): Promise<{ engine: Engine; t: number }> {
    const engine = await this.ensure();
    engine.apply(this.store.state);
    return { engine, t: engine.ctx.currentTime + 0.01 };
  }
}
