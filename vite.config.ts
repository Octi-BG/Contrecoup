import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  // Version hébergée : chemins relatifs, dossier à part.
  base: mode === 'online' || mode === 'web' ? './' : '/',
  define: { __VERSION__: JSON.stringify(process.env.SITE_VERSION ?? '') },
  plugins: [react()],
  build: { outDir: mode === 'online' ? 'online' : mode === 'web' ? 'site' : 'dist', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'] },
}));
