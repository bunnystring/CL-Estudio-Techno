/** Utilidades de Web Audio compartidas por instrumentos y efectos. */

const noiseCache = new Map<number, AudioBuffer>();

export function noise(c: BaseAudioContext): AudioBuffer {
  let b = noiseCache.get(c.sampleRate);
  if (!b) {
    b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(c.sampleRate, b);
  }
  return b;
}

export function biquad(c: BaseAudioContext, type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
  const b = c.createBiquadFilter();
  b.type = type;
  b.frequency.value = freq;
  b.Q.value = q;
  return b;
}

/** Envolvente exponencial ataque-caída sobre una ganancia. */
export function envelope(g: GainNode, t: number, peak: number, decay: number, attack = 0.002): void {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

export function impulse(c: BaseAudioContext, seconds: number): AudioBuffer {
  const n = Math.floor(c.sampleRate * seconds);
  const b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2);
  }
  return b;
}

export function driveCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = amount * 60;
  const n = 1024;
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    a[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return a;
}

/** Perilla de filtro DJ: negativo = paso bajo, positivo = paso alto. */
export function djFilter(v: number): { lp: number; hp: number; q: number } {
  if (v < -0.02) return { lp: 20000 * Math.pow(0.012, -v), hp: 20, q: 0.7 + Math.abs(v) * 5 };
  if (v > 0.02) return { lp: 20000, hp: 20 * Math.pow(400, v), q: 0.7 + v * 5 };
  return { lp: 20000, hp: 20, q: 0.7 };
}

/** Nivel 0..1 (escala de 48 dB) a partir de un analizador. */
const scratch = new WeakMap<AnalyserNode, Float32Array<ArrayBuffer>>();
export function meter(an: AnalyserNode): number {
  let b = scratch.get(an);
  if (!b) { b = new Float32Array(an.fftSize); scratch.set(an, b); }
  an.getFloatTimeDomainData(b);
  let s = 0;
  for (let i = 0; i < b.length; i += 2) s += b[i] * b[i];
  const db = 20 * Math.log10(Math.sqrt(s / (b.length / 2)) + 1e-6);
  return Math.min(1, Math.max(0, (db + 48) / 48));
}
