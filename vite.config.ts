import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // 問題データ（約450KB）を同梱するため
  build: { chunkSizeWarningLimit: 800 },
})
