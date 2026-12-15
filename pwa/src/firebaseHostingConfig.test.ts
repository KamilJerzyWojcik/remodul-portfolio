// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

type HostingRewrite = {
  source?: string
  destination?: string
  run?: {
    serviceId?: string
    region?: string
  }
}

type HostingTarget = {
  target?: string
  public?: string
  rewrites?: HostingRewrite[]
}

function readFirebaseConfig(): { hosting?: HostingTarget[] } {
  const testDir = path.dirname(fileURLToPath(import.meta.url))
  const repoRoot = path.resolve(testDir, '..', '..')
  return JSON.parse(fs.readFileSync(path.join(repoRoot, 'firebase.json'), 'utf8')) as { hosting?: HostingTarget[] }
}

describe('pwa Firebase Hosting config', () => {
  test('rewrites api and hubs to Cloud Run before the SPA catch-all', () => {
    const config = readFirebaseConfig()
    const pwaHosting = config.hosting?.find((entry) => entry.target === 'pwa')

    expect(pwaHosting?.public).toBe('pwa/dist')

    const rewrites = pwaHosting?.rewrites ?? []
    const apiIndex = rewrites.findIndex((rewrite) => rewrite.source === '/api/**')
    const hubsIndex = rewrites.findIndex((rewrite) => rewrite.source === '/hubs/**')
    const catchAllIndex = rewrites.findIndex((rewrite) => rewrite.source === '**')

    expect(apiIndex).toBeGreaterThanOrEqual(0)
    expect(hubsIndex).toBeGreaterThanOrEqual(0)
    expect(catchAllIndex).toBeGreaterThanOrEqual(0)
    expect(apiIndex).toBeLessThan(catchAllIndex)
    expect(hubsIndex).toBeLessThan(catchAllIndex)
    expect(rewrites[hubsIndex]).toMatchObject({
      run: {
        serviceId: 'remodul-api',
        region: 'europe-central2',
      },
    })
  })
})
