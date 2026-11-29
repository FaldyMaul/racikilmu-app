import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The browser never calls AI services directly; it talks to the local server.
export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.RACIKILMU_WEB_PORT ?? 5178),
    open: false,
    // the local RacikIlmu server (server/index.ts) holds the AI keys and the course files
    proxy: Object.fromEntries(['/api', '/files', '/library'].map((p) => [p, `http://127.0.0.1:${process.env.RACIKILMU_PORT ?? 5180}`])),
  },
  optimizeDeps: {
    // Pages are lazy-loaded. Without this list Vite discovers dnd-kit and
    // react-markdown only when you first open those pages, re-bundles them, and
    // the page request fails with "Failed to fetch dynamically imported module".
    entries: ['index.html', 'src/**/*.tsx'],
    include: [
      'react', 'react-dom', 'react-dom/client', 'react-router-dom', 'motion/react', 'lucide-react', 'zustand', 'zustand/middleware',
      '@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities', 'react-markdown', 'remark-gfm',
    ],
  },
  build: { chunkSizeWarningLimit: 900 },
});
