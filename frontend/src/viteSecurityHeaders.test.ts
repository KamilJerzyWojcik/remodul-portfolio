// @vitest-environment node
import { describe, expect, test } from 'vitest'
import config from '../vite.config'

describe('frontend vite security headers', () => {
  test('dev server exposes local security headers for ZAP scans', () => {
    const headers = config.server?.headers as Record<string, string> | undefined

    expect(headers?.['Content-Security-Policy']).toContain("frame-ancestors 'none'")
    expect(headers?.['X-Frame-Options']).toBe('DENY')
    expect(headers?.['X-Content-Type-Options']).toBe('nosniff')
    expect(headers?.['Referrer-Policy']).toBe('no-referrer')
  })

  test('dev server accepts host.docker.internal for proxied scanner traffic', () => {
    expect(config.server?.allowedHosts).toContain('host.docker.internal')
  })
})
