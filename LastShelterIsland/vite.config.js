import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // relative asset paths work in browser AND Electron file://
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    allowedHosts: ['5173-i5gj5t3rlnm6rbimx3m4o.e2b.app', '.e2b.app'],
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
  },
});
