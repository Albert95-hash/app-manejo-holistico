import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    react(),
    // SPEC 8.1 — Instalable en la pantalla de inicio y abre sin conexión: el service worker
    // (Workbox) guarda todos los archivos de la app en el dispositivo la primera vez.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'HOLOS · Manejo holístico',
        short_name: 'HOLOS',
        description: 'Planificación del pastoreo y monitoreo ambiental (método Savory).',
        lang: 'es-AR',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#F3F4F1',
        theme_color: '#F2762E',
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icono-mascara-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'],
        // SPEC 8.1 — La imagen satelital que ya se vio queda guardada y se ve sin conexión.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.hostname === 'server.arcgisonline.com' && url.pathname.includes('/tile/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'teselas-satelitales',
              expiration: { maxEntries: 4000, maxAgeSeconds: 60 * 60 * 24 * 180 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  // Rutas relativas: la app se puede servir desde cualquier carpeta (por ejemplo, GitHub Pages).
  base: './',
  test: {
    include: ['tests/**/*.test.ts'],
    // Base IndexedDB en memoria para probar la capa de datos sin navegador.
    setupFiles: ['fake-indexeddb/auto'],
  },
})
