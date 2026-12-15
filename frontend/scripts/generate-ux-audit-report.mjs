import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const roles = ['admin', 'client', 'contractor']
const themes = ['light', 'dark']
const languages = ['pl', 'en']
const viewports = {
  desktop: { width: 1440, minHeight: 900 },
  mobile: { width: 390, minHeight: 844 },
}

const thisDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(thisDir, '..', '..')
const screenshotRoot = path.join(repoRoot, 'output', 'playwright', 'ux-screenshots', 'latest')
const reportRoot = path.join(repoRoot, 'output', 'playwright', 'ux-audit')
const markdownReportPath = path.join(reportRoot, 'latest.md')
const jsonReportPath = path.join(reportRoot, 'latest.json')
const minPngSizeBytes = 5_000

function toPosixPath(value) {
  return value.split(path.sep).join('/')
}

function parsePngSize(buffer) {
  const signature = '89504e470d0a1a0a'
  if (buffer.length < 24) {
    throw new Error('File is too small to be a valid PNG.')
  }

  if (buffer.subarray(0, 8).toString('hex') !== signature) {
    throw new Error('Invalid PNG signature.')
  }

  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  }
}

function expectedEntries() {
  const entries = []

  for (const role of roles) {
    for (const theme of themes) {
      for (const language of languages) {
        for (const viewport of Object.keys(viewports)) {
          entries.push({ role, theme, language, viewport })
        }
      }
    }
  }

  return entries
}

async function inspectScreenshot(entry) {
  const expectedViewport = viewports[entry.viewport]
  const absolutePath = path.join(screenshotRoot, entry.role, entry.theme, entry.language, `${entry.viewport}.png`)
  const issues = []
  let fileSizeBytes = 0
  let imageWidth = 0
  let imageHeight = 0

  try {
    const fileInfo = await stat(absolutePath)
    fileSizeBytes = fileInfo.size

    if (fileSizeBytes < minPngSizeBytes) {
      issues.push(`File too small (${fileSizeBytes} B).`)
    }

    const bytes = await readFile(absolutePath)
    const size = parsePngSize(bytes)
    imageWidth = size.width
    imageHeight = size.height

    if (imageWidth !== expectedViewport.width) {
      issues.push(`Invalid width ${imageWidth}px, expected ${expectedViewport.width}px.`)
    }

    if (imageHeight < expectedViewport.minHeight) {
      issues.push(`Invalid height ${imageHeight}px, expected at least ${expectedViewport.minHeight}px.`)
    }
  }
  catch {
    issues.push('Missing screenshot file.')
  }

  const status = issues.length === 0 ? 'PASS' : 'FAIL'
  return {
    ...entry,
    status,
    issues,
    absolutePath,
    fileSizeBytes,
    imageWidth,
    imageHeight,
  }
}

function buildMarkdownReport(summary) {
  const lines = []

  lines.push('# UI/UX Screenshot Audit Report')
  lines.push('')
  lines.push(`Generated at: ${summary.generatedAt}`)
  lines.push(`Screenshot root: \`${toPosixPath(path.relative(repoRoot, screenshotRoot))}\``)
  lines.push('')
  lines.push('## Summary')
  lines.push('')
  lines.push(`- Expected screenshots: ${summary.expected}`)
  lines.push(`- Generated screenshots: ${summary.generated}`)
  lines.push(`- Passed checks: ${summary.passed}`)
  lines.push(`- Failed checks: ${summary.failed}`)
  lines.push('')
  lines.push('## Automated Audit Matrix')
  lines.push('')
  lines.push('| Role | Theme | Lang | Viewport | Status | Notes | Artifact |')
  lines.push('| --- | --- | --- | --- | --- | --- | --- |')

  for (const result of summary.results) {
    const notes = result.issues.length === 0 ? 'Automated checks passed.' : result.issues.join(' ')
    const artifact = result.status === 'PASS'
      ? `[open](${toPosixPath(path.relative(reportRoot, result.absolutePath))})`
      : '-'

    lines.push(`| ${result.role} | ${result.theme} | ${result.language} | ${result.viewport} | ${result.status} | ${notes} | ${artifact} |`)
  }

  lines.push('')
  lines.push('## Manual UI/UX Checklist')
  lines.push('')
  lines.push('- Verify hierarchy and spacing are consistent between cards/tables/forms.')
  lines.push('- Verify primary CTA is clear and secondary actions are visually subordinate.')
  lines.push('- Verify mobile screenshots are readable without overlapping controls.')
  lines.push('- Verify dark mode contrast remains readable for labels, values, and status badges.')
  lines.push('- Verify PL/EN variants do not break layout (wrapping, clipping, overflow).')
  lines.push('')

  return `${lines.join('\n')}\n`
}

async function main() {
  const generatedAt = new Date().toISOString()
  const results = []

  for (const entry of expectedEntries()) {
    results.push(await inspectScreenshot(entry))
  }

  const expected = results.length
  const passed = results.filter((x) => x.status === 'PASS').length
  const failed = expected - passed
  const generated = results.filter((x) => x.fileSizeBytes > 0).length
  const summary = { generatedAt, expected, generated, passed, failed, results }

  await mkdir(reportRoot, { recursive: true })
  await writeFile(markdownReportPath, buildMarkdownReport(summary), 'utf8')
  await writeFile(jsonReportPath, JSON.stringify(summary, null, 2), 'utf8')

  if (failed > 0) {
    console.error(`UI/UX screenshot audit failed: ${failed} checks did not pass.`)
    process.exit(1)
  }

  console.log(`UI/UX screenshot audit passed: ${passed}/${expected} checks.`)
  console.log(`Markdown report: ${markdownReportPath}`)
  console.log(`JSON report: ${jsonReportPath}`)
}

await main()
