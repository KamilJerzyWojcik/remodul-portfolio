import { execSync } from 'child_process'
import path from 'path'
import react from '@vitejs/plugin-react-swc'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

const pwaRoot = path.resolve(__dirname)
const repoRoot = path.resolve(pwaRoot, '..')

function resolveGitSha() {
  try {
    return execSync('git rev-parse --short HEAD', {
      cwd: repoRoot,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).toString().trim()
  } catch {
    return 'unknown'
  }
}

function createBuildManifest() {
  const builtAtUtc = process.env.PWA_BUILT_AT_UTC ?? new Date().toISOString()
  const gitSha = process.env.PWA_GIT_SHA ?? resolveGitSha()
  const releaseId = process.env.PWA_RELEASE_ID
    ?? `pwa-${builtAtUtc.replace(/[-:.]/g, '').replace('T', '-').replace('Z', 'z')}-${gitSha}`

  return {
    releaseId,
    gitSha,
    builtAtUtc,
  }
}

const buildManifest = createBuildManifest()
const localApiProxyTarget = process.env.PWA_LOCAL_API_PROXY_TARGET ?? 'http://localhost:5130'
const localApiProxyHeaders = { 'X-Remodul-Surface': 'pwa' }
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
const localApiProxy = {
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
}

function pwaVersionManifestPlugin() {
  const appShellDevManifest = {
    releaseId: buildManifest.releaseId,
    urls: [
      '/',
      '/index.html',
      '/manifest.webmanifest',
      '/app-version.json',
      '/icons/apple-touch-icon.png',
      '/icons/icon-192.png',
      '/icons/icon-512.png',
    ],
  }

  return {
    name: 'remodul-pwa-version-manifest',
    configureServer(server: {
      middlewares: {
        use: (handler: (req: { url?: string }, res: { setHeader: (name: string, value: string) => void; end: (body: string) => void }, next: () => void) => void) => void
      }
    }) {
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0]
        if (pathname === '/app-version.json') {
          res.setHeader('Cache-Control', 'no-cache')
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(buildManifest, null, 2))
          return
        }

        if (pathname === '/app-shell.json') {
          res.setHeader('Cache-Control', 'no-cache')
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(appShellDevManifest, null, 2))
          return
        }

        next()
      })
    },
    generateBundle(
      this: { emitFile: (file: { type: 'asset'; fileName: string; source: string }) => void },
      _options: unknown,
      bundle: Record<string, { type: string }>,
    ) {
      const shellUrls = new Set<string>([
        '/',
        '/index.html',
        '/manifest.webmanifest',
        '/app-version.json',
        '/icons/apple-touch-icon.png',
        '/icons/icon-192.png',
        '/icons/icon-512.png',
      ])

      this.emitFile({
        type: 'asset',
        fileName: 'app-version.json',
        source: JSON.stringify(buildManifest, null, 2),
      })

      for (const fileName of Object.keys(bundle)) {
        if (!fileName.endsWith('.map')) {
          shellUrls.add(`/${fileName}`)
        }
      }

      this.emitFile({
        type: 'asset',
        fileName: 'app-shell.json',
        source: JSON.stringify(
          {
            releaseId: buildManifest.releaseId,
            urls: [...shellUrls],
          },
          null,
          2,
        ),
      })
    },
  }
}

export default defineConfig({
  plugins: [tailwindcss(), react(), pwaVersionManifestPlugin()],
  define: {
    __REMODUL_PWA_BUILD__: JSON.stringify(buildManifest),
  },
  resolve: {
    dedupe: ['react', 'react-dom', 'react/jsx-runtime'],
  },
  optimizeDeps: {
    include: ['@remodul/ui-web', '@remodul/design-tokens'],
  },
  server: {
    port: 5174,
    strictPort: true,
    allowedHosts: ['localhost', '127.0.0.1', 'pwa', 'host.docker.internal'],
    headers: localSecurityHeaders,
    proxy: {
      ...localApiProxy,
    },
    fs: {
      allow: [repoRoot],
    },
  },
  preview: {
    port: 4174,
    strictPort: true,
    headers: localSecurityHeaders,
    proxy: {
      ...localApiProxy,
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: true,
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
  },
})
