import { defineConfig } from 'vitest/config';

export default defineConfig({
  // rutas relativas: sirve igual en un servidor, en GitHub Pages o dentro de Tauri
  base: './',
  server: { port: 5173, strictPort: true },
  build: { target: 'es2022' },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
