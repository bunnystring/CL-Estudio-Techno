import { detectBpm, overviewPeaks } from './bpm';

export interface DeckClock {
  /** Tempo del proyecto */
  bpm(): number;
  /** ¿Está sonando el transporte? */
  running(): boolean;
  /** Próximo tiempo del transporte */
  nextBeat(): number;
}

/** Deck DJ: reproduce una pista con tempo propio o sincronizada al proyecto. */
export class Deck {
  buf: AudioBuffer | null = null;
  name = '';
  bpm = 128;
  first = 0;
  sync = true;
  pitch = 0;
  nudge = 0;
  playing = false;
  peaks: Float32Array | null = null;
  private src: AudioBufferSourceNode | null = null;
  private t0 = 0;
  private off = 0;
  private pos = 0;
  private rate = 1;
  onChange: () => void = () => {};

  constructor(private readonly ctx: AudioContext, private readonly out: AudioNode, private readonly clock: DeckClock) {}

  get effectiveBpm() { return this.bpm * this.rate / (1 + this.nudge); }

  private target() { return (this.sync ? this.clock.bpm() / this.bpm : 1 + this.pitch / 100) * (1 + this.nudge); }

  position() {
    if (!this.buf) return 0;
    if (!this.playing) return this.pos;
    return Math.min(this.buf.duration, this.off + Math.max(0, this.ctx.currentTime - this.t0) * this.rate);
  }

  async load(file: File): Promise<void> {
    const buf = await this.ctx.decodeAudioData(await file.arrayBuffer());
    this.stopSource();
    this.playing = false;
    const r = detectBpm(buf.getChannelData(0), buf.sampleRate);
    Object.assign(this, { buf, name: file.name.replace(/\.[^.]+$/, ''), bpm: r.bpm, first: r.first, pos: 0 });
    this.peaks = overviewPeaks(buf.getChannelData(0));
    this.updateRate();
  }

  updateRate() {
    const r = this.target();
    if (this.playing && this.ctx.currentTime >= this.t0) { this.off = this.position(); this.t0 = this.ctx.currentTime; }
    this.rate = r;
    this.src?.playbackRate.setValueAtTime(r, this.ctx.currentTime);
    this.onChange();
  }

  private stopSource() {
    if (!this.src) return;
    this.src.onended = null;
    try { this.src.stop(); } catch { /* ya parado */ }
    this.src.disconnect();
    this.src = null;
  }

  toggle() {
    if (!this.buf) return;
    if (this.playing) { this.pos = this.position(); this.stopSource(); this.playing = false; this.onChange(); return; }
    this.rate = this.target();
    let at = this.ctx.currentTime + 0.03, off = this.pos;
    if (this.sync && this.clock.running()) {
      at = this.clock.nextBeat();
      const tb = 60 / this.bpm;
      off = this.first + Math.round((off - this.first) / tb) * tb;
      if (off < 0) off += tb;
    }
    const s = this.ctx.createBufferSource();
    s.buffer = this.buf;
    s.playbackRate.value = this.rate;
    s.connect(this.out);
    s.onended = () => { if (this.src === s) { this.src = null; this.playing = false; this.pos = 0; this.onChange(); } };
    s.start(at, off);
    Object.assign(this, { src: s, t0: at, off, playing: true });
    this.onChange();
  }

  seek(seconds: number) {
    const was = this.playing;
    if (was) { this.stopSource(); this.playing = false; }
    this.pos = Math.max(0, seconds);
    if (was) this.toggle();
    this.onChange();
  }
}
