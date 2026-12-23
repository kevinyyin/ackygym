import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Lists every built file, so public/sw.js knows what to keep for opening offline.
  build: { manifest: 'asset-manifest.json' },
})
