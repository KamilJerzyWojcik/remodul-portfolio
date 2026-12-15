// @vitest-environment node
import { describe, expect, test } from 'vitest'
import config from '../vite.config'

type ProxyEntry = {
  target?: string
  changeOrigin?: boolean
  ws?: boolean
}

function readProxyEntry(path: '/api' | '/hubs'): ProxyEntry | undefined {
  const proxy = config.server?.proxy as Record<string, ProxyEntry> | undefined
  return proxy?.[path]
}

function readPreviewProxyEntry(path: '/api' | '/hubs'): ProxyEntry | undefined {
  const proxy = config.preview?.proxy as Record<string, ProxyEntry> | undefined
  return proxy?.[path]
}

describe('pwa vite proxy contract', () => {
  test('dev and preview servers expose local security headers for ZAP scans', () => {
    const serverHeaders = config.server?.headers as Record<string, string> | undefined
    const previewHeaders = config.preview?.headers as Record<string, string> | undefined

    expect(serverHeaders?.['Content-Security-Policy']).toContain("frame-ancestors 'none'")
    expect(serverHeaders?.['X-Frame-Options']).toBe('DENY')
    expect(serverHeaders?.['X-Content-Type-Options']).toBe('nosniff')
    expect(serverHeaders?.['Referrer-Policy']).toBe('no-referrer')
    expect(previewHeaders).toMatchObject(serverHeaders ?? {})
  })

  test('dev server accepts host.docker.internal for proxied scanner traffic', () => {
    expect(config.server?.allowedHosts).toContain('host.docker.internal')
  })

  test('dev server proxies api and hubs to the backend', () => {
    expect(readProxyEntry('/api')).toMatchObject({
      target: 'http://localhost:5130',
      changeOrigin: true,
    })

    expect(readProxyEntry('/hubs')).toMatchObject({
      target: 'http://localhost:5130',
      changeOrigin: true,
      ws: true,
    })
  })

  test('preview server proxies api and hubs to the backend', () => {
    expect(readPreviewProxyEntry('/api')).toMatchObject({
      target: 'http://localhost:5130',
      changeOrigin: true,
    })

    expect(readPreviewProxyEntry('/hubs')).toMatchObject({
      target: 'http://localhost:5130',
      changeOrigin: true,
      ws: true,
    })
  })
})
