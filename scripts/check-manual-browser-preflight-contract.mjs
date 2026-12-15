#!/usr/bin/env node

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const repoRoot = path.resolve(__dirname, '..')

const requiredFiles = [
  'codex/skills/remodul-manual-clickthrough/SKILL.md',
  'codex/skills/remodul-local-seeded-stack/SKILL.md',
  'codex/skills_routing.md',
  'codex/runbook.md',
  'knowledge/01 Projects/remodul/Runbooks/Manual Browser Clickthrough.md',
]

const requiredTermsForCoreFiles = [
  'browser_profile_locked',
  'browser_client_blocked',
  'browser_smoke_server_unavailable',
  'ERR_BLOCKED_BY_CLIENT',
  'Browser is already in use',
  '--isolated',
  '@playwright/mcp@latest',
  'node:http',
  'HTTP 200 before Browser classification',
]

const fileSpecificRequiredTerms = new Map([
  [
    'knowledge/01 Projects/remodul/Runbooks/Manual Full Order WorkDocumentation Clickthrough.md',
    [
      'browser_profile_locked',
      'browser_client_blocked',
      'browser_smoke_server_unavailable',
      'ERR_BLOCKED_BY_CLIENT',
      'Browser is already in use',
    ],
  ],
])

const failures = []

function assertFileContainsTerms(relativePath, requiredTerms) {
  const absolutePath = path.join(repoRoot, relativePath)
  if (!fs.existsSync(absolutePath)) {
    failures.push(`${relativePath}: missing file`)
    return
  }

  const content = fs.readFileSync(absolutePath, 'utf8')
  for (const term of requiredTerms) {
    if (!content.includes(term)) {
      failures.push(`${relativePath}: missing "${term}"`)
    }
  }
}

for (const relativePath of requiredFiles) {
  assertFileContainsTerms(relativePath, requiredTermsForCoreFiles)
}

for (const [relativePath, requiredTerms] of fileSpecificRequiredTerms) {
  assertFileContainsTerms(relativePath, requiredTerms)
}

if (failures.length > 0) {
  console.error('manual browser preflight contract failed')
  for (const failure of failures) {
    console.error(`- ${failure}`)
  }
  process.exit(1)
}

console.log('manual browser preflight contract passed')
