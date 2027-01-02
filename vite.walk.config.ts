// Builds only the お花見さんぽ trial page, apart from the public game: npx vite build -c vite.walk.config.ts
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: false,
  build: { outDir: 'build/walk', emptyOutDir: true, rollupOptions: { input: 'walk.html' } },
});
