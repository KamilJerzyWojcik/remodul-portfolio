import path from 'path'
import react from '@vitejs/plugin-react-swc'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

const frontendRoot = path.resolve(__dirname)
const repoRoot = path.resolve(frontendRoot, '..')
const localApiProxyTarget = process.env.WEB_LOCAL_API_PROXY_TARGET ?? 'http://localhost:5130'
const localApiProxyHeaders = { 'X-Remodul-Surface': 'web' }
const localSecurityHeaders = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' http://localhost:* http://127.0.0.1:* http://host.docker.internal:* ws://localhost:* ws://127.0.0.1:* ws://host.docker.internal:*",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
  ].join('; '),
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
}

export default defineConfig({
  plugins: [tailwindcss(), react()],
  resolve: {
    dedupe: ['react', 'react-dom', 'react/jsx-runtime'],
  },
  optimizeDeps: {
    include: ['@remodul/ui-web', '@remodul/design-tokens'],
  },
  server: {
    port: 5173,
    strictPort: true,
    allowedHosts: ['frontend', 'localhost', '127.0.0.1', 'host.docker.internal'],
    headers: localSecurityHeaders,
    proxy: {
      '/api': {
        target: localApiProxyTarget,
        changeOrigin: true,
        headers: localApiProxyHeaders,
      },
      '/hubs': {
        target: localApiProxyTarget,
        changeOrigin: true,
        headers: localApiProxyHeaders,
        ws: true,
      },
    },
    fs: {
      allow: [repoRoot],
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: true,
    include: ['src/**/*.{test,spec}.{ts,tsx}', '../packages/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
  },
})
