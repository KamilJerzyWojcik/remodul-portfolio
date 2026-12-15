import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const outputArg = process.argv[2] ?? 'dist'
const distDir = path.resolve(process.cwd(), outputArg)
const distEntryPath = path.join(distDir, 'index.js')
const variablesCssPath = path.join(distDir, 'variables.css')

const { cssVariableManifest } = await import(pathToFileURL(distEntryPath).href)

function renderVariables(variables) {
  return Object.entries(variables)
    .map(([name, value]) => `    ${name}: ${value};`)
    .join('\n')
}

const css = `@layer theme {
  @theme default {
${renderVariables(cssVariableManifest.light)}
  }
}

@layer base {
  .dark {
${renderVariables(cssVariableManifest.dark)}
  }
}
`

fs.mkdirSync(distDir, { recursive: true })
fs.writeFileSync(variablesCssPath, css)
