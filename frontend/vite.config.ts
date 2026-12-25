import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
      manifest: {
        name: 'GlamSync | Almeriabeauty',
        short_name: 'GlamSync | Almeriabeauty',
        description: 'PWA Offline-First para gestión de notas de pedido, bonificaciones y cuentas corrientes',
        theme_color: '#F5F8F7',
        background_color: '#F5F8F7',
        display: 'standalone',
        orientation: 'any',
        icons: [
          {
            src: '/icons/glamsync-minimal-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icons/glamsync-minimal-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/api/v1/sync/bootstrap'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-bootstrap-cache',
              networkTimeoutSeconds: 3,
            },
          },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    host: '0.0.0.0',
  },
});
