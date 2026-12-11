import preact from '@preact/preset-vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/hsk3-nauka/',
  plugins: [
    preact(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: {
        id: '/hsk3-nauka/',
        name: 'HSK 3 · nauka słówek',
        short_name: 'HSK 3',
        description: 'Fiszki, ćwiczenia egzaminacyjne i gramatyka do nowego HSK 3.',
        lang: 'pl',
        start_url: '/hsk3-nauka/',
        scope: '/hsk3-nauka/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#EDF2EF',
        theme_color: '#EDF2EF',
        icons: [
          { src: 'icons/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,woff2,png,svg,webmanifest}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
})
