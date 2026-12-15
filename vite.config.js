import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev: `npm run dev` (needs `npm start` running on :3000 for /api and the images)
const API = 'http://localhost:3000';
const files = ['logo.webp', 'character.webp', 's1.webp', 's2.webp', 's3.webp', 's4.webp', 'download.webp',
  'hero-bg-1.webp', 'hero-bg-2.webp', 'hero-bg-3.webp', 'hero-bg-4.webp'];

export default defineConfig({
  plugins: [react()],
  publicDir: false,
  build: { outDir: 'dist', emptyOutDir: true },
  server: {
    proxy: {
      '/api': API,
      ...Object.fromEntries(files.map((f) => ['/' + f, API])),
    },
  },
});
