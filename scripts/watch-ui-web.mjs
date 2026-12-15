import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { ensureCleanDirectory, publishStagedDist } from './workspace-dist-utils.mjs'

const packageDir = process.cwd()
const distDir = path.join(packageDir, 'dist')
const stagedDistDir = path.join(packageDir, 'dist.__next')
const backupDistDir = path.join(packageDir, 'dist.__backup')
const srcDir = path.join(packageDir, 'src')
const tsconfigPath = path.join(packageDir, 'tsconfig.build.json')
const stylesSourcePath = path.join(srcDir, 'styles.css')
const stagedStylesDestinationPath = path.join(stagedDistDir, 'styles.css')

let isBuilding = false
let pendingBuild = false
let buildFailed = false

function runCommand(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: packageDir,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    })

    child.on('exit', (code) => {
      if (code === 0) {
        resolve()
        return
      }

      reject(new Error(`${command} ${args.join(' ')} failed with code ${code ?? 'unknown'}`))
    })
  })
}

async function buildUiWeb() {
  ensureCleanDirectory(stagedDistDir)
  await runCommand(process.platform === 'win32' ? 'npx.cmd' : 'npx', [
    '--no-install',
    'tsc',
    '-p',
    'tsconfig.build.json',
    '--outDir',
    'dist.__next',
  ])
  fs.mkdirSync(path.dirname(stagedStylesDestinationPath), { recursive: true })
  fs.copyFileSync(stylesSourcePath, stagedStylesDestinationPath)
  publishStagedDist({ distDir, stagedDir: stagedDistDir, backupDir: backupDistDir })
}

async function scheduleBuild(reason) {
  if (isBuilding) {
    pendingBuild = true
    return
  }

  isBuilding = true
  console.log(`[ui-web] build start (${reason})`)

  try {
    await buildUiWeb()
    buildFailed = false
    console.log('[ui-web] build complete')
  }
  catch (error) {
    buildFailed = true
    console.error('[ui-web] build failed')
    console.error(error instanceof Error ? error.message : error)
  }
  finally {
    isBuilding = false
  }

  if (pendingBuild) {
    pendingBuild = false
    await scheduleBuild('queued change')
  }
}

let debounceTimer = null

function enqueueBuild(reason) {
  if (debounceTimer) {
    clearTimeout(debounceTimer)
  }

  debounceTimer = setTimeout(() => {
    debounceTimer = null
    void scheduleBuild(reason)
  }, 120)
}

const watchers = [
  fs.watch(srcDir, { recursive: true }, () => enqueueBuild('src change')),
  fs.watch(tsconfigPath, () => enqueueBuild('tsconfig change')),
]

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    for (const watcher of watchers) {
      watcher.close()
    }

    process.exit(buildFailed ? 1 : 0)
  })
}

await scheduleBuild('initial')
console.log('[ui-web] watching for changes...')
