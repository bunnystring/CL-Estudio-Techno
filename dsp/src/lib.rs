//! Núcleo DSP del Estudio Techno.
//!
//! Se compila a WebAssembly (`wasm32-unknown-unknown`) y lo usa el
//! AudioWorklet `acid-processor`. El mismo código sirve para pruebas nativas
//! y, más adelante, para un plugin VST/CLAP con nih-plug.
//!
//! La API exportada es C pura (sin wasm-bindgen) para que el AudioWorklet
//! pueda instanciar el módulo de forma síncrona y sin pegamento JS.

#![cfg_attr(target_arch = "wasm32", no_std)]

mod acid;
pub use acid::{Acid, Param};

#[cfg(target_arch = "wasm32")]
mod ffi {
    extern crate alloc;
    use super::{Acid, Param};
    use alloc::boxed::Box;
    use alloc::vec::Vec;

    #[global_allocator]
    static ALLOC: dlmalloc::GlobalDlmalloc = dlmalloc::GlobalDlmalloc;

    #[panic_handler]
    fn panic(_: &core::panic::PanicInfo) -> ! {
        core::arch::wasm32::unreachable()
    }

    /// Reserva `n` floats y devuelve el puntero (memoria de salida del worklet).
    #[no_mangle]
    pub extern "C" fn alloc_f32(n: usize) -> *mut f32 {
        let mut v: Vec<f32> = Vec::with_capacity(n);
        v.resize(n, 0.0);
        let p = v.as_mut_ptr();
        core::mem::forget(v);
        p
    }

    #[no_mangle]
    pub extern "C" fn acid_new(sample_rate: f32) -> *mut Acid {
        Box::into_raw(Box::new(Acid::new(sample_rate)))
    }

    /// # Safety
    /// `a` debe venir de `acid_new`.
    #[no_mangle]
    pub unsafe extern "C" fn acid_set(a: *mut Acid, id: u32, value: f32) {
        if let Some(p) = Param::from_id(id) {
            (*a).set(p, value);
        }
    }

    /// # Safety
    /// `a` debe venir de `acid_new`.
    #[no_mangle]
    pub unsafe extern "C" fn acid_note_on(a: *mut Acid, freq: f32, accent: u32, slide: u32) {
        (*a).note_on(freq, accent != 0, slide != 0);
    }

    /// # Safety
    /// `a` debe venir de `acid_new`.
    #[no_mangle]
    pub unsafe extern "C" fn acid_gate_off(a: *mut Acid) {
        (*a).gate_off();
    }

    /// # Safety
    /// `a` debe venir de `acid_new` y `out` apuntar a `n` floats válidos.
    #[no_mangle]
    pub unsafe extern "C" fn acid_process(a: *mut Acid, out: *mut f32, n: usize) {
        let buf = core::slice::from_raw_parts_mut(out, n);
        (*a).process(buf);
    }
}
