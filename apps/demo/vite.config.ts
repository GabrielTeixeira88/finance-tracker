import { copyFile, cp } from 'node:fs/promises';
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

/**
 * Publishes the design's prototype next to the demo, at /finance-tracker/design/. It is one
 * finished page that shares nothing with the app, so it is copied as it is.
 */
function designPreview(): Plugin {
  let [root, outDir] = ['', ''];
  return {
    name: 'design-preview',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      outDir = resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      await cp(resolve(root, 'design'), resolve(outDir, 'design'), { recursive: true });
    },
  };
}

export default defineConfig({
  // Published at https://gabrielteixeira88.github.io/finance-tracker/, and served under the
  // same path locally so that links work alike. DEMO_BASE changes it.
  base: process.env.DEMO_BASE ?? '/finance-tracker/',
  plugins: [react(), tailwindcss(), pageForEveryPath(), designPreview()],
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
