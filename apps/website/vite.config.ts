import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({ plugins: [react()], server: { port: 5174, strictPort: true }, optimizeDeps: { include: ['@s7etna/design-system'] }, build: { commonjsOptions: { include: [/packages/, /node_modules/] } } });
