import { describe, expect, it, vi } from 'vitest';
import { BatchCommand, SetCommand, Store } from '../src/core/store';
import { demoProject, mergeProject } from '../src/core/project';

describe('store con comandos', () => {
  it('deshace y rehace una edición', () => {
    const s = new Store(demoProject());
    const before = s.state.patterns[0].drums.kick[1];
    s.exec(new SetCommand('patterns.0.drums.kick.1', 2));
    expect(s.state.patterns[0].drums.kick[1]).toBe(2);
    s.undo();
    expect(s.state.patterns[0].drums.kick[1]).toBe(before);
    s.redo();
    expect(s.state.patterns[0].drums.kick[1]).toBe(2);
  });

  it('un lote se deshace de una sola vez', () => {
    const s = new Store(demoProject());
    s.exec(new BatchCommand('dos', [new SetCommand('bpm', 140), new SetCommand('swing', 0.3)]));
    s.undo();
    expect(s.state.bpm).toBe(132);
    expect(s.state.swing).toBe(0.06);
  });

  it('una edición nueva borra lo que se podía rehacer', () => {
    const s = new Store(demoProject());
    s.exec(new SetCommand('bpm', 140));
    s.undo();
    s.exec(new SetCommand('bpm', 125));
    expect(s.canRedo).toBe(false);
  });

  it('avisa a los suscriptores con el tema del cambio', () => {
    const s = new Store(demoProject());
    const fn = vi.fn();
    s.subscribe(fn);
    s.set('mix.acid.vol', 0.5);
    expect(fn).toHaveBeenCalledWith('params');
  });

  it('el comando guarda una copia, no una referencia', () => {
    const s = new Store(demoProject());
    const arr = [1, 2];
    s.exec(new SetCommand('patterns.0.synth.0', arr));
    arr.push(3);
    expect(s.state.patterns[0].synth[0]).toEqual([1, 2]);
  });
});

describe('proyecto', () => {
  it('abre proyectos viejos completando lo que falta', () => {
    const p = mergeProject({ bpm: 128, fx: { dFb: 0.2 } });
    expect(p.bpm).toBe(128);
    expect(p.fx.dFb).toBe(0.2);
    expect(p.fx.rSize).toBe(2.8);
    expect(p.patterns).toHaveLength(8);
  });
});
