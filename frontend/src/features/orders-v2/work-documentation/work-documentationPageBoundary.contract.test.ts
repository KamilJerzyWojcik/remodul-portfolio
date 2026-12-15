import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'

function readOrdersV2Source(relativePath: string): string {
  return readFileSync(resolve(process.cwd(), 'src/features/orders-v2', relativePath), 'utf8')
}

describe('orders v2 workDocumentation page module boundary', () => {
  test('keeps reusable workDocumentation evidence components outside the page file', () => {
    const pageSource = readOrdersV2Source('OrdersV2WorkDocumentationPage.tsx')
    const pageLines = pageSource.split(/\r?\n/)

    expect(pageLines.length).toBeLessThan(900)
    expect(pageSource).not.toMatch(/function\s+WorkDocumentationPhotoCard/)
    expect(pageSource).not.toMatch(/function\s+AttemptsTimeline/)
    expect(pageSource).not.toMatch(/function\s+DraftSection/)
    expect(existsSync(resolve(process.cwd(), 'src/features/orders-v2/work-documentation/components/WorkDocumentationPhotoCard.tsx'))).toBe(true)
    expect(existsSync(resolve(process.cwd(), 'src/features/orders-v2/work-documentation/components/WorkDocumentationEvidenceSections.tsx'))).toBe(true)
  })

  test('keeps coordinator evidence decisions in a workDocumentation hook', () => {
    const pageSource = readOrdersV2Source('OrdersV2WorkDocumentationPage.tsx')

    expect(existsSync(resolve(process.cwd(), 'src/features/orders-v2/work-documentation/useCoordinatorEvidenceDecision.ts'))).toBe(true)
    expect(pageSource).toContain('useCoordinatorEvidenceDecision')
    expect(pageSource).not.toMatch(/function\s+handleConfirmBefore/)
    expect(pageSource).not.toMatch(/function\s+handleRejectBefore/)
    expect(pageSource).not.toMatch(/function\s+handleConfirmAfter/)
    expect(pageSource).not.toMatch(/function\s+handleRejectAfter/)
    expect(pageSource).not.toContain('decideOrderV2ForemanBeforeDecision')
    expect(pageSource).not.toContain('decideOrderV2ForemanAfterDecision')
  })
})
