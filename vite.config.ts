import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Served from GitHub Pages at https://azweezey.github.io/qjp-vr-store/
export default defineConfig({
  base: '/qjp-vr-store/',
  build: {
    target: ['es2020', 'chrome100'], modulePreload: { polyfill: false }, outDir: 'dist', chunkSizeWarningLimit: 900,
    rollupOptions: { input: {
      main: resolve(__dirname, 'index.html'),
      store: resolve(__dirname, 'store/index.html'),
      customizer: resolve(__dirname, 'customizer/index.html'),
      chain: resolve(__dirname, 'chain/index.html'),
      checkout: resolve(__dirname, 'checkout/index.html'),
    } },
  },
  preview: { host: '0.0.0.0', port: 4331, strictPort: true, allowedHosts: true },
});
