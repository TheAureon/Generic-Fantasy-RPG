import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `vite build --mode single` produces one self-contained dist-single/index.html
// with all code and models inlined, playable by opening the file directly.
export default defineConfig(({ mode }) => mode === 'single'
  ? {
      base: './',
      plugins: [viteSingleFile()],
      build: { target: 'es2022', outDir: 'dist-single', assetsInlineLimit: () => true, chunkSizeWarningLimit: 100000 },
    }
  : {
      base: './',
      build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
      server: { host: true },
    });
