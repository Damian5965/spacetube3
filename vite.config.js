import { defineConfig } from 'vite'
// Корневой index.html — страница выбора версии для GitHub Pages, поэтому точка входа игры лежит в src/.
export default defineConfig({ root: 'src', publicDir: '../public', base: './', server: { host: '0.0.0.0', port: 5173, allowedHosts: true, fs: { allow: ['..'] } }, preview: { host: '0.0.0.0', port: 4173, allowedHosts: true }, build: { outDir: '../dist', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 1500 } })
