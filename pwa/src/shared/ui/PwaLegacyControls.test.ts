import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, test } from 'vitest'

const sourceRoot = existsSync(join(process.cwd(), 'src'))
  ? join(process.cwd(), 'src')
  : join(process.cwd(), 'pwa/src')

function collectSourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      return collectSourceFiles(path)
    }

    if (!entry.isFile() && !statSync(path).isFile()) {
      return []
    }

    return /\.(ts|tsx)$/.test(entry.name) ? [path] : []
  })
}

type ProductionSourceFile = {
  relativePath: string
  source: string
}

let cachedProductionSourceFiles: ProductionSourceFile[] | null = null

function getProductionSourceFiles(): ProductionSourceFile[] {
  cachedProductionSourceFiles ??= collectSourceFiles(sourceRoot)
    .filter((file) => !/\.test\.(ts|tsx)$/.test(file))
    .map((file) => ({
      relativePath: relative(sourceRoot, file).replace(/\\/g, '/'),
      source: readFileSync(file, 'utf8'),
    }))

  return cachedProductionSourceFiles
}

describe('PWA legacy controls', () => {
  test('does not keep production imports of the legacy top controls', () => {
    const offenders = getProductionSourceFiles()
      .filter((file) => file.source.includes('PwaTopControls'))
      .map((file) => file.relativePath)

    expect(existsSync(join(sourceRoot, 'shared/ui/PwaTopControls.tsx'))).toBe(false)
    expect(offenders).toEqual([])
  }, 15000)

  test('keeps route chrome, screen scaffold, and fixed bottom actions in shared shell components', () => {
    const files = getProductionSourceFiles()
    const allowedHeaderFiles = new Set(['app/shell/PwaAppHeader.tsx'])
    const allowedMainFiles = new Set([
      'features/tasks/workflow/WorkflowCameraCapture.tsx',
      'shared/ui/PwaMobileLayout.tsx',
    ])
    const allowedBottomBarFiles = new Set(['shared/ui/PwaMobileLayout.tsx'])
    const allowedCameraLayoutFiles = new Set(['shared/ui/PwaMobileLayout.tsx'])

    const headerOffenders: string[] = []
    const mainOffenders: string[] = []
    const bottomBarOffenders: string[] = []
    const screenScaffoldOffenders: string[] = []
    const cameraLayoutOffenders: string[] = []
    const logoutOffenders: string[] = []

    for (const file of files) {
      const { relativePath, source } = file

      if (source.includes('<header') && !allowedHeaderFiles.has(relativePath)) {
        headerOffenders.push(relativePath)
      }

      if (source.includes('<main') && !allowedMainFiles.has(relativePath)) {
        mainOffenders.push(relativePath)
      }

      if (source.includes('fixed inset-x-0 bottom-0') && !allowedBottomBarFiles.has(relativePath)) {
        bottomBarOffenders.push(relativePath)
      }

      if (
        (
          source.includes('min-h-screen bg-surface-2 px')
          || source.includes('h-[calc(100dvh-var(--pwa-shell-header-height))] overflow-hidden bg-surface-2')
        )
        && !allowedMainFiles.has(relativePath)
      ) {
        screenScaffoldOffenders.push(relativePath)
      }

      if (source.includes('min-h-screen bg-[#05070b] px-4 py-6') && !allowedCameraLayoutFiles.has(relativePath)) {
        cameraLayoutOffenders.push(relativePath)
      }

      if (source.includes('pwa-logout')) {
        logoutOffenders.push(relativePath)
      }
    }

    expect(headerOffenders).toEqual([])
    expect(mainOffenders).toEqual([])
    expect(bottomBarOffenders).toEqual([])
    expect(screenScaffoldOffenders).toEqual([])
    expect(cameraLayoutOffenders).toEqual([])
    expect(logoutOffenders).toEqual([])
  }, 15000)
})
