import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    include: [
      'zod',
      'react-hook-form',
      '@hookform/resolvers/zod',
      'recharts',
      'lucide-react',
      'socket.io-client',
      'date-fns',
      '@date-fns/tz',
      '@tanstack/react-table',
      '@radix-ui/react-checkbox',
      '@radix-ui/react-dialog',
      '@radix-ui/react-dropdown-menu',
      '@radix-ui/react-select',
      '@radix-ui/react-tabs',
      '@radix-ui/react-tooltip',
      '@dnd-kit/core',
      '@dnd-kit/sortable',
      '@dnd-kit/utilities',
    ],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'tanstack-vendor': ['@tanstack/react-query', '@tanstack/react-table'],
          'zod-vendor': ['zod'],
        },
      },
    },
  },
  server: {
    port: Number(process.env.VITE_PORT || 5173),
    warmup: {
      clientFiles: [
        './src/main.tsx',
        './src/App.tsx',
        './src/pages/LoginPage.tsx',
        './src/pages/PublicJobsPage.tsx',
        './src/pages/CandidateCareerPage.tsx',
        './src/pages/CandidateReferralsPage.tsx',
        './src/pages/AdminCompanyPage.tsx',
        './src/pages/HrPipelinePage.tsx',
        './src/pages/HrAnalyticsPage.tsx',
        './src/pages/NotificationsPage.tsx',
      ],
    },
    proxy: {
      '/api': {
        target: process.env.VITE_API_URL || 'http://localhost:3001',
        changeOrigin: true,
      },
      '/sitemap.xml': {
        target: process.env.VITE_API_URL || 'http://localhost:3001',
        changeOrigin: true,
      },
      '/robots.txt': {
        target: process.env.VITE_API_URL || 'http://localhost:3001',
        changeOrigin: true,
      },
      '/healthz': {
        target: process.env.VITE_API_URL || 'http://localhost:3001',
        changeOrigin: true,
      },
      '/socket.io': {
        target: process.env.VITE_API_URL || 'http://localhost:3001',
        changeOrigin: true,
        ws: true,
      },
    },
  },
});
