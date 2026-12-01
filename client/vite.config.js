import { defineConfig, loadEnv } from 'vite'
import { cwd } from 'node:process'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const { VITE_BACKEND_URL } = loadEnv(mode, cwd())
  const target = new URL(VITE_BACKEND_URL || 'http://127.0.0.1:8000')
  if (target.hostname === 'localhost') target.hostname = '127.0.0.1'
  return {
    plugins: [react(), tailwindcss()],
    server: {
      proxy: {
        '/api': { target: target.origin, changeOrigin: true },
        '/socket.io': { target: target.origin, changeOrigin: true, ws: true },
      },
    },
  }
})
