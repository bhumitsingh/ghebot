import { defineConfig, externalizeDepsPlugin } from 'electron-vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// Absolute output paths: relative ones resolve against each environment's root, not the project.
const out = (name: string) => path.resolve('out', name);

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      outDir: out('main'),
      rollupOptions: { input: { index: 'src/main/index.ts', 'exec-worker': 'src/main/exec-worker.ts' } },
    },
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: { outDir: out('preload'), rollupOptions: { input: { index: 'src/preload/index.ts' } } },
  },
  renderer: {
    root: 'src/renderer',
    plugins: [react()],
    build: { outDir: out('renderer'), emptyOutDir: true, rollupOptions: { input: path.resolve('src/renderer/index.html') } },
  },
});
