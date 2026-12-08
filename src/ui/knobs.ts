import type { Project } from '../core/types';
import type { Store } from '../core/store';
import { demoProject } from '../core/project';
import { getPath } from '../core/path';
import { $$, clamp } from './dom';

/** Formatos de valor que muestra la perilla mientras se gira. */
const FMT: Record<string, (v: number) => string> = {
  pct: (v) => Math.round(v * 100) + '%',
  hz: (v) => (v >= 1000 ? (v / 1000).toFixed(1) + ' kHz' : Math.round(v) + ' Hz'),
  s: (v) => (v < 1 ? Math.round(v * 1000) + ' ms' : v.toFixed(1) + ' s'),
  st: (v) => (v > 0 ? '+' : '') + Math.round(v) + ' st',
  ct: (v) => Math.round(v) + ' ct',
  bi: (v) => (v === 0 ? 'centro' : (v < 0 ? 'L ' : 'R ') + Math.round(Math.abs(v) * 100)),
  flt: (v) => (Math.abs(v) < 0.02 ? 'abierto' : (v < 0 ? 'paso bajo ' : 'paso alto ') + Math.round(Math.abs(v) * 100)),
  x: (v) => v.toFixed(2),
};

export interface KnobOpts { sm?: boolean; log?: boolean; bi?: boolean; f?: keyof typeof FMT; step?: number }

/** HTML de una perilla ligada a una ruta del proyecto. */
export function knob(path: string, label: string, min: number, max: number, o: KnobOpts = {}): string {
  return `<div class="kw${o.sm ? ' sm' : ''}"><div class="knob" tabindex="0" role="slider" aria-label="${label}" data-p="${path}" data-min="${min}" data-max="${max}" data-f="${o.f ?? 'pct'}"${o.log ? ' data-log' : ''}${o.bi ? ' data-bi' : ''}${o.step ? ` data-step="${o.step}"` : ''}><i></i></div><span>${label}</span></div>`;
}

const norm = (el: HTMLElement, v: number) => {
  const mn = +el.dataset.min!, mx = +el.dataset.max!;
  return 'log' in el.dataset ? Math.log(v / mn) / Math.log(mx / mn) : (v - mn) / (mx - mn);
};
const denorm = (el: HTMLElement, f: number) => {
  const mn = +el.dataset.min!, mx = +el.dataset.max!;
  f = clamp(f, 0, 1);
  let v = 'log' in el.dataset ? mn * Math.pow(mx / mn, f) : mn + f * (mx - mn);
  const st = +(el.dataset.step ?? 0);
  if (st) v = Math.round(v / st) * st;
  return v;
};

/**
 * Controlador de todas las perillas y controles con `data-p`.
 * Usa delegación de eventos: las vistas solo escriben HTML.
 */
export class KnobController {
  private drag: { el: HTMLElement; y: number; f: number; label: string } | null = null;
  private readonly defaults = demoProject();

  constructor(private readonly store: Store<Project>) {
    const d = document;
    d.addEventListener('pointerdown', (e) => {
      const el = (e.target as Element).closest<HTMLElement>('.knob');
      if (!el) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      el.focus({ preventScroll: true });
      this.drag = { el, y: e.clientY, f: norm(el, this.value(el)), label: el.nextElementSibling!.textContent ?? '' };
      el.parentElement!.classList.add('drag');
      this.paint(el);
    });
    d.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      this.set(this.drag.el, denorm(this.drag.el, this.drag.f + (this.drag.y - e.clientY) / (e.shiftKey ? 600 : 170)));
    });
    const end = () => {
      if (!this.drag) return;
      this.drag.el.parentElement!.classList.remove('drag');
      this.drag.el.nextElementSibling!.textContent = this.drag.label;
      this.drag = null;
    };
    d.addEventListener('pointerup', end);
    d.addEventListener('pointercancel', end);
    d.addEventListener('dblclick', (e) => {
      const el = (e.target as Element).closest<HTMLElement>('.knob');
      if (!el) return;
      const v = getPath(this.defaults, el.dataset.p!);
      if (typeof v === 'number') this.set(el, v);
    });
    d.addEventListener('wheel', (e) => {
      const el = (e.target as Element).closest<HTMLElement>('.knob');
      if (!el) return;
      e.preventDefault();
      this.set(el, denorm(el, norm(el, this.value(el)) - Math.sign(e.deltaY) / 40));
    }, { passive: false });
    d.addEventListener('keydown', (e) => {
      const el = (e.target as Element).closest?.<HTMLElement>('.knob');
      if (!el) return;
      const step = ({ ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 } as Record<string, number>)[e.key];
      if (step) { e.preventDefault(); this.set(el, denorm(el, norm(el, this.value(el)) + step / 40)); }
    });
    // selects y faders con data-p
    d.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement | HTMLSelectElement;
      if (!el.dataset?.p || el.classList.contains('knob')) return;
      const raw = el.value;
      this.store.set(el.dataset.p, el.tagName === 'SELECT' && isNaN(+raw) ? raw : +raw);
    });
  }

  private value(el: HTMLElement) { return this.store.get<number>(el.dataset.p!); }

  private set(el: HTMLElement, v: number) {
    this.store.set(el.dataset.p!, v);
    this.paint(el);
  }

  paint(el: HTMLElement) {
    const v = this.value(el);
    if (typeof v !== 'number') return;
    const f = clamp(norm(el, v), 0, 1), a = -135 + 270 * f;
    let s = -135, l = a + 135;
    if ('bi' in el.dataset) {
      const z = -135 + 270 * clamp(norm(el, 0), 0, 1);
      s = Math.min(a, z);
      l = Math.abs(a - z);
    }
    el.style.setProperty('--r', a + 'deg');
    el.style.setProperty('--s', s + 'deg');
    el.style.setProperty('--l', l + 'deg');
    const txt = FMT[el.dataset.f ?? 'pct'](v);
    el.setAttribute('aria-valuetext', txt);
    if (el.parentElement!.classList.contains('drag')) el.nextElementSibling!.textContent = txt;
  }

  /** Vuelve a pintar todos los controles desde el estado. */
  refresh() {
    for (const el of $$('.knob')) this.paint(el);
    for (const el of $$<HTMLInputElement>('[data-p]')) {
      if (el.classList.contains('knob')) continue;
      const v = this.store.get(el.dataset.p!);
      if (v !== undefined) el.value = String(v);
    }
  }
}
