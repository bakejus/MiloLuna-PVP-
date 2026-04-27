/* eslint-env node */

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

function getPackageVersion() {
  try {
    const packageJson = JSON.parse(
      readFileSync(new URL('./package.json', import.meta.url), 'utf8')
    )

    return packageJson.version || '0.0.0'
  } catch {
    return '0.0.0'
  }
}

function getBuildCommit() {
  const envCommit =
    process.env.VITE_BUILD_COMMIT ||
    process.env.GITHUB_SHA ||
    process.env.RENDER_GIT_COMMIT ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.COMMIT_SHA ||
    process.env.SOURCE_COMMIT

  if (envCommit) {
    return String(envCommit).trim()
  }

  try {
    return execSync('git rev-parse HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim()
  } catch {
    return 'unknown'
  }
}

// Check environment variable or fallback to 'server' (docker service name) or 'localhost'
const SERVER_HOST = process.env.SERVER_HOST || 'server';
const SERVER_PORT = process.env.SERVER_PORT || 3000;
const APP_VERSION = getPackageVersion();
const APP_BUILD_COMMIT = getBuildCommit();
const APP_BUILD_COMMIT_SHORT =
  APP_BUILD_COMMIT && APP_BUILD_COMMIT !== 'unknown'
    ? APP_BUILD_COMMIT.slice(0, 7)
    : 'unknown';
const APP_BUILD_TIME = new Date().toISOString();

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __APP_BUILD_COMMIT__: JSON.stringify(APP_BUILD_COMMIT),
    __APP_BUILD_COMMIT_SHORT__: JSON.stringify(APP_BUILD_COMMIT_SHORT),
    __APP_BUILD_TIME__: JSON.stringify(APP_BUILD_TIME),
  },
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
