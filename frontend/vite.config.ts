/// <reference types="vitest/config" />
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

function portFromEnv(name: string, fallback: number): number {
  const value = process.env[name];
  if (value === undefined) {
    return fallback;
  }
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`${name} must be a port from 1 to 65535, got "${value}"`);
  }
  return port;
}

const backendPort = portFromEnv('BACKEND_PORT', 3000);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  server: {
    port: portFromEnv('FRONTEND_PORT', 5173),
    // A busy port fails the start instead of moving to the next free one.
    strictPort: true,
    proxy: {
      // `ws` passes the socket's WebSocket upgrades on too: without it Vite
      // proxies HTTP requests only. `changeOrigin` is what the string form of
      // a rule sets.
      '/api': {
        target: `http://localhost:${String(backendPort)}`,
        changeOrigin: true,
        ws: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test-setup.ts'],
  },
});
