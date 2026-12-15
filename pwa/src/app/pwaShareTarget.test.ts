import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'

describe('PWA share target', () => {
  test('manifest does not register the legacy signed workDocumentation share target', () => {
    const manifestPath = resolve(process.cwd(), 'public/manifest.webmanifest')
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      share_target?: unknown
    }

    expect(manifest.share_target).toBeUndefined()
  })

  test('service worker no longer handles the legacy signed workDocumentation share route', () => {
    const serviceWorkerSource = readFileSync(resolve(process.cwd(), 'public/service-worker.js'), 'utf8')

    expect(serviceWorkerSource).not.toContain('/tasks/import/signed-work-documentation/share')
    expect(serviceWorkerSource).not.toContain('handleSignedWorkDocumentationShareTargetRequest')
  })
})
