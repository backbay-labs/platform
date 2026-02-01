import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: '/', // Will be served from root
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
  server: {
    port: 5173,
    cors: true, // Allow ChatGPT iframe to load
  },
})
