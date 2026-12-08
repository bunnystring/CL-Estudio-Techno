// AudioWorklet que ejecuta la voz acid escrita en Rust (dsp/src/acid.rs).
// Recibe los bytes del .wasm en processorOptions y lo instancia de forma síncrona.
// Los eventos llevan tiempo absoluto del contexto y se aplican con precisión de muestra.

class AcidProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const { wasm, events = [], params = {} } = options.processorOptions;
    const instance = new WebAssembly.Instance(new WebAssembly.Module(wasm), {});
    this.x = instance.exports;
    this.voice = this.x.acid_new(sampleRate);
    this.ptr = this.x.alloc_f32(128);
    this.queue = events.slice().sort((a, b) => a.t - b.t);
    this.setParams(params);
    this.port.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'ev') this.insert(m.ev);
      else if (m.type === 'params') this.setParams(m.params);
      else if (m.type === 'clear') { this.queue = []; this.x.acid_gate_off(this.voice); }
    };
  }

  setParams(params) {
    for (const id in params) this.x.acid_set(this.voice, +id, params[id]);
  }

  insert(ev) {
    const q = this.queue;
    let i = q.length;
    while (i > 0 && q[i - 1].t > ev.t) i--;
    q.splice(i, 0, ev);
  }

  apply(ev) {
    if (ev.type === 'on') this.x.acid_note_on(this.voice, ev.f, ev.a, ev.s);
    else this.x.acid_gate_off(this.voice);
  }

  process(_inputs, outputs) {
    const out = outputs[0][0];
    const n = out.length;
    const t0 = currentTime;
    let i = 0;
    while (i < n) {
      let end = n;
      const ev = this.queue[0];
      if (ev) {
        const at = Math.floor((ev.t - t0) * sampleRate);
        if (at <= i) { this.apply(this.queue.shift()); continue; }
        if (at < n) end = at;
      }
      this.x.acid_process(this.voice, this.ptr, end - i);
      out.set(new Float32Array(this.x.memory.buffer, this.ptr, end - i), i);
      i = end;
    }
    return true;
  }
}

registerProcessor('acid-processor', AcidProcessor);
