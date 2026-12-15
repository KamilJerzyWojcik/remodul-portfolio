import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'
import {
  createInitialWebWorkspacesStatus,
  markWatcherStopped,
  markWorkerBuildFailure,
  markWorkerBuildStart,
  markWorkerBuildSuccess,
  workerNames,
} from './web-workspaces-runtime.mjs'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(scriptDir, '..')
const logsDir = path.join(repoRoot, 'logs')
const statusFilePath = path.join(logsDir, 'web-workspaces-status.json')
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm'

function ensureLogsDirectory() {
  fs.mkdirSync(logsDir, { recursive: true })
}
const status = createInitialWebWorkspacesStatus({ watcherPid: process.pid })
const awaitingFailureMessage = Object.fromEntries(workerNames.map((workerName) => [workerName, false]))

function writeStatus() {
  const tempStatusFilePath = `${statusFilePath}.tmp`
  if (process.platform === 'win32') {
    fs.writeFileSync(statusFilePath, JSON.stringify(status, null, 2))
    return
  }

  fs.writeFileSync(tempStatusFilePath, JSON.stringify(status, null, 2))
  fs.rmSync(statusFilePath, { force: true })
  fs.renameSync(tempStatusFilePath, statusFilePath)
}

function removeStatusFile() {
  fs.rmSync(statusFilePath, { force: true })
}

function handleWorkerLine(workerName, line) {
  const trimmedLine = line.trim()

  if (trimmedLine.includes('build start')) {
    awaitingFailureMessage[workerName] = false
    markWorkerBuildStart(status, workerName)
  }
  else if (trimmedLine.includes('build complete')) {
    awaitingFailureMessage[workerName] = false
    markWorkerBuildSuccess(status, workerName)
  }
  else if (trimmedLine.includes('build failed')) {
    awaitingFailureMessage[workerName] = true
    markWorkerBuildFailure(status, workerName)
  }
  else if (awaitingFailureMessage[workerName] && trimmedLine.length > 0) {
    awaitingFailureMessage[workerName] = false
    markWorkerBuildFailure(status, workerName, trimmedLine)
  }

  writeStatus()
}

function pipeStream(prefix, workerName, stream) {
  if (!stream) {
    return
  }

  const lineReader = readline.createInterface({ input: stream })
  lineReader.on('line', (line) => {
    handleWorkerLine(workerName, line)
    console.log(`[${prefix}] ${line}`)
  })
}

const workers = [
  {
    name: 'design-tokens',
    child: spawn(npmCommand, ['run', 'watch', '--workspace', '@remodul/design-tokens'], {
      cwd: repoRoot,
      stdio: ['inherit', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
    }),
  },
  {
    name: 'ui-web',
    child: spawn(npmCommand, ['run', 'watch', '--workspace', '@remodul/ui-web'], {
      cwd: repoRoot,
      stdio: ['inherit', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
    }),
  },
]

let shuttingDown = false

function updateStoppedState(exitCode) {
  markWatcherStopped(status, exitCode)
  writeStatus()
}

function killTreeHard(child) {
  if (process.platform === 'win32') {
    const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
      stdio: 'ignore',
      shell: false,
    })

    return new Promise((resolve) => {
      killer.once('exit', resolve)
    })
  }

  child.kill('SIGKILL')
  return Promise.resolve()
}

function requestShutdown(child) {
  if (child.exitCode !== null || child.killed) {
    return Promise.resolve()
  }

  child.kill('SIGTERM')

  return new Promise((resolve) => {
    let settled = false

    const finish = async () => {
      if (settled) {
        return
      }

      settled = true
      resolve()
    }

    child.once('exit', () => {
      void finish()
    })

    setTimeout(async () => {
      if (child.exitCode === null) {
        await killTreeHard(child)
      }

      void finish()
    }, 1500)
  })
}

async function shutdown(exitCode = 0) {
  if (shuttingDown) {
    return
  }

  shuttingDown = true
  updateStoppedState(exitCode)
  await Promise.all(workers.map((worker) => requestShutdown(worker.child)))
  removeStatusFile()
  process.exit(exitCode)
}

ensureLogsDirectory()
removeStatusFile()
writeStatus()

for (const worker of workers) {
  pipeStream(worker.name, worker.name, worker.child.stdout)
  pipeStream(`${worker.name}:err`, worker.name, worker.child.stderr)
  worker.child.on('exit', (code) => {
    awaitingFailureMessage[worker.name] = false
    markWorkerBuildFailure(status, worker.name, `Worker process exited with code ${code ?? 'unknown'}`)
    writeStatus()

    if (shuttingDown) {
      return
    }

    console.error(`[${worker.name}] exited with code ${code ?? 'unknown'}`)
    void shutdown(code ?? 1)
  })
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    void shutdown(0)
  })
}

console.log('[web-workspaces] watching design-tokens and ui-web...')
