/* eslint-env node */

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Default to localhost for direct local dev. Docker Compose sets SERVER_HOST=server.
const SERVER_HOST = process.env.SERVER_HOST || 'localhost';
const SERVER_PORT = process.env.SERVER_PORT || 3000;

export default defineConfig({
  plugins: [react()],
  server: {
    port: parseInt(process.env.CLIENT_PORT) || 5173,
    host: true,
    proxy: {
      '/analyzeText': {
        target: `http://${SERVER_HOST}:${SERVER_PORT}`,
        changeOrigin: true,
      },
      '/analyzeImage': {
        target: `http://${SERVER_HOST}:${SERVER_PORT}`,
        changeOrigin: true,
      },
      '/auth': {
        target: `http://${SERVER_HOST}:${SERVER_PORT}`,
        changeOrigin: true,
      },
      '/admin': {
        target: `http://${SERVER_HOST}:${SERVER_PORT}`,
        changeOrigin: true,
      },
      '/analysisHistory': {
        target: `http://${SERVER_HOST}:${SERVER_PORT}`,
        changeOrigin: true,
      },
      '/api/sources': {
        target: `http://${SERVER_HOST}:${SERVER_PORT}`,
        changeOrigin: true,
      }
    }
  }
})
