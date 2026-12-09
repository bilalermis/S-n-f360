import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {viteSingleFile} from 'vite-plugin-singlefile';

/**
 * Production Single-File HTML & GitHub Pages (/docs) Build Configuration.
 * Produces a clean, production-minified, self-contained `docs/index.html`
 * with all JS, CSS, and local fonts inlined + `.nojekyll` and Turkish PDF fonts.
 */
export default defineConfig({
  base: './',
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  plugins: [
    react(),
    tailwindcss(),
    viteSingleFile(),
    {
      name: 'prepare-github-docs-output',
      apply: 'build',
      closeBundle(error?: Error) {
        if (error) return;
        const docsDir = path.resolve(import.meta.dirname, 'docs');
        if (fs.existsSync(docsDir)) {
          fs.writeFileSync(path.join(docsDir, '.nojekyll'), '');
        }
      },
    },
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  build: {
    outDir: 'docs',
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    minify: 'esbuild',
  },
});
