import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' כדי שהמשחק ירוץ גם מתת-תיקייה ב-GitHub Pages
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { target: 'es2020' },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
} as any);
