import { defineConfig } from 'vite';
import { assetServer } from './tools/assetServer.mjs';

export default defineConfig({
  base: './',
  plugins: [
    assetServer(),
    // переход в docs/ нужен только исходному index.html
    { name: 'strip-pages-redirect', apply: 'build', transformIndexHtml: { order: 'pre', handler: (h) => h.replace(/<!--pages-->[\s\S]*?<!--\/pages-->\n?/, '') } },
  ],
  server: { allowedHosts: true, watch: { ignored: ['**/.cache/**', '**/public/assets/**'] } },
  preview: { allowedHosts: true },
  build: { assetsDir: 'bundle', target: 'es2022', chunkSizeWarningLimit: 1500 },
});
