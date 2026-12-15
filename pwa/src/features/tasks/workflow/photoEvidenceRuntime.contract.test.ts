import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'
import { resolvePhotoEvidenceRuntimeDefinition } from './photoEvidence/photoEvidenceRuntimeDefinition'
import type { PwaTaskWorkflow } from './workflowTypes'

function readWorkflowSource(relativePath: string): string {
  return readFileSync(resolve(process.cwd(), 'src/features/tasks/workflow', relativePath), 'utf8')
}

describe('photo evidence runtime module boundary', () => {
  test('keeps the shared before/after runtime in a neutral photoEvidence core', () => {
    const runtimePath = resolve(process.cwd(), 'src/features/tasks/workflow/photoEvidence/photoEvidenceRuntime.ts')

    expect(existsSync(runtimePath)).toBe(true)

    const runtimeSource = readWorkflowSource('./photoEvidence/photoEvidenceRuntime.ts')
    expect(runtimeSource).toContain('export class PhotoEvidenceRuntime')
    expect(runtimeSource).toContain('PhotoEvidenceRuntimeState')
    expect(runtimeSource).toContain('private readonly scopeKey')
    expect(runtimeSource).toContain('startWorkOfflineStore.readSnapshot(this.scopeKey)')
    expect(runtimeSource).toContain('startWorkOfflineStore.writeSnapshot(this.scopeKey')
    expect(runtimeSource).not.toContain('startWorkOfflineStore.readSnapshot(this.ownerKey')
    expect(runtimeSource).not.toContain('startWorkOfflineStore.writeSnapshot(this.ownerKey')
    expect(runtimeSource).toContain("from './photoEvidenceRuntimeDefinition'")
    expect(runtimeSource).not.toMatch(/export\s+class\s+StartWorkRuntime/)
    expect(runtimeSource).not.toMatch(/type\s+StartWorkRuntime(?:State|Config|Environment)/)
    expect(runtimeSource).not.toContain('PhotoStepRuntimeDefinition')
  })

  test('leaves startWorkRuntime as a small compatibility adapter', () => {
    const adapterSource = readWorkflowSource('./startWorkRuntime.ts')
    const adapterLines = adapterSource.split(/\r?\n/)

    expect(adapterLines.length).toBeLessThan(120)
    expect(adapterSource).not.toMatch(/class\s+StartWorkRuntime/)
  })

  test('does not treat the same rejected after attempt as a completed correction submit', () => {
    const definition = resolvePhotoEvidenceRuntimeDefinition('after')

    expect(definition.hasSubmittedState({
      latestAfterAttempt: {
        attemptNumber: 1,
        status: 'rejected',
        submittedAt: '2026-04-22T10:00:00.000Z',
        decidedAt: '2026-04-22T10:05:00.000Z',
        decidedByRole: 'Partner',
        decisionNote: 'Popraw szersze ujecie lokalu',
        photos: [],
      },
      afterPartnerConfirmation: {
        status: 'rejected',
        sentAt: '2026-04-22T10:00:00.000Z',
        confirmedAt: '2026-04-22T10:05:00.000Z',
        decisionNote: 'Popraw szersze ujecie lokalu',
      },
    } as unknown as PwaTaskWorkflow, {
      lastError: null,
      mutationId: 'after-submit-correction',
      status: 'queued',
      workflowAttemptNumberAtQueue: 1,
    })).toBe(false)
  })

  test('clears an after submit intent once backend shows a newer rejected attempt', () => {
    const definition = resolvePhotoEvidenceRuntimeDefinition('after')

    expect(definition.hasSubmittedState({
      latestAfterAttempt: {
        attemptNumber: 2,
        status: 'rejected',
        submittedAt: '2026-04-22T10:10:00.000Z',
        decidedAt: '2026-04-22T10:15:00.000Z',
        decidedByRole: 'Partner',
        decisionNote: 'Popraw jeszcze raz',
        photos: [],
      },
      afterPartnerConfirmation: {
        status: 'rejected',
        sentAt: '2026-04-22T10:10:00.000Z',
        confirmedAt: '2026-04-22T10:15:00.000Z',
        decisionNote: 'Popraw jeszcze raz',
      },
    } as unknown as PwaTaskWorkflow, {
      lastError: null,
      mutationId: 'after-submit-correction',
      status: 'queued',
      workflowAttemptNumberAtQueue: 1,
    })).toBe(true)
  })
})
