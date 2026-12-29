import { copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vitest/config';

/**
 * GitHub Pages answers a path it has no file for with 404.html. As a copy of the page, it lets
 * the app's router show links such as /finance-tracker/transactions when opened directly.
 */
function pageForEveryPath(): Plugin {
  let outDir = '';
  return {
    name: 'page-for-every-path',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      await copyFile(resolve(outDir, 'index.html'), resolve(outDir, '404.html'));
    },
  };
}

export default defineConfig({
  // Published at https://gabrielteixeira88.github.io/finance-tracker/, and served under the
  // same path locally so that links work alike. DEMO_BASE changes it.
  base: process.env.DEMO_BASE ?? '/finance-tracker/',
  plugins: [react(), tailwindcss(), pageForEveryPath()],
  // The web app's own static files, such as theme.js.
  publicDir: '../web/public',
  resolve: {
    // One copy of each, shared with the web app's package.
    dedupe: ['react', 'react-dom', 'react-i18next', 'i18next', '@tanstack/react-query'],
  },
  server: { host: '127.0.0.1', port: 5174 },
  preview: { host: '127.0.0.1', port: 4174 },
  // SQLite's WebAssembly file must stay next to its script, as published.
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
  // The page loads the API and SQLite's script along with the app, all needed before it can
  // show anything, so one larger file is expected.
  build: { chunkSizeWarningLimit: 1200 },
  test: { environment: 'node' },
});
