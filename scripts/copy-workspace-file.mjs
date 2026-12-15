import fs from 'node:fs'
import path from 'node:path'

export function copyWorkspaceFile(sourceArg, destinationArg) {
  if (!sourceArg || !destinationArg) {
    throw new Error('Usage: node scripts/copy-workspace-file.mjs <source> <destination>')
  }

  const sourcePath = path.resolve(process.cwd(), sourceArg)
  const destinationPath = path.resolve(process.cwd(), destinationArg)

  fs.mkdirSync(path.dirname(destinationPath), { recursive: true })
  fs.copyFileSync(sourcePath, destinationPath)

  const now = new Date()
  fs.utimesSync(destinationPath, now, now)

  return destinationPath
}

const [sourceArg, destinationArg] = process.argv.slice(2)

if (sourceArg || destinationArg) {
  copyWorkspaceFile(sourceArg, destinationArg)
}
