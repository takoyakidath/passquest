import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // 新しい版はバックグラウンドで取得し、アプリ側で「更新する」を出す
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'PassQuest — ITパスポート過去問',
        short_name: 'PassQuest',
        description: 'ITパスポート試験の公開問題を解く学習アプリ',
        lang: 'ja',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#ffffff',
        theme_color: '#262626',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // 問題データを同梱した JS も含め、全部をオフライン用に保存する
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        // Google Fonts（Noto Sans JP・Material Symbols）も一度読んだらオフラインで使えるようにする
        runtimeCaching: [
          // 問題の図（約1MB）は全部を先に読まず、一度表示したものをオフライン用に残す
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/figures/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'question-figures',
              expiration: { maxEntries: 100 },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-css' },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-files',
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  // 設定画面に出すビルド日時（更新されたかの確認用）
  define: { __APP_BUILD__: JSON.stringify(new Date().toISOString()) },
  // 問題データ（約450KB）を同梱するため
  build: { chunkSizeWarningLimit: 800 },
})
