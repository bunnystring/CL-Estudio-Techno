import { DRUMS, type DrumHit, type Project } from '../../core/types';
import { SetCommand, type Store } from '../../core/store';
import type { AudioService } from '../../audio/service';
import { stepDuration } from '../../core/sequencer';
import { knob } from '../knobs';
import { $, $$, stepButtons } from '../dom';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const BLACK = [1, 3, 6, 8, 10];

function pianoRoll(top: number, baseOctave: number): string {
  let h = '';
  for (let n = top; n >= 0; n--) {
    const k = BLACK.includes(n % 12);
    const name = `${NOTE_NAMES[n % 12]}${Math.floor(n / 12) + baseOctave}`;
    h += `<div class="nl${k ? ' k' : ''}">${name}</div><div class="steps">${Array.from({ length: 16 }, (_, i) =>
      `<button class="pc${k ? ' k' : ''}${i % 4 === 0 ? ' b' : ''}" data-n="${n}" data-i="${i}" aria-label="${name} paso ${i + 1}"></button>`).join('')}</div>`;
  }
  return h;
}

const cur = (s: Store<Project>) => s.state.patterns[s.state.cur];
const curPath = (s: Store<Project>) => `patterns.${s.state.cur}`;

/** Caja de ritmos: filas de pasos con perillas por sonido. */
export class DrumsView {
  constructor(private readonly store: Store<Project>, private readonly audio: AudioService) {
    const root = $('#drG');
    root.innerHTML = DRUMS.map((d) => `<div class="drow" data-r="${d.k}" style="--c:${d.k === 'kick' ? 'var(--dr)' : 'var(--pc)'}">
      <button class="dl" data-pre="${d.k}">${d.n}<small>Escuchar</small></button>
      <div class="dk3">${knob(`drumP.${d.k}.tune`, d.t, d.range[0], d.range[1], { sm: true, log: true, f: 'hz' })}${knob(`drumP.${d.k}.dec`, 'Caída', d.k === 'kick' ? 0.15 : 0.02, d.k === 'kick' ? 1.2 : 0.8, { sm: true, log: true, f: 's' })}${knob(`drumP.${d.k}.lvl`, 'Nivel', 0, 1.2, { sm: true })}</div>
      <div class="steps">${stepButtons('st')}</div></div>`).join('');
    root.addEventListener('click', async (e) => {
      const t = e.target as Element;
      const pre = t.closest<HTMLElement>('[data-pre]');
      if (pre) { const { engine, t: at } = await this.audio.now(); engine.drums.trigger({ k: pre.dataset.pre as never, vel: 2 }, at); return; }
      const b = t.closest<HTMLElement>('.st');
      if (!b) return;
      const r = b.closest<HTMLElement>('.drow')!.dataset.r!;
      const i = +b.dataset.i!;
      const v = ((cur(store).drums[r as keyof Project['drumP']][i] + 1) % 3) as DrumHit;
      store.exec(new SetCommand(`${curPath(store)}.drums.${r}.${i}`, v, 'Paso de batería'));
    });
    store.subscribe((t) => { if (t !== 'params' && t !== 'transport') this.render(); });
    this.render();
  }

  render() {
    const P = cur(this.store);
    for (const row of $$('#drG .drow')) {
      const a = P.drums[row.dataset.r as keyof Project['drumP']];
      $$('.st', row).forEach((b, i) => { b.classList.toggle('v1', a[i] === 1); b.classList.toggle('v2', a[i] === 2); });
    }
  }
}

/** Bajo acid: piano roll de una nota por paso, con acento, slide y octava. */
export class AcidView {
  constructor(private readonly store: Store<Project>, private readonly audio: AudioService) {
    $('#acK').innerHTML = `<label class="fld">Onda<select class="sel" data-p="acidP.wave"><option value="sawtooth">Sierra</option><option value="square">Cuadrada</option></select></label>`
      + knob('acidP.cut', 'Corte', 60, 3000, { log: true, f: 'hz' }) + knob('acidP.res', 'Resonancia', 0, 1) + knob('acidP.env', 'Env mod', 0, 1)
      + knob('acidP.dec', 'Caída', 0.05, 1.2, { log: true, f: 's' }) + knob('acidP.acc', 'Acento', 0, 1) + knob('acidP.dist', 'Distorsión', 0, 1)
      + knob('acidP.tr', 'Transponer', -12, 12, { bi: true, f: 'st', step: 1 }) + knob('acidP.vol', 'Volumen', 0, 1);
    const root = $('#acR');
    root.innerHTML = pianoRoll(12, 2)
      + `<div class="nl sub">Acento</div><div class="steps sub">${stepButtons('tg', 'data-k="a" ')}</div>`
      + `<div class="nl">Slide</div><div class="steps">${stepButtons('tg', 'data-k="s" ')}</div>`
      + `<div class="nl">Octava</div><div class="steps">${stepButtons('tg', 'data-k="o" ')}</div>`;
    root.addEventListener('click', async (e) => {
      const b = (e.target as Element).closest<HTMLElement>('.pc,.tg');
      if (!b) return;
      const i = +b.dataset.i!;
      const st = cur(store).acid[i];
      const path = `${curPath(store)}.acid.${i}`;
      if (b.classList.contains('pc')) {
        const n = +b.dataset.n!;
        store.exec(new SetCommand(path, { ...st, n: st.n === n ? -1 : n }, 'Nota acid'));
        if (st.n !== n && !this.audio.transport.playing) {
          const { engine, t } = await this.audio.now();
          engine.acid.trigger({ step: { n, o: st.o, a: 1, s: 0 }, stepDur: 0.15 }, t);
        }
      } else {
        const k = b.dataset.k as 'a' | 's' | 'o';
        const v = k === 'o' ? (st.o === 0 ? 1 : st.o === 1 ? -1 : 0) : st[k] ? 0 : 1;
        store.exec(new SetCommand(path, { ...st, [k]: v }, 'Paso acid'));
      }
    });
    store.subscribe((t) => { if (t !== 'params' && t !== 'transport') this.render(); });
    this.render();
  }

  render() {
    const A = cur(this.store).acid;
    $$('#acR .pc').forEach((b) => b.classList.toggle('on', A[+b.dataset.i!].n === +b.dataset.n!));
    $$('#acR .tg').forEach((b) => {
      const st = A[+b.dataset.i!], k = b.dataset.k as 'a' | 's' | 'o';
      if (k === 'o') { b.textContent = st.o > 0 ? '↑' : st.o < 0 ? '↓' : '·'; b.classList.toggle('on', st.o !== 0); }
      else b.classList.toggle('on', !!st[k]);
    });
  }
}

const PRESETS: Record<string, Partial<Project['synthP']>> = {
  pad: { wave: 'sawtooth', det: 18, cut: 1400, res: 0.15, env: 0.2, att: 0.6, rel: 2.2 },
  stab: { wave: 'sawtooth', det: 10, cut: 900, res: 0.45, env: 0.8, att: 0.004, rel: 0.25 },
  lead: { wave: 'square', det: 6, cut: 2600, res: 0.3, env: 0.5, att: 0.01, rel: 0.4 },
};

/** Sinte polifónico: piano roll de dos octavas con acordes. */
export class SynthView {
  constructor(private readonly store: Store<Project>, private readonly audio: AudioService, onPreset: () => void) {
    $('#syK').innerHTML = `<label class="fld">Onda<select class="sel" data-p="synthP.wave"><option value="sawtooth">Sierra</option><option value="square">Cuadrada</option><option value="triangle">Triángulo</option></select></label>`
      + knob('synthP.det', 'Detune', 0, 40, { f: 'ct' }) + knob('synthP.cut', 'Corte', 200, 12000, { log: true, f: 'hz' })
      + knob('synthP.res', 'Resonancia', 0, 1) + knob('synthP.env', 'Env', 0, 1)
      + knob('synthP.att', 'Ataque', 0.003, 2, { log: true, f: 's' }) + knob('synthP.rel', 'Release', 0.05, 4, { log: true, f: 's' })
      + knob('synthP.tr', 'Transponer', -12, 12, { bi: true, f: 'st', step: 1 }) + knob('synthP.vol', 'Volumen', 0, 1)
      + `<label class="fld">Duración en este patrón<select class="sel" id="slenSel">${[1, 2, 3, 4, 6, 8, 12, 16].map((n) => `<option value="${n}">${n} ${n > 1 ? 'pasos' : 'paso'}</option>`).join('')}</select></label>`
      + `<div class="fld">Preset<span style="display:flex;gap:4px"><button class="btn" data-sp="pad">Pad</button><button class="btn" data-sp="stab">Stab</button><button class="btn" data-sp="lead">Lead</button></span></div>`;
    $('#syR').innerHTML = pianoRoll(24, 3);
    $('#syR').addEventListener('click', async (e) => {
      const b = (e.target as Element).closest<HTMLElement>('.pc');
      if (!b) return;
      const i = +b.dataset.i!, n = +b.dataset.n!;
      const notes = cur(store).synth[i];
      const next = notes.includes(n) ? notes.filter((x) => x !== n) : [...notes, n].sort((a, c) => a - c);
      store.exec(new SetCommand(`${curPath(store)}.synth.${i}`, next, 'Nota de sinte'));
      if (!notes.includes(n) && !this.audio.transport.playing) {
        const { engine, t } = await this.audio.now();
        engine.synth.trigger({ notes: [n], len: 2, stepDur: stepDuration(store.state.bpm) }, t);
      }
    });
    $('#slenSel').addEventListener('change', (e) =>
      store.exec(new SetCommand(`${curPath(store)}.slen`, +(e.target as HTMLSelectElement).value, 'Duración')));
    $('#syK').addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('[data-sp]');
      if (!b) return;
      Object.assign(store.state.synthP, PRESETS[b.dataset.sp!]);
      store.emit('params');
      onPreset();
    });
    store.subscribe((t) => { if (t !== 'params' && t !== 'transport') this.render(); });
    this.render();
  }

  render() {
    const P = cur(this.store), sy = P.synth;
    $$('#syR .pc').forEach((b) => {
      const i = +b.dataset.i!, n = +b.dataset.n!, on = sy[i].includes(n);
      let tail = false;
      if (!on) for (let j = 1; j < P.slen && j <= i; j++) if (sy[i - j].includes(n)) { tail = true; break; }
      b.classList.toggle('on', on);
      b.classList.toggle('tl', tail);
    });
    ($('#slenSel') as HTMLSelectElement).value = String(P.slen);
  }
}
