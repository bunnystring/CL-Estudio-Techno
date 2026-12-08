# Estudio Techno

Estudio para producir techno desde el navegador o como app de escritorio, sin depender de muestras: caja de ritmos sintetizada, bajo acid tipo 303, sinte polifónico, 8 patrones, arreglo por compases, mezclador con efectos, exportación a WAV, grabación en vivo y un deck DJ opcional para mezclar una pista MP3 sincronizada.

## Cómo ejecutarlo

Requisitos: Node 20 o superior y Rust estable con el objetivo `wasm32-unknown-unknown`.

```bash
rustup target add wasm32-unknown-unknown
npm install
npm run dev          # compila el DSP de Rust y abre http://localhost:5173
```

App de escritorio (Tauri 2). En Linux hacen falta `libwebkit2gtk-4.1-dev`, `librsvg2-dev` y `libappindicator3-dev`; en Windows y macOS no hace falta nada extra.

```bash
npm run tauri dev     # ventana de escritorio con recarga en caliente
npm run tauri build   # instalador para el sistema actual
```

## Pruebas

```bash
npm test             # 26 pruebas de TypeScript (Vitest)
npm run test:dsp     # 5 pruebas del DSP en Rust
npm run typecheck    # TypeScript estricto
npm run build        # compilación completa
```

## Arquitectura

```
dsp/                 Rust → WebAssembly: voz acid 303 (oscilador polyBLEP, filtro de escalera, slide)
public/worklets/     AudioWorklet que ejecuta el DSP de Rust con precisión de muestra
src/core/            Dominio puro, sin audio ni interfaz: modelo, secuenciador, comandos, generadores
src/audio/           Motor Web Audio: instrumentos, efectos, mezclador, transporte, render offline
src/export/          Codificadores (WAV, WAV en zip) y guardado de archivos
src/deck/            Deck DJ y detección de tempo
src/ui/              Vistas, perillas y la aplicación
src-tauri/           Envoltorio de escritorio
tests/               Pruebas unitarias
```

El flujo es de una sola dirección: la interfaz ejecuta **comandos** sobre el `Store`. El `Store` avisa a sus suscriptores. El `AudioService` aplica los cambios al motor, y el `Transport` lee el proyecto y le pide al `Engine` que toque cada paso. Lo que se exporta pasa por el mismo `Engine` sobre un `OfflineAudioContext`, así que suena igual que en vivo.

### Patrones de diseño

| Patrón | Dónde | Para qué |
|---|---|---|
| Command | `core/store.ts` (`SetCommand`) | Deshacer y rehacer cualquier edición |
| Composite | `BatchCommand` | Varias ediciones se deshacen como una (pegar, aleatorio, pintar canción) |
| Observer | `Store.subscribe`, `Transport.onStep`, `DrumMachine.onKick` | La interfaz y el sidechain reaccionan sin acoplarse |
| Strategy | `AcidVoice` (`WasmAcid` / `NodeAcid`), `AudioEncoder` | Cambiar el DSP o el formato de exportación sin tocar a quien los usa |
| Factory | `audio/factory.ts` (`createEngine`) | Elige la voz acid (WASM si se puede) y arma el motor |
| Mediator | `audio/transport.ts` | Coordina el reloj, el motor, el cambio de patrón en cola y el deck |
| Adapter | `export/saver.ts` (`FileSaver`) | Una sola forma de guardar archivos en navegador, Claude o Tauri |

### SOLID

- **S, responsabilidad única.** El secuenciador decide qué suena y cuándo (`core/sequencer.ts`, puro). Los instrumentos deciden cómo suena, el mezclador las rutas y niveles, y `export/` los formatos.
- **O, abierto/cerrado.** Un instrumento o efecto nuevo es una clase que implementa `Instrument` o `Effect`. Un formato nuevo es un `AudioEncoder`. No se toca el motor.
- **L, sustitución de Liskov.** `WasmAcid` y `NodeAcid` se usan igual. El motor no sabe cuál tiene.
- **I, segregación de interfaces.** `Triggerable`, `Configurable`, `Instrument` y `Effect` son interfaces pequeñas.
- **D, inversión de dependencias.** `Engine` depende de `BaseAudioContext`, así que toca en vivo, exporta offline y se puede probar con un contexto simulado. La voz acid se inyecta.

## Flujo de trabajo del repositorio

Se siguen los instructivos I-DT-04 (manejo de repositorios), I-DT-05 (revisión de PR) e I-DT-01 (desarrollo seguro) del Grupo ASD:

- Ramas: `main` (producción), `develop` (integración) y feature `<JIRA>_<usuario>_<requerimiento>`, que se integran a `develop` por PR.
- Commits: `<tipo>: <descripción> <JIRA> [#time <tiempo>]`, con tipos `feat`, `fix`, `improvement`, `refactor`, `test`, `docs`, `styles` y `chore`.
- No se versionan binarios generados (`dist`, `target`, `.wasm`), dependencias ni secretos.
- Cada PR usa la plantilla de `.github/pull_request_template.md` y necesita al menos una aprobación.

## Próximos pasos

- Guardado nativo de proyectos y audio de baja latencia (cpal) en Tauri.
- Más voces en Rust: bombo, sinte y efectos, y un plugin VST3/CLAP con nih-plug.
- MIDI (Web MIDI) para controladores.
- Exportación por pistas separadas (stems) y MP3.
