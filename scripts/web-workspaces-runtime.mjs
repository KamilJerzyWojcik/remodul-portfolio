import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const workerNames = ['design-tokens', 'ui-web']

function toIsoString(now = new Date()) {
  if (typeof now === 'string') {
    return now
  }

  return now.toISOString()
}

function parseTimeOrNull(value) {
  if (typeof value !== 'string' || value.length === 0) {
    return null
  }

  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? null : parsed
}

function createInitialWorkerState() {
  return {
    state: 'starting',
    firstReadyAt: null,
    lastStartedBuildAt: null,
    lastSuccessfulBuildAt: null,
    lastFailedBuildAt: null,
    lastErrorMessage: null,
  }
}

function recomputeGlobalReady(status) {
  status.ready = workerNames.every((workerName) => status.workers[workerName]?.state === 'ready')
}

function touchStatus(status, now = new Date()) {
  status.updatedAt = toIsoString(now)
  recomputeGlobalReady(status)
}

export function createInitialWebWorkspacesStatus({ watcherPid, now = new Date() }) {
  const isoNow = toIsoString(now)

  return {
    ready: false,
    watcherPid,
    startedAt: isoNow,
    updatedAt: isoNow,
    workers: Object.fromEntries(workerNames.map((workerName) => [workerName, createInitialWorkerState()])),
  }
}

export function markWorkerBuildStart(status, workerName, now = new Date()) {
  const workerStatus = status.workers[workerName]
  if (!workerStatus) {
    throw new Error(`Unknown worker: ${workerName}`)
  }

  workerStatus.state = 'building'
  workerStatus.lastStartedBuildAt = toIsoString(now)
  workerStatus.lastErrorMessage = null
  touchStatus(status, now)
}

export function markWorkerBuildSuccess(status, workerName, now = new Date()) {
  const workerStatus = status.workers[workerName]
  if (!workerStatus) {
    throw new Error(`Unknown worker: ${workerName}`)
  }

  const isoNow = toIsoString(now)
  workerStatus.state = 'ready'
  if (!workerStatus.firstReadyAt) {
    workerStatus.firstReadyAt = isoNow
  }
  workerStatus.lastSuccessfulBuildAt = isoNow
  workerStatus.lastErrorMessage = null
  touchStatus(status, now)
}

export function markWorkerBuildFailure(status, workerName, errorMessage = null, now = new Date()) {
  const workerStatus = status.workers[workerName]
  if (!workerStatus) {
    throw new Error(`Unknown worker: ${workerName}`)
  }

  workerStatus.state = 'failed'
  workerStatus.lastFailedBuildAt = toIsoString(now)
  if (typeof errorMessage === 'string' && errorMessage.trim().length > 0) {
    workerStatus.lastErrorMessage = errorMessage.trim()
  }
  touchStatus(status, now)
}

export function markWatcherStopped(status, exitCode, now = new Date()) {
  status.exitCode = exitCode
  status.stoppedAt = toIsoString(now)
  status.ready = false
  status.updatedAt = toIsoString(now)
}

export function getFailedWebWorkspace(status) {
  for (const workerName of workerNames) {
    const workerStatus = status?.workers?.[workerName]
    if (workerStatus?.state !== 'failed') {
      continue
    }

    return {
      name: workerName,
      failedAt: workerStatus.lastFailedBuildAt ?? null,
      message: workerStatus.lastErrorMessage ?? null,
    }
  }

  return null
}

function normalizeWorkerStatus(rawWorker) {
  if (!rawWorker || typeof rawWorker !== 'object') {
    return null
  }

  const state = rawWorker.state
  if (!['starting', 'building', 'ready', 'failed'].includes(state)) {
    return null
  }

  return {
    state,
    firstReadyAt: typeof rawWorker.firstReadyAt === 'string' ? rawWorker.firstReadyAt : null,
    lastStartedBuildAt: typeof rawWorker.lastStartedBuildAt === 'string' ? rawWorker.lastStartedBuildAt : null,
    lastSuccessfulBuildAt: typeof rawWorker.lastSuccessfulBuildAt === 'string' ? rawWorker.lastSuccessfulBuildAt : null,
    lastFailedBuildAt: typeof rawWorker.lastFailedBuildAt === 'string' ? rawWorker.lastFailedBuildAt : null,
    lastErrorMessage: typeof rawWorker.lastErrorMessage === 'string' && rawWorker.lastErrorMessage.trim().length > 0
      ? rawWorker.lastErrorMessage.trim()
      : null,
  }
}

function normalizeStatus(rawStatus) {
  if (!rawStatus || typeof rawStatus !== 'object' || !Number.isInteger(rawStatus.watcherPid) || rawStatus.watcherPid <= 0) {
    return null
  }

  const workers = {}
  for (const workerName of workerNames) {
    const normalizedWorker = normalizeWorkerStatus(rawStatus.workers?.[workerName])
    if (!normalizedWorker) {
      return null
    }
    workers[workerName] = normalizedWorker
  }

  const normalized = {
    ready: false,
    watcherPid: rawStatus.watcherPid,
    startedAt: typeof rawStatus.startedAt === 'string' ? rawStatus.startedAt : null,
    updatedAt: typeof rawStatus.updatedAt === 'string' ? rawStatus.updatedAt : null,
    workers,
  }

  if (typeof rawStatus.stoppedAt === 'string') {
    normalized.stoppedAt = rawStatus.stoppedAt
  }
  if (typeof rawStatus.exitCode === 'number') {
    normalized.exitCode = rawStatus.exitCode
  }

  recomputeGlobalReady(normalized)
  return normalized
}

export function inspectWebWorkspacesStatusFile(statusFilePath) {
  try {
    const rawStatus = JSON.parse(fs.readFileSync(statusFilePath, 'utf8'))
    const status = normalizeStatus(rawStatus)
    if (!status) {
      return null
    }

    return {
      status,
      failedWorker: getFailedWebWorkspace(status),
    }
  }
  catch {
    return null
  }
}

export function readWebWorkspacesStatus(statusFilePath) {
  return inspectWebWorkspacesStatusFile(statusFilePath)?.status ?? null
}

function walkTrackedInputTimes(targetPath, collectedTimes) {
  const stat = fs.statSync(targetPath)
  collectedTimes.push(stat.mtimeMs)

  if (!stat.isDirectory()) {
    return
  }

  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    walkTrackedInputTimes(path.join(targetPath, entry.name), collectedTimes)
  }
}

function evaluateWorkspaceFreshness(definition) {
  const missingRequiredInputs = []
  const missingOutputs = []
  const inputTimes = []
  const outputTimes = []

  for (const inputPath of definition.inputs) {
    if (!fs.existsSync(inputPath)) {
      missingRequiredInputs.push(inputPath)
      continue
    }

    walkTrackedInputTimes(inputPath, inputTimes)
  }

  for (const outputPath of definition.outputs) {
    if (!fs.existsSync(outputPath)) {
      missingOutputs.push(outputPath)
      continue
    }

    outputTimes.push(fs.statSync(outputPath).mtimeMs)
  }

  const latestInputMtimeMs = inputTimes.length > 0 ? Math.max(...inputTimes) : null
  const earliestOutputMtimeMs = outputTimes.length > 0 ? Math.min(...outputTimes) : null
  const isFresh = missingRequiredInputs.length === 0
    && missingOutputs.length === 0
    && latestInputMtimeMs !== null
    && earliestOutputMtimeMs !== null
    && earliestOutputMtimeMs >= latestInputMtimeMs

  return {
    name: definition.name,
    latestInputMtimeMs,
    latestInputAt: latestInputMtimeMs === null ? null : new Date(latestInputMtimeMs).toISOString(),
    earliestOutputMtimeMs,
    earliestOutputAt: earliestOutputMtimeMs === null ? null : new Date(earliestOutputMtimeMs).toISOString(),
    missingRequiredInputs,
    missingOutputs,
    isFresh,
  }
}

export function getWebWorkspaceDefinitions(repoRoot) {
  const designTokensRoot = path.join(repoRoot, 'packages', 'design-tokens')
  const uiWebRoot = path.join(repoRoot, 'packages', 'ui-web')

  return {
    'design-tokens': {
      name: 'design-tokens',
      inputs: [
        path.join(designTokensRoot, 'src'),
        path.join(designTokensRoot, 'tsconfig.build.json'),
        path.join(repoRoot, 'scripts', 'generate-design-tokens-css.mjs'),
      ],
      outputs: [
        path.join(designTokensRoot, 'dist', 'index.js'),
        path.join(designTokensRoot, 'dist', 'index.d.ts'),
        path.join(designTokensRoot, 'dist', 'variables.css'),
      ],
    },
    'ui-web': {
      name: 'ui-web',
      inputs: [
        path.join(uiWebRoot, 'src'),
        path.join(uiWebRoot, 'tsconfig.build.json'),
      ],
      outputs: [
        path.join(uiWebRoot, 'dist', 'index.js'),
        path.join(uiWebRoot, 'dist', 'index.d.ts'),
        path.join(uiWebRoot, 'dist', 'styles.css'),
      ],
    },
  }
}

export function evaluateWebWorkspaceFreshness(repoRoot) {
  const definitions = getWebWorkspaceDefinitions(repoRoot)
  const workspaces = Object.fromEntries(
    Object.entries(definitions).map(([workspaceName, definition]) => [workspaceName, evaluateWorkspaceFreshness(definition)]),
  )

  return {
    allFresh: Object.values(workspaces).every((workspace) => workspace.isFresh),
    workspaces,
  }
}

export function watcherSatisfiesWorkspaceFreshness(status, freshnessReport) {
  return workerNames.every((workerName) => {
    const workerStatus = status?.workers?.[workerName]
    const workspaceFreshness = freshnessReport?.workspaces?.[workerName]
    if (!workerStatus || !workspaceFreshness || workerStatus.state !== 'ready') {
      return false
    }

    const lastSuccessfulBuildMs = parseTimeOrNull(workerStatus.lastSuccessfulBuildAt)
    if (lastSuccessfulBuildMs === null || workspaceFreshness.latestInputMtimeMs === null) {
      return false
    }

    return lastSuccessfulBuildMs >= workspaceFreshness.latestInputMtimeMs
  })
}

function runCli() {
  const [, , command, statusFilePath] = process.argv

  if (command !== 'inspect-status' || !statusFilePath) {
    console.error('Usage: node scripts/web-workspaces-runtime.mjs inspect-status <statusFilePath>')
    process.exit(1)
  }

  const snapshot = inspectWebWorkspacesStatusFile(statusFilePath)
  process.stdout.write(JSON.stringify(snapshot))
}

const currentEntryUrl = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : null
if (currentEntryUrl && import.meta.url === currentEntryUrl) {
  runCli()
}
