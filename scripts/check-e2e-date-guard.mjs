#!/usr/bin/env node

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ISO_DATE_PATTERN = /\b(?:19|20)\d{2}-\d{2}-\d{2}\b/
const DISPLAY_DATE_PATTERN = /\b\d{2}\.\d{2}\.\d{4}\b/
const ALLOW_MARKER = 'date-guard-allow'

function toPosix(relativePath) {
  return relativePath.replace(/\\/g, '/')
}

function parseArgs(argv) {
  const options = {}
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index]
    if (!token.startsWith('--')) {
      continue
    }

    const key = token.slice(2)
    const next = argv[index + 1]
    if (next && !next.startsWith('--')) {
      options[key] = next
      index += 1
      continue
    }

    options[key] = 'true'
  }

  return options
}

function listFilesRecursively(directoryPath, collected) {
  if (!fs.existsSync(directoryPath)) {
    return
  }

  const entries = fs.readdirSync(directoryPath, { withFileTypes: true })
  for (const entry of entries) {
    const fullPath = path.join(directoryPath, entry.name)
    if (entry.isDirectory()) {
      listFilesRecursively(fullPath, collected)
      continue
    }

    if (entry.isFile() && entry.name.endsWith('.spec.ts')) {
      collected.push(fullPath)
    }
  }
}

function findViolations({ filePath, repoRoot }) {
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/)
  const violations = []
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex]
    if (line.includes(ALLOW_MARKER)) {
      continue
    }

    const rule =
      ISO_DATE_PATTERN.test(line)
        ? 'hardcoded-iso-date'
        : DISPLAY_DATE_PATTERN.test(line)
          ? 'hardcoded-display-date'
          : null

    if (!rule) {
      continue
    }

    violations.push({
      rule,
      filePath: toPosix(path.relative(repoRoot, filePath)),
      line: lineIndex + 1,
      snippet: line.trim(),
    })
  }

  return violations
}

const args = parseArgs(process.argv.slice(2))
const defaultRepoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = path.resolve(args.root ?? defaultRepoRoot)
const e2eRoot = path.join(repoRoot, 'frontend', 'e2e')

const filesToCheck = []
listFilesRecursively(e2eRoot, filesToCheck)
filesToCheck.sort((left, right) => left.localeCompare(right))

const violations = []
for (const filePath of filesToCheck) {
  violations.push(...findViolations({ filePath, repoRoot }))
}

if (violations.length === 0) {
  console.log(`check-e2e-date-guard passed: files=${filesToCheck.length} violations=0`)
  process.exit(0)
}

console.error(`check-e2e-date-guard failed: files=${filesToCheck.length} violations=${violations.length}`)
for (const violation of violations) {
  console.error(`- [${violation.rule}] ${violation.filePath}:${violation.line} :: ${violation.snippet}`)
}
console.error(`Hint: use dynamic helpers (todayIsoDate + offset) or add "${ALLOW_MARKER}" for exceptional static fixtures.`)
process.exit(2)
