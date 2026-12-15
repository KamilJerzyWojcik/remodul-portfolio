import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import {
  evaluateWebWorkspaceFreshness,
  inspectWebWorkspacesStatusFile,
  watcherSatisfiesWorkspaceFreshness,
} from './web-workspaces-runtime.mjs'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(scriptDir, '..')
const logsDir = path.join(repoRoot, 'logs')
const lockFilePath = path.join(logsDir, 'web-workspaces.lock')
const statusFilePath = path.join(logsDir, 'web-workspaces-status.json')
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm'

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function ensureLogsDirectory() {
  fs.mkdirSync(logsDir, { recursive: true })
}

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'))
  }
  catch {
    return null
  }
}

function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false
  }

  try {
    process.kill(pid, 0)
    return true
  }
  catch {
    return false
  }
}

function getFreshnessReport() {
  const freshnessReport = evaluateWebWorkspaceFreshness(repoRoot)
  const missingInputs = Object.values(freshnessReport.workspaces).flatMap((workspace) => workspace.missingRequiredInputs)

  if (missingInputs.length > 0) {
    throw new Error(`Missing required shared web workspace inputs: ${missingInputs.join(', ')}`)
  }

  return freshnessReport
}

function getActiveWatcherSnapshot() {
  const snapshot = inspectWebWorkspacesStatusFile(statusFilePath)
  if (!snapshot || !isProcessAlive(snapshot.status.watcherPid)) {
    return null
  }

  return snapshot
}

function formatFailedWatcherMessage(snapshot) {
  const failedWorker = snapshot?.failedWorker
  if (!failedWorker) {
    return 'Shared web workspace watcher reported an unknown failure.'
  }

  const detail = failedWorker.message ? `: ${failedWorker.message}` : '.'
  return `Shared web workspace watcher failed in '${failedWorker.name}'${detail}`
}

async function waitForActiveWatcher(expectedWatcherPid, timeoutMs = 90_000) {
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    const snapshot = inspectWebWorkspacesStatusFile(statusFilePath)
    if (!snapshot) {
      throw new Error('Active web workspace watcher status became unavailable while waiting for readiness.')
    }

    const watcherPid = snapshot.status.watcherPid
    if (watcherPid !== expectedWatcherPid || !isProcessAlive(watcherPid)) {
      throw new Error('Active web workspace watcher exited or published stale status before becoming ready.')
    }

    if (snapshot.failedWorker) {
      throw new Error(formatFailedWatcherMessage(snapshot))
    }

    const freshnessReport = getFreshnessReport()
    if (watcherSatisfiesWorkspaceFreshness(snapshot.status, freshnessReport)) {
      return 'watcher-ready'
    }

    await sleep(250)
  }

  throw new Error('Timed out while waiting for the active web workspace watcher to become ready.')
}

function clearStaleLock() {
  const lock = readJson(lockFilePath)

  if (!lock) {
    fs.rmSync(lockFilePath, { force: true })
    return true
  }

  const lockAgeMs = Date.now() - Date.parse(lock.createdAt ?? '')
  if (!isProcessAlive(lock.pid) || Number.isNaN(lockAgeMs) || lockAgeMs > 10 * 60 * 1000) {
    fs.rmSync(lockFilePath, { force: true })
    return true
  }

  return false
}

async function acquireLock(timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    if (getFreshnessReport().allFresh) {
      return null
    }

    try {
      fs.writeFileSync(lockFilePath, JSON.stringify({
        pid: process.pid,
        createdAt: new Date().toISOString(),
      }, null, 2), { flag: 'wx' })

      return () => {
        const lock = readJson(lockFilePath)
        if (lock?.pid === process.pid) {
          fs.rmSync(lockFilePath, { force: true })
        }
      }
    }
    catch (error) {
      if (error?.code !== 'EEXIST') {
        throw error
      }

      if (clearStaleLock()) {
        continue
      }

      await sleep(250)
    }
  }

  throw new Error('Timed out while waiting for web workspace preparation lock.')
}

function runBuild() {
  return new Promise((resolve, reject) => {
    const child = spawn(npmCommand, ['run', 'build:web-workspaces'], {
      cwd: repoRoot,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    })

    child.on('exit', (code) => {
      if (code === 0) {
        resolve()
        return
      }

      reject(new Error(`npm run build:web-workspaces failed with code ${code ?? 'unknown'}`))
    })
  })
}

async function ensureWithoutBuilding() {
  const freshnessReport = getFreshnessReport()
  const activeWatcher = getActiveWatcherSnapshot()

  if (activeWatcher) {
    if (activeWatcher.failedWorker) {
      throw new Error(formatFailedWatcherMessage(activeWatcher))
    }

    if (watcherSatisfiesWorkspaceFreshness(activeWatcher.status, freshnessReport)) {
      return {
        state: 'watcher-ready',
        freshnessReport,
      }
    }

    await waitForActiveWatcher(activeWatcher.status.watcherPid)
    return {
      state: 'watcher-ready',
      freshnessReport: getFreshnessReport(),
    }
  }

  if (freshnessReport.allFresh) {
    return {
      state: 'fresh-dist',
      freshnessReport,
    }
  }

  return {
    state: 'needs-build',
    freshnessReport,
  }
}

async function main() {
  ensureLogsDirectory()

  const initialState = await ensureWithoutBuilding()
  if (initialState.state === 'watcher-ready') {
    console.log('[web-workspaces] using active watcher readiness with fresh shared outputs')
    return
  }

  if (initialState.state === 'fresh-dist') {
    console.log('[web-workspaces] dist outputs already prepared and fresh')
    return
  }

  const releaseLock = await acquireLock()
  if (!releaseLock) {
    const preparedState = await ensureWithoutBuilding()
    if (preparedState.state === 'needs-build') {
      throw new Error('Shared web workspace outputs were not prepared after waiting for another process.')
    }

    console.log('[web-workspaces] outputs prepared by another process')
    return
  }

  try {
    const stateBeforeBuild = await ensureWithoutBuilding()
    if (stateBeforeBuild.state === 'watcher-ready') {
      console.log('[web-workspaces] using active watcher readiness with fresh shared outputs')
      return
    }

    if (stateBeforeBuild.state === 'fresh-dist') {
      console.log('[web-workspaces] dist outputs already prepared and fresh')
      return
    }

    console.log('[web-workspaces] running build:web-workspaces to prepare fresh dist outputs')
    await runBuild()

    const stateAfterBuild = await ensureWithoutBuilding()
    if (stateAfterBuild.state === 'needs-build') {
      throw new Error('build:web-workspaces completed but shared outputs are still stale or incomplete.')
    }
  }
  finally {
    releaseLock()
  }
}

await main()
