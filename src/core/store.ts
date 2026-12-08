import { clone, getPath, setPath } from './path';

/**
 * Patrón Command: cada edición sabe hacerse y deshacerse.
 * Así deshacer/rehacer no depende de copias completas del proyecto.
 */
export interface Command<T> {
  readonly label: string;
  execute(state: T): void;
  undo(state: T): void;
}

/** Cambia un valor por ruta y recuerda el anterior. */
export class SetCommand<T> implements Command<T> {
  private prev: unknown;
  constructor(readonly path: string, private readonly value: unknown, readonly label = 'Editar') {}
  execute(s: T) { this.prev = clone(getPath(s, this.path)); setPath(s, this.path, clone(this.value)); }
  undo(s: T) { setPath(s, this.path, clone(this.prev)); }
}

/** Patrón Composite: varios comandos que se deshacen como uno solo. */
export class BatchCommand<T> implements Command<T> {
  constructor(readonly label: string, private readonly cmds: Command<T>[]) {}
  execute(s: T) { for (const c of this.cmds) c.execute(s); }
  undo(s: T) { for (const c of [...this.cmds].reverse()) c.undo(s); }
}

export type Topic = 'pattern' | 'song' | 'params' | 'selection' | 'transport' | 'all';
type Listener = (topic: Topic) => void;

/**
 * Estado único de la aplicación con suscriptores (patrón Observer)
 * e historial de comandos para deshacer y rehacer.
 */
export class Store<T> {
  private listeners = new Set<Listener>();
  private undoStack: Command<T>[] = [];
  private redoStack: Command<T>[] = [];

  constructor(public state: T, private readonly limit = 200) {}

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(topic: Topic): void {
    for (const fn of this.listeners) fn(topic);
  }

  /** Edición con historial. */
  exec(cmd: Command<T>, topic: Topic = 'pattern'): void {
    cmd.execute(this.state);
    this.undoStack.push(cmd);
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
    this.emit(topic);
  }

  /** Cambio continuo (perillas, faders) sin historial. */
  set(path: string, value: unknown, topic: Topic = 'params'): void {
    setPath(this.state, path, value);
    this.emit(topic);
  }

  get<V = unknown>(path: string): V {
    return getPath(this.state, path) as V;
  }

  undo(): Command<T> | undefined {
    const c = this.undoStack.pop();
    if (c) { c.undo(this.state); this.redoStack.push(c); this.emit('all'); }
    return c;
  }

  redo(): Command<T> | undefined {
    const c = this.redoStack.pop();
    if (c) { c.execute(this.state); this.undoStack.push(c); this.emit('all'); }
    return c;
  }

  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }

  /** Reemplaza todo el estado (abrir proyecto, demo) y limpia el historial. */
  replace(state: T): void {
    this.state = state;
    this.undoStack = [];
    this.redoStack = [];
    this.emit('all');
  }
}
