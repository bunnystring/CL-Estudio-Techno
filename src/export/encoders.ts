/**
 * Patrón Strategy: formatos de exportación intercambiables.
 * Agregar MP3 o stems es crear otro `AudioEncoder`, sin tocar la exportación.
 */
export interface AudioEncoder {
  readonly id: string;
  readonly label: string;
  readonly extension: string;
  encode(buffer: AudioBuffer, baseName: string): Blob;
}

export function encodeWav16(buf: AudioBuffer): Uint8Array<ArrayBuffer> {
  const ch = Math.min(2, buf.numberOfChannels);
  const n = buf.length, sr = buf.sampleRate, bpf = ch * 2;
  const ab = new ArrayBuffer(44 + n * bpf);
  const v = new DataView(ab);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * bpf, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * bpf, true); v.setUint16(32, bpf, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, n * bpf, true);
  const data = Array.from({ length: ch }, (_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, data[c][i]));
      v.setInt16(o, Math.round(s * 32767), true);
      o += 2;
    }
  }
  return new Uint8Array(ab);
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(d: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = CRC_TABLE[(c ^ d[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Zip sin compresión de un solo archivo. */
export function zipSingle(name: string, data: Uint8Array<ArrayBuffer>): Blob {
  const nm = new TextEncoder().encode(name), crc = crc32(data), sz = data.length;
  const lh = new DataView(new ArrayBuffer(30));
  lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(12, 0x21, true);
  lh.setUint32(14, crc, true); lh.setUint32(18, sz, true); lh.setUint32(22, sz, true); lh.setUint16(26, nm.length, true);
  const cd = new DataView(new ArrayBuffer(46));
  cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(14, 0x21, true);
  cd.setUint32(16, crc, true); cd.setUint32(20, sz, true); cd.setUint32(24, sz, true); cd.setUint16(28, nm.length, true);
  const ed = new DataView(new ArrayBuffer(22));
  ed.setUint32(0, 0x06054b50, true); ed.setUint16(8, 1, true); ed.setUint16(10, 1, true);
  ed.setUint32(12, 46 + nm.length, true); ed.setUint32(16, 30 + nm.length + sz, true);
  return new Blob([lh, nm, data, cd, nm, ed]);
}

export const wavEncoder: AudioEncoder = {
  id: 'wav', label: 'WAV 16 bits', extension: 'wav',
  encode: (b) => new Blob([encodeWav16(b)], { type: 'audio/wav' }),
};

/** WAV dentro de un .zip, para entornos que no permiten bajar .wav directo. */
export const wavZipEncoder: AudioEncoder = {
  id: 'wav-zip', label: 'WAV en .zip', extension: 'zip',
  encode: (b, name) => zipSingle(`${name}.wav`, encodeWav16(b)),
};
