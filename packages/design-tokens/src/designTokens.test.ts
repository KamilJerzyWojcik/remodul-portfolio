import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { cssVariableManifest, designTokens } from '@remodul/design-tokens'

function expectVariables(css: string, entries: Record<string, string>) {
  for (const [name, value] of Object.entries(entries)) {
    expect(css).toContain(`${name}: ${value};`)
  }
}

test('generated css variables stay aligned with canonical design tokens', () => {
  const currentDir = path.dirname(fileURLToPath(import.meta.url))
  const variablesCss = readFileSync(
    path.resolve(currentDir, '../dist/variables.css'),
    'utf8',
  )

  expect(variablesCss).toContain('@theme default')
  expect(variablesCss).toContain('.dark')

  expectVariables(variablesCss, cssVariableManifest.light)
  expectVariables(variablesCss, cssVariableManifest.dark)
})

test('css variable manifest is the single source for generated variables', () => {
  expect(cssVariableManifest.light['--color-ink']).toBe(designTokens.color.ink.light)
  expect(cssVariableManifest.light['--color-accent-surface']).toBe(designTokens.color.accentTheme.surface.light)
  expect(cssVariableManifest.dark['--color-ink']).toBe(designTokens.color.ink.dark)
  expect(cssVariableManifest.dark['--color-accent-surface']).toBe(designTokens.color.accentTheme.surface.dark)
})
