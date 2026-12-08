import type { Project } from '../core/types';
import { STEPS } from '../core/types';
import { eventsAt, stepDuration, type StepEvents } from '../core/sequencer';
import type { Store } from '../core/store';
import type { Engine } from './engine';

/**
 * Transporte en tiempo real (patrón Mediator): coordina el reloj,
 * el motor, el cambio de patrón en cola y quien quiera saber la posición.
 * Agenda con 120 ms de anticipación para que el tempo no tiemble.
 */
export class Transport {
  playing = false;
  /** Patrón que entra al terminar el compás (modo patrón) */
  queued = -1;
  startBar = 0;
  private step = 0;
  private next = 0;
  private timer = 0;
  private visual: StepEvents[] = [];
  private listeners = new Set<(ev: StepEvents | null) => void>();

  constructor(private readonly store: Store<Project>, private readonly engine: () => Engine) {}

  onStep(fn: (ev: StepEvents | null) => void) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  start() {
    const e = this.engine();
    const p = this.store.state;
    this.playing = true;
    this.step = p.mode === 'song' ? this.startBar * STEPS : 0;
    this.next = e.ctx.currentTime + 0.06;
    this.visual = [];
    this.tick();
    this.store.emit('transport');
  }

  stop() {
    this.playing = false;
    clearTimeout(this.timer);
    this.visual = [];
    this.queued = -1;
    this.engine().silence();
    for (const fn of this.listeners) fn(null);
    this.store.emit('transport');
  }

  toggle() { this.playing ? this.stop() : this.start(); }

  /** Momento del próximo tiempo (para que el deck entre a tiempo). */
  nextBeatTime(): number {
    const sd = stepDuration(this.store.state.bpm);
    return this.next + ((4 - (this.step % 4)) % 4) * sd;
  }

  private tick = () => {
    const e = this.engine();
    const p = this.store.state;
    const sd = stepDuration(p.bpm);
    while (this.next < e.ctx.currentTime + 0.12) {
      if (p.mode === 'pat' && this.step % STEPS === 0 && this.queued >= 0) {
        p.cur = this.queued;
        this.queued = -1;
        queueMicrotask(() => this.store.emit('selection'));
      }
      const ev = eventsAt(p, this.step, this.next, p.mode);
      e.play(ev);
      this.visual.push(ev);
      this.next += sd;
      this.step++;
    }
    this.timer = window.setTimeout(this.tick, 25);
  };

  /** Llamar en cada cuadro: avisa los pasos que ya están sonando. */
  poll() {
    if (!this.playing) return;
    const now = this.engine().ctx.currentTime;
    let last: StepEvents | null = null;
    while (this.visual.length && this.visual[0].time <= now) last = this.visual.shift()!;
    if (last) for (const fn of this.listeners) fn(last);
  }
}
