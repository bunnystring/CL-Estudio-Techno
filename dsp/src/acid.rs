//! Voz monofónica estilo 303: oscilador con polyBLEP, filtro de escalera de
//! 4 polos (TPT, con saturación), envolvente de filtro, acento, slide y
//! distorsión. Todo en `f32` y sin reservas de memoria en `process`.

use core::f32::consts::PI;

/// Parámetros que se pueden cambiar desde fuera. El número es el id de la API C.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Param {
    /// 0 = sierra, 1 = cuadrada
    Wave = 0,
    /// Frecuencia de corte en Hz
    Cutoff = 1,
    /// Resonancia 0..1
    Resonance = 2,
    /// Cantidad de envolvente 0..1
    EnvMod = 3,
    /// Caída de la envolvente en segundos
    Decay = 4,
    /// Intensidad del acento 0..1
    Accent = 5,
    /// Distorsión 0..1
    Drive = 6,
    /// Tiempo de slide en segundos
    SlideTime = 7,
}

impl Param {
    pub fn from_id(id: u32) -> Option<Param> {
        Some(match id {
            0 => Param::Wave,
            1 => Param::Cutoff,
            2 => Param::Resonance,
            3 => Param::EnvMod,
            4 => Param::Decay,
            5 => Param::Accent,
            6 => Param::Drive,
            7 => Param::SlideTime,
            _ => return None,
        })
    }
}

#[inline]
fn tanh(x: f32) -> f32 {
    // Aproximación racional, suficiente para saturación de audio.
    let x = x.clamp(-3.0, 3.0);
    let x2 = x * x;
    x * (27.0 + x2) / (27.0 + 9.0 * x2)
}

#[inline]
fn poly_blep(t: f32, dt: f32) -> f32 {
    if t < dt {
        let t = t / dt;
        t + t - t * t - 1.0
    } else if t > 1.0 - dt {
        let t = (t - 1.0) / dt;
        t * t + t + t + 1.0
    } else {
        0.0
    }
}

#[inline]
fn expf(x: f32) -> f32 {
    // exp(x) = 2^(x*log2 e); suficiente precisión para envolventes.
    let y = x * core::f32::consts::LOG2_E;
    let i = libm::floorf(y);
    let f = y - i;
    let p = 1.0 + f * (core::f32::consts::LN_2 + f * (0.240_227 + f * (0.055_504 + f * 0.009_618)));
    if i < -126.0 {
        return 0.0;
    }
    f32::from_bits((((i as i32) + 127) as u32) << 23) * p
}

#[inline]
fn tanf_approx(x: f32) -> f32 {
    // tan para el prewarp del filtro, x en [0, ~1.5)
    let x2 = x * x;
    x * (1.0 + x2 * (1.0 / 3.0 + x2 * (2.0 / 15.0 + x2 * 17.0 / 315.0)))
}

pub struct Acid {
    sr: f32,
    // parámetros
    square: bool,
    cutoff: f32,
    resonance: f32,
    env_mod: f32,
    decay: f32,
    accent_amt: f32,
    drive: f32,
    slide_time: f32,
    // estado
    phase: f32,
    freq: f32,
    target_freq: f32,
    slide_coef: f32,
    gate: bool,
    accent: bool,
    amp: f32,
    fenv: f32,
    s: [f32; 4],
}

impl Acid {
    pub fn new(sample_rate: f32) -> Acid {
        Acid {
            sr: sample_rate,
            square: false,
            cutoff: 300.0,
            resonance: 0.7,
            env_mod: 0.6,
            decay: 0.3,
            accent_amt: 0.6,
            drive: 0.35,
            slide_time: 0.06,
            phase: 0.0,
            freq: 110.0,
            target_freq: 110.0,
            slide_coef: 0.0,
            gate: false,
            accent: false,
            amp: 0.0,
            fenv: 0.0,
            s: [0.0; 4],
        }
    }

    pub fn set(&mut self, p: Param, v: f32) {
        match p {
            Param::Wave => self.square = v >= 0.5,
            Param::Cutoff => self.cutoff = v.clamp(30.0, 12_000.0),
            Param::Resonance => self.resonance = v.clamp(0.0, 1.0),
            Param::EnvMod => self.env_mod = v.clamp(0.0, 1.0),
            Param::Decay => self.decay = v.clamp(0.02, 3.0),
            Param::Accent => self.accent_amt = v.clamp(0.0, 1.0),
            Param::Drive => self.drive = v.clamp(0.0, 1.0),
            Param::SlideTime => self.slide_time = v.clamp(0.005, 1.0),
        }
    }

    /// Nueva nota. Con `slide` (y una nota sonando) se liga sin redisparar
    /// envolventes, como en la 303.
    pub fn note_on(&mut self, freq: f32, accent: bool, slide: bool) {
        self.target_freq = freq.max(1.0);
        if slide && self.gate {
            self.slide_coef = 1.0 - expf(-1.0 / (self.slide_time * self.sr));
        } else {
            self.freq = self.target_freq;
            self.slide_coef = 0.0;
            self.fenv = 1.0;
            self.accent = accent;
        }
        self.gate = true;
    }

    pub fn gate_off(&mut self) {
        self.gate = false;
    }

    pub fn is_silent(&self) -> bool {
        !self.gate && self.amp < 1e-4
    }

    pub fn process(&mut self, out: &mut [f32]) {
        let sr = self.sr;
        let acc = if self.accent { self.accent_amt } else { 0.0 };
        let decay = self.decay * if self.accent { 0.55 } else { 1.0 };
        let fenv_coef = expf(-1.0 / (decay * sr));
        let amp_att = 1.0 - expf(-1.0 / (0.003 * sr));
        let amp_rel = 1.0 - expf(-1.0 / (0.008 * sr));
        let amp_target_on = 0.42 * (1.0 + acc * 0.8);
        let k = self.resonance * 3.9;
        let drive = 1.0 + self.drive * 12.0;
        let makeup = 1.0 / (1.0 + self.drive * 3.0);

        for o in out.iter_mut() {
            // slide (glide exponencial hacia la frecuencia objetivo)
            if self.slide_coef > 0.0 {
                self.freq += (self.target_freq - self.freq) * self.slide_coef;
            }
            // oscilador
            let dt = (self.freq / sr).min(0.45);
            self.phase += dt;
            if self.phase >= 1.0 {
                self.phase -= 1.0;
            }
            let mut x = 2.0 * self.phase - 1.0 - poly_blep(self.phase, dt);
            if self.square {
                let mut p2 = self.phase + 0.5;
                if p2 >= 1.0 {
                    p2 -= 1.0;
                }
                let saw2 = 2.0 * p2 - 1.0 - poly_blep(p2, dt);
                x = (x - saw2) * 0.5;
            }
            // envolventes
            self.fenv *= fenv_coef;
            let target = if self.gate { amp_target_on } else { 0.0 };
            let c = if self.gate { amp_att } else { amp_rel };
            self.amp += (target - self.amp) * c;

            // filtro de escalera TPT de 4 polos con realimentación saturada
            let fc = (self.cutoff * (1.0 + self.env_mod * 9.0 * (1.0 + acc * 1.5) * self.fenv))
                .min(sr * 0.45)
                .min(15_000.0);
            let g = tanf_approx(PI * fc / sr);
            let gg = g / (1.0 + g);
            let fb = tanh(k * self.s[3]);
            let mut u = x - fb;
            for s in self.s.iter_mut() {
                let v = (u - *s) * gg;
                let y = v + *s;
                *s = y + v;
                u = y;
            }
            let y = u * (1.0 + k * 0.5); // compensa la pérdida de graves con resonancia
            *o = tanh(y * drive) * makeup * self.amp;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rms(b: &[f32]) -> f32 {
        (b.iter().map(|x| x * x).sum::<f32>() / b.len() as f32).sqrt()
    }

    #[test]
    fn silencio_sin_nota() {
        let mut a = Acid::new(48_000.0);
        let mut b = [0.0f32; 512];
        a.process(&mut b);
        assert!(rms(&b) < 1e-6);
        assert!(a.is_silent());
    }

    #[test]
    fn suena_con_nota_y_se_apaga() {
        let mut a = Acid::new(48_000.0);
        a.note_on(110.0, false, false);
        let mut b = [0.0f32; 4800];
        a.process(&mut b);
        assert!(rms(&b) > 0.01, "rms {}", rms(&b));
        assert!(b.iter().all(|x| x.is_finite() && x.abs() <= 1.0));
        a.gate_off();
        let mut c = [0.0f32; 9600];
        a.process(&mut c);
        assert!(a.is_silent());
    }

    #[test]
    fn el_acento_suena_mas_fuerte() {
        let mut a = Acid::new(48_000.0);
        let mut b = Acid::new(48_000.0);
        a.note_on(110.0, false, false);
        b.note_on(110.0, true, false);
        let mut x = [0.0f32; 4800];
        let mut y = [0.0f32; 4800];
        a.process(&mut x);
        b.process(&mut y);
        assert!(rms(&y) > rms(&x));
    }

    #[test]
    fn slide_no_redispara_la_envolvente() {
        let mut a = Acid::new(48_000.0);
        a.note_on(110.0, false, false);
        let mut b = [0.0f32; 4800];
        a.process(&mut b);
        let env_antes = a.fenv;
        a.note_on(220.0, false, true);
        assert_eq!(a.fenv, env_antes);
        a.process(&mut b);
        assert!(a.freq > 150.0);
    }

    #[test]
    fn expf_aproxima() {
        for x in [-5.0f32, -1.0, -0.1, 0.0, 0.5] {
            let e = expf(x);
            let r = (x as f64).exp() as f32;
            assert!((e - r).abs() / r < 1e-3, "{x}: {e} vs {r}");
        }
    }
}
