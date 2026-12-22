import { defineConfig } from 'vite';
import { assetServer } from './tools/assetServer.mjs';

export default defineConfig({
  base: './',
  plugins: [assetServer()],
  server: { allowedHosts: true, watch: { ignored: ['**/.cache/**', '**/public/assets/**'] } },
  preview: { allowedHosts: true },
  build: { assetsDir: 'bundle', target: 'es2022', chunkSizeWarningLimit: 1500 },
});
