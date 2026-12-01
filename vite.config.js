import { defineConfig } from 'vite';

const host = process.env.TAURI_DEV_HOST;
// In a plain browser the app talks to the wren server through this proxy, so enter the Vite address as the server.
const target = process.env.WREN_DEV_SERVER || 'http://localhost:8025';

export default defineConfig({
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: 'ws', host, port: 1421 } : undefined,
    watch: { ignored: ['**/src-tauri/**'] },
    proxy: { '/api': { target, changeOrigin: true } },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: { target: 'es2021', outDir: 'dist', emptyOutDir: true },
});
