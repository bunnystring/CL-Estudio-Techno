// Copia el DSP compilado a public/ para que Vite lo sirva.
import { copyFileSync, mkdirSync } from 'node:fs';
mkdirSync('public/dsp', { recursive: true });
copyFileSync('dsp/target/wasm32-unknown-unknown/release/estudio_dsp.wasm', 'public/dsp/estudio_dsp.wasm');
console.log('DSP copiado a public/dsp/estudio_dsp.wasm');
