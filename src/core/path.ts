/** Lectura y escritura por ruta ("mix.acid.vol", "patterns.3.drums.kick.5"). */

export function getPath(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((a, k) => (a == null ? undefined : (a as Record<string, unknown>)[k]), obj);
}

export function setPath(obj: unknown, path: string, value: unknown): void {
  const keys = path.split('.');
  const last = keys.pop()!;
  const parent = keys.reduce<unknown>((a, k) => (a as Record<string, unknown>)[k], obj) as Record<string, unknown>;
  if (parent == null) throw new Error(`Ruta inválida: ${path}`);
  parent[last] = value;
}

export const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
