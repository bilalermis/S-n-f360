import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {viteSingleFile} from 'vite-plugin-singlefile';

/**
 * GitHub Pages & Single-File HTML Build Configuration.
 * Bundles all React code, Tailwind CSS, icons, and bundled fonts into a single
 * self-contained `docs/index.html` that works cleanly on:
 *   1. GitHub Pages (/docs folder, project subpaths like https://user.github.io/sinif360/)
 *   2. Direct local HTML file opening in Chromium/Edge/Firefox
 */
export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    viteSingleFile({
      removeViteModuleLoader: true,
    }),
    {
      name: 'write-github-pages-nojekyll',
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
  },
});
