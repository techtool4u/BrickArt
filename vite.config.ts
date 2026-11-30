import { defineConfig } from 'vite';

export default defineConfig({
  // relative paths so the build works on GitHub Pages sub-paths and inside Capacitor
  base: './',
  build: { outDir: 'dist', target: 'es2020' },
  server: { host: true },
});
