import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import type { Plugin } from 'vite';

/* The editors live one folder down (hardware/, game/). The PWA plugin writes links as if every page were at the
   site root, so point the manifest there and register the one service worker through public/sw-register.js. */
function sitePages(): Plugin {
  return {
    name: 'edublock-site-pages',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const up = /^\/(hardware|game)\//.test(ctx.path) ? '../' : './';
        return html
          .replace('href="./manifest.webmanifest"', `href="${up}manifest.webmanifest"`)
          .replace('</head>', `<script src="${up}sw-register.js" defer></script>\n</head>`);
      }
    }
  };
}

export default defineConfig({
  /* relative paths: the app can be hosted in a subfolder (GitHub Pages, staging per branch) */
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    /* three pages on one site: the landing page, the hardware editor and EduBlock Game (stage and sprites) */
    rollupOptions: {
      input: { landing: 'index.html', hardware: 'hardware/index.html', game: 'game/index.html' }
    }
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icon.svg', 'blockly-media/**/*'],
      manifest: {
        name: 'EduBlock – Block coding for games and boards',
        short_name: 'EduBlock',
        description: 'Block coding for games, animations and boards like micro:bit and ESP32, for kids and teens.',
        lang: 'en',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#FFFFFF',
        theme_color: '#FFC400',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png,svg,mp3,ogg,wav,cur,json,hex,bin}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        /* no page reads its address query, so "hardware/?v=1" is the hardware page, not an unknown address that
           falls back to the landing page */
        ignoreURLParametersMatching: [/.*/],
        navigateFallback: 'index.html',
        /* the production service worker (site root) must not serve staging pages under preview/<branch>/, and an
           unknown address inside an editor's folder must never turn into the landing page */
        navigateFallbackDenylist: [/\/preview\//, /\/(hardware|game)\//],
        clientsClaim: true,
        skipWaiting: true,
        cleanupOutdatedCaches: true
      }
    }),
    sitePages()
  ]
});
