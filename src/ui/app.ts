import { CHANNELS, type Project } from '../core/types';
import { BatchCommand, SetCommand, Store } from '../core/store';
import { demoProject, emptyPattern, isProject, mergeProject } from '../core/project';
import { clone } from '../core/path';
import { randomAcid, randomDrums, randomSynth } from '../core/generators';
import { AudioService } from '../audio/service';
import { renderProject } from '../audio/render';
import { meter } from '../audio/util';
import { wavEncoder, type AudioEncoder } from '../export/encoders';
import { BrowserSaver, type FileSaver } from '../export/saver';
import { KnobController, knob } from './knobs';
import { $, $$, ICON, clamp, toast } from './dom';
import { AcidView, DrumsView, SynthView } from './views/instruments';
import { MixerView, SongView } from './views/arrange';
import { DeckView } from './views/deck-view';

const STORAGE_KEY = 'estudio-techno-v1';
type Tab = 'dr' | 'ac' | 'sy' | 'mx' | 'sg' | 'dk';
type Part = 'drums' | 'acid' | 'synth' | 'all';

export interface AppDeps {
  saver?: FileSaver;
  encoder?: AudioEncoder;
}

/** Arma la aplicación: estado, audio, vistas y atajos. */
export class App {
  readonly store: Store<Project>;
  readonly audio: AudioService;
  private knobs: KnobController;
  private deckView: DeckView;
  private tab: Tab = 'dr';
  private clip: { part: Part; data: unknown } | null = null;
  private saver: FileSaver;
  private encoder: AudioEncoder;
  private recorder: MediaRecorder | null = null;

  constructor(deps: AppDeps = {}) {
    this.saver = deps.saver ?? new BrowserSaver();
    this.encoder = deps.encoder ?? wavEncoder;
    this.store = new Store(this.load());
    this.audio = new AudioService(this.store);
    $('#swW').innerHTML = knob('swing', 'Swing', 0, 0.5).replace(/^<div class="kw">|<\/div>$/g, '');
    this.knobs = new KnobController(this.store);
    new DrumsView(this.store, this.audio);
    new AcidView(this.store, this.audio);
    new SynthView(this.store, this.audio, () => this.knobs.refresh());
    new MixerView(this.store);
    new SongView(this.store, this.audio);
    this.deckView = new DeckView(this.audio);
    this.bindTransport();
    this.bindBank();
    this.bindFiles();
    this.bindKeys();
    this.installPlayhead();
    this.audio.transport.onStep((ev) => this.onStep(ev));
    this.store.subscribe((t) => {
      this.persist();
      if (t === 'all') this.knobs.refresh();
      if (t !== 'params') this.renderBank();
      if (t === 'transport' || t === 'selection' || t === 'all') this.renderTransport();
    });
    this.knobs.refresh();
    this.renderBank();
    this.renderTransport();
    requestAnimationFrame(this.frame);
  }

  // ---------- estado y guardado ----------
  private load(): Project {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? mergeProject(JSON.parse(raw)) : demoProject();
    } catch {
      return demoProject();
    }
  }

  private saveTimer = 0;
  private persist() {
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.store.state)); } catch { /* sin espacio o bloqueado */ }
    }, 400);
  }

  private get pat() { return this.store.state.patterns[this.store.state.cur]; }

  // ---------- transporte ----------
  private bindTransport() {
    const s = this.store, tr = this.audio.transport;
    $('#play').addEventListener('click', async () => { await this.audio.ensure(); tr.toggle(); });
    const mode = (m: Project['mode']) => async () => {
      s.set('mode', m, 'selection');
      if (tr.playing) { tr.stop(); await this.audio.ensure(); tr.start(); }
    };
    $('#mPat').addEventListener('click', mode('pat'));
    $('#mSong').addEventListener('click', mode('song'));
    const setBpm = (v: number) => s.set('bpm', clamp(Math.round(v || s.state.bpm), 80, 190));
    $('#bpm').addEventListener('change', (e) => setBpm(+(e.target as HTMLInputElement).value));
    $('#bD').addEventListener('click', () => setBpm(s.state.bpm - 1));
    $('#bU').addEventListener('click', () => setBpm(s.state.bpm + 1));
    this.store.subscribe((t) => { if (t === 'params' || t === 'all') ($('#bpm') as HTMLInputElement).value = String(s.state.bpm); });
    ($('#bpm') as HTMLInputElement).value = String(s.state.bpm);
  }

  private renderTransport() {
    const tr = this.audio.transport, p = this.store.state;
    const b = $('#play');
    b.innerHTML = tr.playing ? ICON.stop : ICON.play;
    b.classList.toggle('on', tr.playing);
    b.setAttribute('aria-label', tr.playing ? 'Parar' : 'Reproducir');
    $('#mPat').classList.toggle('on', p.mode === 'pat');
    $('#mSong').classList.toggle('on', p.mode === 'song');
    if (!tr.playing) {
      $('#pos').innerHTML = `<b>${p.mode === 'song' ? 'Canción' : 'Patrón ' + (p.cur + 1)}</b>Detenido`;
      this.setNow(-1, -1);
    }
  }

  private installPlayhead() {
    let css = '';
    for (let i = 0; i < 16; i++) css += `[data-now="${i}"] [data-i="${i}"]{filter:brightness(1.6);outline:1px solid #fff5;outline-offset:-1px}`;
    for (let b = 0; b < 64; b++) css += `[data-bar="${b}"] [data-b="${b}"],[data-bar="${b}"] [data-sb="${b}"]{outline:2px solid var(--ink);outline-offset:-2px}`;
    const st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
  }

  private setNow(pos: number, bar: number) {
    for (const id of ['dr', 'ac', 'sy']) $('#' + id).dataset.now = String(pos);
    $('#sg').dataset.bar = String(this.store.state.mode === 'song' ? bar : -1);
  }

  private playingLanes: number[] = [];
  private onStep(ev: import('../core/sequencer').StepEvents | null) {
    if (!ev) { this.playingLanes = []; this.renderBank(); return; }
    const p = this.store.state;
    this.setNow(ev.pos, ev.bar);
    $('#pos').innerHTML = `<b>Compás ${ev.bar + 1}${p.mode === 'song' ? ' / ' + p.song.len : ''}</b>Paso ${ev.pos + 1}`;
    const lanes = [ev.lanes.dr, ev.lanes.ac, ev.lanes.sy];
    if (lanes.join() !== this.playingLanes.join()) { this.playingLanes = lanes; this.renderBank(); }
  }

  // ---------- banco de patrones ----------
  private bindBank() {
    const s = this.store;
    $('#pats').addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('[data-pi]');
      if (b) this.selectPattern(+b.dataset.pi!);
    });
    $('#pname').addEventListener('input', (e) => { this.pat.name = (e.target as HTMLInputElement).value; this.persist(); this.renderBank(); });
    $('#tabs').addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('[data-t]');
      if (!b) return;
      this.tab = b.dataset.t as Tab;
      $$('#tabs button').forEach((x) => x.classList.toggle('on', x === b));
      $$('.panel').forEach((p) => p.classList.toggle('on', p.id === this.tab));
      if (this.tab === 'dk') this.deckView.draw();
    });
    const base = () => `patterns.${s.state.cur}`;
    $('#cp').addEventListener('click', () => {
      const part = this.part();
      const P = this.pat;
      this.clip = { part, data: clone(part === 'all' ? P : part === 'synth' ? { synth: P.synth, slen: P.slen } : P[part]) };
      toast(part === 'all' ? 'Patrón copiado' : `Copiado: ${({ drums: 'batería', acid: 'bajo acid', synth: 'sinte' } as const)[part]}`);
    });
    $('#ps').addEventListener('click', () => {
      if (!this.clip) { toast('Primero copia algo'); return; }
      const { part, data } = this.clip;
      const d = clone(data) as Record<string, unknown>;
      if (part === 'all') s.exec(new SetCommand(base(), { ...d, name: this.pat.name }, 'Pegar patrón'));
      else if (part === 'synth') s.exec(new BatchCommand('Pegar sinte', [new SetCommand(`${base()}.synth`, d.synth), new SetCommand(`${base()}.slen`, d.slen)]));
      else s.exec(new SetCommand(`${base()}.${part}`, d, 'Pegar'));
      toast(`Pegado en el patrón ${s.state.cur + 1}`);
    });
    $('#cl').addEventListener('click', () => {
      const part = this.part(), e = emptyPattern(this.pat.name);
      if (part === 'all') s.exec(new SetCommand(base(), e, 'Limpiar patrón'));
      else s.exec(new SetCommand(`${base()}.${part}`, e[part], 'Limpiar'));
    });
    $('#rnd').addEventListener('click', () => {
      const part = this.part(), cmds: SetCommand<Project>[] = [];
      if (part === 'drums' || part === 'all') cmds.push(new SetCommand(`${base()}.drums`, randomDrums()));
      if (part === 'acid' || part === 'all') cmds.push(new SetCommand(`${base()}.acid`, randomAcid()));
      if (part === 'synth' || part === 'all') {
        const r = randomSynth();
        cmds.push(new SetCommand(`${base()}.synth`, r.synth), new SetCommand(`${base()}.slen`, r.slen));
      }
      s.exec(new BatchCommand('Aleatorio', cmds));
      toast('Variación nueva. Deshacer la quita.');
    });
    $('#undo').addEventListener('click', () => this.undo());
    $('#redo').addEventListener('click', () => { if (!s.redo()) toast('Nada que rehacer'); });
  }

  private undo() { if (!this.store.undo()) toast('Nada que deshacer'); }

  private part(): Part {
    return this.tab === 'dr' ? 'drums' : this.tab === 'ac' ? 'acid' : this.tab === 'sy' ? 'synth' : 'all';
  }

  private selectPattern(i: number) {
    const tr = this.audio.transport, s = this.store;
    if (tr.playing && s.state.mode === 'pat' && i !== s.state.cur) {
      tr.queued = tr.queued === i ? -1 : i;
      this.renderBank();
      return;
    }
    s.set('cur', i, 'selection');
  }

  private renderBank() {
    const s = this.store.state, tr = this.audio.transport;
    const playing = new Set(tr.playing ? this.playingLanes : []);
    $('#pats').innerHTML = s.patterns.map((_, i) =>
      `<button class="pat${i === s.cur ? ' sel' : ''}${i === tr.queued ? ' q' : ''}${playing.has(i) ? ' pl' : ''}" data-pi="${i}"><b>${i + 1}</b><span></span></button>`).join('');
    $$('#pats .pat span').forEach((el, i) => { el.textContent = s.patterns[i].name || 'Patrón'; });
    const n = $('#pname') as HTMLInputElement;
    if (document.activeElement !== n) n.value = this.pat.name;
  }

  // ---------- archivos, exportación y grabación ----------
  private bindFiles() {
    const s = this.store;
    $('#sv').addEventListener('click', () => this.saver.save('mi-tema-techno.json', JSON.stringify(s.state)));
    $('#op').addEventListener('change', async (e) => {
      const input = e.target as HTMLInputElement, f = input.files?.[0];
      input.value = '';
      if (!f) return;
      try {
        const d = JSON.parse(await f.text());
        if (!isProject(d)) throw new Error('no es un proyecto');
        s.replace(mergeProject(d));
        toast('Proyecto abierto');
      } catch {
        toast('Ese archivo no es un proyecto de Estudio Techno');
      }
    });
    $('#nw').addEventListener('click', () => {
      const mode = s.state.mode;
      s.replace({ ...demoProject(), mode });
      toast('Demo cargada');
    });
    let busy = false;
    $('#exp').addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      const btn = $('#exp');
      btn.textContent = 'Renderizando…';
      try {
        const p = clone(s.state);
        const buf = await renderProject(p, { onProgress: (f) => { btn.textContent = `Renderizando ${Math.round(f * 100)}%`; } });
        const name = `${p.mode === 'song' ? 'cancion' : 'patron-' + (p.cur + 1)}-${p.bpm}bpm`;
        await this.saver.save(`${name}.${this.encoder.extension}`, this.encoder.encode(buf, name));
        toast('Exportación lista');
      } catch (err) {
        console.error(err);
        toast('No se pudo exportar');
      }
      btn.textContent = 'Exportar WAV';
      busy = false;
    });
    $('#rec').addEventListener('click', () => void this.toggleRecording());
  }

  private async toggleRecording() {
    const btn = $('#rec');
    if (this.recorder) { this.recorder.stop(); return; }
    const engine = await this.audio.ensure();
    if (!window.MediaRecorder) { toast('Tu navegador no permite grabar'); return; }
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported(m));
    if (!mime) { toast('Tu navegador no permite grabar'); return; }
    const dest = this.audio.ctx!.createMediaStreamDestination();
    engine.output.connect(dest);
    const rec = new MediaRecorder(dest.stream, { mimeType: mime });
    const parts: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    rec.onstop = () => {
      engine.output.disconnect(dest);
      this.recorder = null;
      btn.classList.remove('on');
      btn.textContent = 'Grabar en vivo';
      void this.saver.save(`sesion-en-vivo.${mime.includes('mp4') ? 'm4a' : 'webm'}`, new Blob(parts, { type: mime }));
    };
    rec.start(500);
    this.recorder = rec;
    btn.classList.add('on');
    btn.textContent = 'Parar grabación';
    if (!this.audio.transport.playing) this.audio.transport.start();
    toast('Grabando: mueve los controles y pulsa Parar grabación');
  }

  // ---------- teclado y cuadros ----------
  private bindKeys() {
    document.addEventListener('keydown', async (e) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.isContentEditable) return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.code === 'Space') { e.preventDefault(); await this.audio.ensure(); this.audio.transport.toggle(); }
      else if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) this.store.redo(); else this.undo(); }
      else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); this.store.redo(); }
      else if (/^[1-8]$/.test(e.key) && !mod) this.selectPattern(+e.key - 1);
    });
  }

  private vuEls: HTMLElement[] | null = null;
  private frame = () => {
    const e = this.audio.engine;
    this.audio.transport.poll();
    if (e) {
      $('#vuM').style.width = meter(e.mixer.analyser) * 100 + '%';
      if (this.tab === 'mx') {
        this.vuEls ??= $$('[data-vu]');
        for (const el of this.vuEls) el.style.height = meter(e.mixer.channels[el.dataset.vu as (typeof CHANNELS)[number]['k']].analyser) * 100 + '%';
      }
    }
    if (this.tab === 'dk' && this.audio.deck?.buf) this.deckView.draw();
    requestAnimationFrame(this.frame);
  };
}
