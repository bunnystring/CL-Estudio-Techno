import { CHANNELS, LANES, MAX_BARS, type LaneKey, type Project } from '../../core/types';
import { BatchCommand, SetCommand, type Store } from '../../core/store';
import { knob } from '../knobs';
import { $, $$, clamp } from '../dom';
import type { AudioService } from '../../audio/service';

/** Mezclador: una tira por canal, efectos y master. */
export class MixerView {
  constructor(private readonly store: Store<Project>) {
    $('#mixG').innerHTML = CHANNELS.map((c) => `<div class="strip" style="--c:${c.c}"><b>${c.n}</b>
      <div class="kg">${knob(`mix.${c.k}.flt`, 'Filtro', -1, 1, { bi: true, sm: true, f: 'flt' })}${knob(`mix.${c.k}.pan`, 'Paneo', -1, 1, { bi: true, sm: true, f: 'bi' })}${knob(`mix.${c.k}.dly`, 'Delay', 0, 1, { sm: true })}${knob(`mix.${c.k}.rev`, 'Reverb', 0, 1, { sm: true })}${knob(`mix.${c.k}.flg`, 'Flanger', 0, 1, { sm: true })}${c.k === 'kick' ? '<div class="kw sm"></div>' : knob(`mix.${c.k}.sc`, 'Sidechain', 0, 1, { sm: true })}</div>
      <div class="fv"><div class="vu"><i data-vu="${c.k}"></i></div><input type="range" class="vf" data-p="mix.${c.k}.vol" min="0" max="1" step="0.01" aria-label="Volumen ${c.n}"></div>
      <div class="ms"><button class="mute" data-m="${c.k}" aria-label="Silenciar ${c.n}">M</button><button class="solo" data-so="${c.k}" aria-label="Solo ${c.n}">S</button></div></div>`).join('')
      + `<div class="fx"><div><h3>Delay</h3><div class="row"><label class="fld">Tiempo<select class="sel" data-p="fx.dTime"><option value="0.25">1/16</option><option value="0.5">1/8</option><option value="0.75">3/16</option><option value="1">1/4</option><option value="1.5">3/8</option></select></label>${knob('fx.dFb', 'Feedback', 0, 0.9, { sm: true })}${knob('fx.dTone', 'Tono', 500, 10000, { sm: true, log: true, f: 'hz' })}</div></div>
      <div><h3>Reverb</h3><div class="row">${knob('fx.rSize', 'Tamaño', 0.4, 6, { sm: true, f: 's', step: 0.1 })}</div></div>
      <div><h3>Flanger</h3><div class="row">${knob('fx.fRate', 'Velocidad', 0.05, 4, { sm: true, log: true, f: 'x' })}${knob('fx.fDepth', 'Profundidad', 0, 1, { sm: true })}${knob('fx.fFb', 'Feedback', 0, 1, { sm: true })}</div></div>
      <div><h3>Master</h3><div class="row">${knob('master.flt', 'Filtro', -1, 1, { bi: true, sm: true, f: 'flt' })}${knob('master.vol', 'Volumen', 0, 1.2, { sm: true })}</div></div></div>`;
    $('#mixG').addEventListener('click', (e) => {
      const t = e.target as Element;
      const m = t.closest<HTMLElement>('[data-m]'), so = t.closest<HTMLElement>('[data-so]');
      if (m) store.set(`mix.${m.dataset.m}.mute`, store.get(`mix.${m.dataset.m}.mute`) ? 0 : 1);
      else if (so) store.set(`mix.${so.dataset.so}.solo`, store.get(`mix.${so.dataset.so}.solo`) ? 0 : 1);
    });
    store.subscribe(() => this.render());
    this.render();
  }

  render() {
    const mix = this.store.state.mix as Record<string, { mute: number; solo: number }>;
    $$('.mute').forEach((b) => b.classList.toggle('on', !!mix[b.dataset.m!].mute));
    $$('.solo').forEach((b) => b.classList.toggle('on', !!mix[b.dataset.so!].solo));
  }
}

/** Arreglo: pistas × compases; se pinta con el patrón seleccionado. */
export class SongView {
  private paint: { lane: LaneKey; value: number; batch: SetCommand<Project>[] } | null = null;

  constructor(private readonly store: Store<Project>, private readonly audio: AudioService) {
    const grid = $('#sgG');
    grid.addEventListener('pointerdown', async (e) => {
      const t = e.target as Element;
      const sb = t.closest<HTMLElement>('[data-sb]');
      if (sb) {
        this.audio.transport.startBar = +sb.dataset.sb!;
        if (store.state.mode !== 'song') store.set('mode', 'song', 'selection');
        await this.audio.ensure();
        if (this.audio.transport.playing) this.audio.transport.stop();
        this.audio.transport.start();
        this.render();
        return;
      }
      const c = t.closest<HTMLElement>('.sc');
      if (!c) return;
      e.preventDefault();
      const lane = c.dataset.ln as LaneKey, b = +c.dataset.b!;
      const value = store.state.song.lanes[lane][b] === store.state.cur ? -1 : store.state.cur;
      this.paint = { lane, value, batch: [] };
      this.paintCell(c, b);
    });
    grid.addEventListener('pointerover', (e) => {
      if (!this.paint || !(e as PointerEvent).buttons) return;
      const c = (e.target as Element).closest<HTMLElement>('.sc');
      if (c && c.dataset.ln === this.paint.lane) this.paintCell(c, +c.dataset.b!);
    });
    document.addEventListener('pointerup', () => {
      if (!this.paint) return;
      const cmds = this.paint.batch;
      this.paint = null;
      if (cmds.length) {
        // ya se aplicaron en vivo: se deshacen y se vuelven a hacer como un solo comando
        for (const c of [...cmds].reverse()) c.undo(store.state);
        store.exec(new BatchCommand('Pintar canción', cmds), 'song');
      }
    });
    $('#slen').addEventListener('change', (e) => {
      const len = clamp(Math.round(+(e.target as HTMLInputElement).value || 32), 4, MAX_BARS);
      store.exec(new SetCommand('song.len', len, 'Largo de canción'), 'song');
      if (this.audio.transport.startBar >= len) this.audio.transport.startBar = 0;
    });
    $('#sclr').addEventListener('click', () =>
      store.exec(new BatchCommand('Vaciar canción', LANES.map((l) => new SetCommand<Project>(`song.lanes.${l.k}`, Array(MAX_BARS).fill(-1)))), 'song'));
    store.subscribe((t) => { if (t === 'song' || t === 'all' || t === 'selection') this.render(); });
    this.render();
  }

  private paintCell(c: HTMLElement, b: number) {
    const p = this.paint!;
    if (this.store.state.song.lanes[p.lane][b] === p.value) return;
    const cmd = new SetCommand<Project>(`song.lanes.${p.lane}.${b}`, p.value);
    cmd.execute(this.store.state);
    p.batch.push(cmd);
    c.classList.toggle('f', p.value >= 0);
    c.textContent = p.value >= 0 ? String(p.value + 1) : '';
  }

  render() {
    const L = this.store.state.song.len, grid = $('#sgG'), start = this.audio.transport.startBar;
    ($('#slen') as HTMLInputElement).value = String(L);
    grid.style.gridTemplateColumns = `96px repeat(${L},34px)`;
    let h = '<div class="lab" style="grid-row:1;grid-column:1"></div>';
    for (let b = 0; b < L; b++) h += `<button class="bn${b === start ? ' q' : ''}" style="grid-row:1;grid-column:${b + 2}" data-sb="${b}" aria-label="Empezar en el compás ${b + 1}">${b + 1}</button>`;
    LANES.forEach((ln, r) => {
      h += `<div class="lab" style="grid-row:${r + 2};grid-column:1;color:${ln.c}">${ln.n}</div>`;
      for (let b = 0; b < L; b++) {
        const v = this.store.state.song.lanes[ln.k][b];
        h += `<button class="sc${v >= 0 ? ' f' : ''}" style="grid-row:${r + 2};grid-column:${b + 2};--c:${ln.c}" data-ln="${ln.k}" data-b="${b}" aria-label="${ln.n} compás ${b + 1}">${v >= 0 ? v + 1 : ''}</button>`;
      }
    });
    grid.innerHTML = h;
  }
}
