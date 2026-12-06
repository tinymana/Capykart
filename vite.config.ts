import { defineConfig } from 'vite';

// Relative base so the build works on GitHub Pages (any repo name) and as a static artifact.
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
} as never);
