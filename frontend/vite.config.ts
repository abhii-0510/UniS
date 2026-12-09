import fs from 'fs'
import path from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

function resolveDevHttpsConfig() {
  if (process.env.VITE_HTTPS !== 'true') return undefined
  const certDir = path.resolve(__dirname, '.cert')
  const keyPath = path.join(certDir, 'dev.key')
  const certPath = path.join(certDir, 'dev.crt')
  if (fs.existsSync(keyPath) && fs.existsSync(certPath)) {
    return {
      key: fs.readFileSync(keyPath),
      cert: fs.readFileSync(certPath),
    }
  }
  return undefined
}

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    https: resolveDevHttpsConfig(),
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:4000',
        changeOrigin: true,
      },
      '/socket.io': {
        target: 'http://127.0.0.1:4000',
        changeOrigin: true,
        ws: true,
      },
    },
  },
  build: {
    target: 'esnext',
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          react_vendor: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          motion_icons: ['framer-motion', 'lucide-react'],
          maps_qr: ['leaflet', 'qrcode', 'qr-scanner'],
          forms_net: ['axios', 'socket.io-client', 'zod', 'react-hook-form', '@tanstack/react-query', 'date-fns'],
        },
      },
    },
  },
  esbuild: {
    target: 'esnext',
  },
  optimizeDeps: {
    esbuildOptions: {
      target: 'esnext',
    },
  },
})
