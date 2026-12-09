import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  /* jalur relatif: aplikasi bisa di-host di subfolder (GitHub Pages, staging per branch) */
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      includeAssets: ['icon.svg', 'blockly-media/**/*'],
      manifest: {
        name: 'KodeBlok – Block Coding Studio',
        short_name: 'KodeBlok',
        description: 'A block coding studio for kids and teens, in English and Indonesian.',
        lang: 'en',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#FFF7EC',
        theme_color: '#FF6B3D',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png,svg,mp3,ogg,wav,cur,json}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
        /* SW produksi (akar situs) jangan melayani halaman staging di preview/<branch>/ */
        navigateFallbackDenylist: [/\/preview\//],
        clientsClaim: true,
        skipWaiting: true,
        cleanupOutdatedCaches: true
      }
    })
  ]
});
