//! Envoltorio de escritorio. La app es la misma de la web (carpeta `dist`);
//! aquí irán, más adelante, los comandos nativos: guardar en disco,
//! audio de baja latencia (cpal) y MIDI.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("no se pudo iniciar Estudio Techno");
}
