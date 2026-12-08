/**
 * Patrón Adapter: una sola forma de "guardar archivo" para la app,
 * sea en el navegador, dentro de Claude o (más adelante) en Tauri.
 */
export interface FileSaver {
  save(filename: string, data: Blob | string): Promise<boolean>;
}

export class BrowserSaver implements FileSaver {
  async save(filename: string, data: Blob | string) {
    const blob = typeof data === 'string' ? new Blob([data], { type: 'application/json' }) : data;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return true;
  }
}
