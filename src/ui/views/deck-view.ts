import type { AudioService } from '../../audio/service';
import type { Deck } from '../../deck/deck';
import { $, ICON, clamp } from '../dom';

/** Vista del deck DJ: carga, forma de onda, sync y tempo. */
export class DeckView {
  constructor(private readonly audio: AudioService) {
    const deck = async (): Promise<Deck> => { await audio.ensure(); const d = audio.deck!; d.onChange = () => this.paint(); return d; };
    const load = async (f: File) => {
      const d = await deck();
      $('#dkT').textContent = f.name;
      $('#dkS').textContent = 'Leyendo el audio y detectando el tempo…';
      try {
        await d.load(f);
        const m = Math.floor(d.buf!.duration / 60), s = Math.round(d.buf!.duration % 60);
        $('#dkS').textContent = `${m}:${String(s).padStart(2, '0')} · tempo detectado ${d.bpm} BPM. Corrígelo si no cuadra.`;
        this.draw();
      } catch {
        $('#dkS').textContent = 'No se pudo leer este archivo. Prueba con MP3, WAV u OGG.';
      }
    };
    $('#dkF').addEventListener('change', (e) => {
      const input = e.target as HTMLInputElement, f = input.files?.[0];
      input.value = '';
      if (f) void load(f);
    });
    const box = $('#dk .dkw');
    box.addEventListener('dragover', (e) => e.preventDefault());
    box.addEventListener('drop', (e) => { e.preventDefault(); const f = (e as DragEvent).dataTransfer?.files[0]; if (f) void load(f); });
    $('#dkP').addEventListener('click', async () => (await deck()).toggle());
    $('#dkCue').addEventListener('click', async () => { const d = await deck(); d.seek(d.first); });
    $('#dkSync').addEventListener('click', async () => { const d = await deck(); d.sync = !d.sync; d.updateRate(); });
    $('#dkO').addEventListener('change', async (e) => {
      const v = +(e.target as HTMLInputElement).value, d = await deck();
      if (v >= 40 && v <= 250) { d.bpm = v; d.updateRate(); }
    });
    $('#dkH').addEventListener('click', async () => { const d = await deck(); d.bpm /= 2; d.updateRate(); });
    $('#dkX').addEventListener('click', async () => { const d = await deck(); d.bpm *= 2; d.updateRate(); });
    $('#dkPi').addEventListener('input', async (e) => {
      const d = await deck();
      d.pitch = +(e.target as HTMLInputElement).value;
      d.sync = false;
      d.updateRate();
    });
    for (const [id, v] of [['#dkN1', -0.04], ['#dkN2', 0.04]] as const) {
      const b = $(id);
      b.addEventListener('pointerdown', async () => { const d = await deck(); d.nudge = v; d.updateRate(); });
      const off = () => { const d = audio.deck; if (d && d.nudge) { d.nudge = 0; d.updateRate(); } };
      b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
    }
    $('#dkW').addEventListener('pointerdown', (e) => {
      const d = audio.deck;
      if (!d?.buf) return;
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      d.seek(clamp((e.clientX - r.left) / r.width, 0, 1) * d.buf.duration);
    });
    this.paint();
  }

  paint() {
    const d = this.audio.deck;
    $('#dkP').innerHTML = d?.playing ? ICON.pause : ICON.play;
    $('#dkP').classList.toggle('on', !!d?.playing);
    $('#dkSync').classList.toggle('on', d ? d.sync : true);
    $('#dkB').textContent = d?.buf ? d.effectiveBpm.toFixed(1) : '—';
    const o = $('#dkO') as HTMLInputElement;
    if (d?.buf && document.activeElement !== o) o.value = d.bpm.toFixed(2);
    $('#dkPv').textContent = d ? `${d.pitch > 0 ? '+' : ''}${d.pitch.toFixed(1)}%` : '0.0%';
  }

  draw() {
    const cv = $('#dkC') as HTMLCanvasElement, r = cv.getBoundingClientRect();
    if (!r.width) return;
    const dpr = devicePixelRatio || 1, W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d')!;
    g.fillStyle = '#0b0c0e';
    g.fillRect(0, 0, W, H);
    const d = this.audio.deck;
    if (!d?.peaks || !d.buf) {
      g.fillStyle = '#a3a6ae';
      g.font = `${14 * dpr}px Archivo,sans-serif`;
      g.fillText('La forma de onda aparece al cargar una pista', 16 * dpr, H / 2);
      return;
    }
    const px = (d.position() / d.buf.duration) * W;
    for (let x = 0; x < W; x++) {
      const v = d.peaks[Math.floor((x / W) * d.peaks.length)] * H * 0.46;
      g.fillStyle = x < px ? '#7d7868' : '#e9e2cf';
      g.fillRect(x, H / 2 - v, 1, v * 2);
    }
    g.fillStyle = '#ff5a3c';
    g.fillRect(px - dpr, 0, 2 * dpr, H);
  }
}
