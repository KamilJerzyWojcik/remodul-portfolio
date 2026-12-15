#!/usr/bin/env node

import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const argv = process.argv.slice(2)
if (argv.length === 0) {
  console.error(
    'Usage: node scripts/playwright-skill.mjs <test|install|playwright-cli-command> [args...]',
  )
  process.exit(1)
}

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const repoRoot = path.resolve(__dirname, '..')
const frontendDir = path.join(repoRoot, 'frontend')

const command = argv[0]
const rest = argv.slice(1)
const npxBin = 'npx'

function runNpx(args, cwd = process.cwd()) {
  const result = spawnSync(npxBin, args, {
    cwd,
    shell: process.platform === 'win32',
    stdio: 'inherit',
    windowsHide: true,
  })

  if (typeof result.status === 'number') {
    process.exit(result.status)
  }

  if (result.error) {
    console.error(result.error.message)
  }

  process.exit(1)
}

if (command === 'test') {
  const localConfig = path.join(process.cwd(), 'playwright.config.ts')
  const hasLocalConfig = existsSync(localConfig)
  const testCwd = hasLocalConfig ? process.cwd() : frontendDir

  runNpx(['playwright', 'test', ...rest], testCwd)
}

if (command === 'install') {
  const localConfig = path.join(process.cwd(), 'playwright.config.ts')
  const hasLocalConfig = existsSync(localConfig)
  const installCwd = hasLocalConfig ? process.cwd() : frontendDir

  runNpx(['playwright', 'install', ...rest], installCwd)
}

runNpx(['--yes', '--package', '@playwright/cli', 'playwright-cli', command, ...rest])
