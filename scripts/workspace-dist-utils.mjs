import fs from 'node:fs'
import path from 'node:path'

export function ensureCleanDirectory(targetDir) {
  fs.rmSync(targetDir, { recursive: true, force: true })
  fs.mkdirSync(targetDir, { recursive: true })
}

function syncDirectoryContents(sourceDir, targetDir) {
  fs.mkdirSync(targetDir, { recursive: true })

  const sourceEntries = new Map(
    fs.readdirSync(sourceDir, { withFileTypes: true }).map((entry) => [entry.name, entry]),
  )
  const targetEntries = new Map(
    fs.existsSync(targetDir)
      ? fs.readdirSync(targetDir, { withFileTypes: true }).map((entry) => [entry.name, entry])
      : [],
  )

  for (const [entryName, sourceEntry] of sourceEntries) {
    const sourcePath = path.join(sourceDir, entryName)
    const targetPath = path.join(targetDir, entryName)

    if (sourceEntry.isDirectory()) {
      if (targetEntries.get(entryName)?.isFile()) {
        fs.rmSync(targetPath, { force: true })
      }

      syncDirectoryContents(sourcePath, targetPath)
      continue
    }

    if (sourceEntry.isFile()) {
      if (targetEntries.get(entryName)?.isDirectory()) {
        fs.rmSync(targetPath, { recursive: true, force: true })
      }

      fs.copyFileSync(sourcePath, targetPath)
    }
  }

  for (const [entryName] of targetEntries) {
    if (sourceEntries.has(entryName)) {
      continue
    }

    fs.rmSync(path.join(targetDir, entryName), { recursive: true, force: true })
  }
}

export function publishStagedDist({ distDir, stagedDir, backupDir }) {
  if (!fs.existsSync(stagedDir)) {
    throw new Error(`Missing staging dist directory: ${stagedDir}`)
  }

  fs.rmSync(backupDir, { recursive: true, force: true })
  syncDirectoryContents(stagedDir, distDir)
  fs.rmSync(stagedDir, { recursive: true, force: true })
}
