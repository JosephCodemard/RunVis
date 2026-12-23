import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Relative paths so the build works under any GitHub Pages sub-folder.
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
  // MapLibre is one large dependency; splitting it would not make first load any smaller.
  build: { chunkSizeWarningLimit: 1700 },
});
