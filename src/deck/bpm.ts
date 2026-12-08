/**
 * Detección de tempo: envolvente de graves → onsets → autocorrelación
 * en múltiplos de tiempo (1, 2, 4 y 8) entre 105 y 165 BPM, y luego la fase.
 * Es pura: recibe muestras, así se prueba con señales sintéticas.
 */
export function detectBpm(samples: Float32Array, sampleRate: number): { bpm: number; first: number } {
  const H = 200, hop = sampleRate / H, dur = samples.length / sampleRate;
  if (dur < 6) return { bpm: 128, first: 0 };
  const w0 = Math.max(0, dur / 2 - 30), w1 = Math.min(dur, w0 + 60);
  const n = Math.floor((w1 - w0) * H);
  const env = new Float32Array(n);
  const k = (2 * Math.PI * 150) / sampleRate;
  let lp = 0, si = Math.floor(w0 * sampleRate);
  for (let i = 0; i < n; i++) {
    let e = 0;
    const end = Math.floor(w0 * sampleRate + (i + 1) * hop);
    for (; si < end; si++) { lp += k * (samples[si] - lp); e += lp * lp; }
    env[i] = Math.sqrt(e / hop);
  }
  const on = new Float32Array(n);
  for (let i = 1; i < n; i++) on[i] = Math.max(0, env[i] - env[i - 1]);
  const at = (x: number) => { const i = x | 0, f = x - i; return i + 1 < n ? on[i] * (1 - f) + on[i + 1] * f : 0; };
  const ac = (lag: number) => {
    let s = 0;
    const m = n - Math.ceil(lag) - 1;
    for (let i = 0; i < m; i += 2) s += on[i] * at(i + lag);
    return s / Math.max(1, m);
  };
  const score = (b: number) => { const p = (60 * H) / b; return ac(p) + ac(2 * p) + ac(4 * p) + ac(8 * p); };
  let best = 128, bs = -1;
  for (let b = 105; b <= 165; b += 0.5) { const s = score(b); if (s > bs) { bs = s; best = b; } }
  const c0 = best;
  for (let b = c0 - 0.6; b <= c0 + 0.6; b += 0.02) { const s = score(b); if (s > bs) { bs = s; best = b; } }
  if (Math.abs(best - Math.round(best)) < 0.12) best = Math.round(best);
  const p = (60 * H) / best;
  let bp = 0, bv = -1;
  for (let ph = 0; ph < p; ph += 0.5) {
    let s = 0;
    for (let x = ph; x < n; x += p) s += at(x);
    if (s > bv) { bv = s; bp = ph; }
  }
  const tb = 60 / best;
  let first = (w0 + bp / H - 0.01) % tb;
  if (first < 0) first += tb;
  return { bpm: Math.round(best * 100) / 100, first };
}

/** Picos para dibujar la forma de onda. */
export function overviewPeaks(d: Float32Array, width = 1600): Float32Array {
  const step = Math.ceil(d.length / width), pk = new Float32Array(width);
  let mx = 0;
  for (let i = 0; i < width; i++) {
    let m = 0;
    for (let j = i * step, e = Math.min(d.length, j + step); j < e; j += 4) { const a = Math.abs(d[j]); if (a > m) m = a; }
    pk[i] = m;
    if (m > mx) mx = m;
  }
  for (let i = 0; i < width; i++) pk[i] /= mx || 1;
  return pk;
}
