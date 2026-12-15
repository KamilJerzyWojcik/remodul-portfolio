import fs from 'node:fs'
import path from 'node:path'

const targetArg = process.argv[2]

if (!targetArg) {
  throw new Error('Usage: node scripts/clean-workspace-dist.mjs <relative-path>')
}

const targetPath = path.resolve(process.cwd(), targetArg)
fs.rmSync(targetPath, { recursive: true, force: true })
