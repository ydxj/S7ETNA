import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  base: './',
  resolve: { alias: { '@': resolve(__dirname, 'src') } },
  optimizeDeps: { include: ['@s7etna/api-client', '@s7etna/i18n', '@s7etna/shared-types', '@s7etna/shared-utilities', '@s7etna/validation', '@s7etna/design-system'] },
  build: { outDir: 'dist', emptyOutDir: true, commonjsOptions: { include: [/packages/, /node_modules/] } },
  server: { port: 5173, strictPort: true },
  test: { environment: 'jsdom', globals: true, setupFiles: ['./tests/setup.ts'] },
} as never);
