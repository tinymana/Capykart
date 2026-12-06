import { defineConfig } from 'vite';

// Relative base so the build works on GitHub Pages (any repo name) and as a static artifact.
export default defineConfig({
  base: './',
  // The game builds into dist/play/; scripts/assembleSite.mjs puts the website (site/) at dist/.
  build: { target: 'es2022', chunkSizeWarningLimit: 900, outDir: 'dist/play', emptyOutDir: true },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
} as never);
