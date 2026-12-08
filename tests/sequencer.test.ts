import { describe, expect, it } from 'vitest';
import { demoProject } from '../src/core/project';
import { eventsAt, exportBars, lanesAt, stepDuration, acidFreq } from '../src/core/sequencer';

describe('secuenciador', () => {
  it('calcula la duración de un paso (semicorchea)', () => {
    expect(stepDuration(120)).toBeCloseTo(0.125);
  });

  it('en modo patrón todas las pistas tocan el patrón seleccionado', () => {
    const p = demoProject();
    p.cur = 2;
    expect(lanesAt(p, 37, 'pat')).toMatchObject({ dr: 2, ac: 2, sy: 2, bar: 2 });
  });

  it('en modo canción cada pista sigue su arreglo y la canción da la vuelta', () => {
    const p = demoProject();
    expect(lanesAt(p, 8 * 16, 'song')).toMatchObject({ bar: 8, dr: 1, ac: 2 });
    expect(lanesAt(p, 32 * 16, 'song').bar).toBe(0);
  });

  it('el bombo del demo cae en los cuatro tiempos con acento en el 1', () => {
    const p = demoProject();
    const kicks = Array.from({ length: 16 }, (_, s) => eventsAt(p, s, 0, 'pat').drums.find((d) => d.k === 'kick')?.vel ?? 0);
    expect(kicks).toEqual([2, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0]);
  });

  it('el swing solo atrasa los pasos impares', () => {
    const p = demoProject();
    p.swing = 0.5;
    const sd = stepDuration(p.bpm);
    expect(eventsAt(p, 0, 1, 'pat').time).toBe(1);
    expect(eventsAt(p, 1, 1, 'pat').time).toBeCloseTo(1 + sd * 0.5);
  });

  it('un compás vacío en la canción no dispara nada', () => {
    const p = demoProject();
    p.song.lanes.dr[0] = -1; p.song.lanes.ac[0] = -1; p.song.lanes.sy[0] = -1;
    const ev = eventsAt(p, 0, 0, 'song');
    expect(ev.drums).toEqual([]);
    expect(ev.acid).toBeNull();
    expect(ev.synth).toBeNull();
  });

  it('exporta la canción completa o 4 compases del patrón', () => {
    const p = demoProject();
    expect(exportBars(p)).toBe(4);
    p.mode = 'song';
    expect(exportBars(p)).toBe(32);
  });

  it('A2 del acid suena a 110 Hz', () => {
    expect(acidFreq({ n: 9, o: 0, a: 0, s: 0 }, 0)).toBeCloseTo(110, 0);
  });
});
