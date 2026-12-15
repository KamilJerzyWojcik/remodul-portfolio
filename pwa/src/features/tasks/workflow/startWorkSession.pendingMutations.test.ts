import { describe, expect, test } from 'vitest'
import {
  cloneStartWorkSessionSnapshotV2,
  createEmptyStartWorkSessionSnapshotV2,
  normalizeStartWorkSessionSnapshotV2,
} from './startWorkSession'
import type { PendingMutation, StartWorkSessionSnapshotV2 } from './workflowTypes'

function createPendingMutation(overrides: Partial<PendingMutation> = {}): PendingMutation {
  return {
    mutationId: 'upsert-object-identity-1',
    kind: 'upsert-object-identity',
    payload: { objectId: 'local-object-1', name: 'Skraplacz 4' },
    dependsOn: [],
    syncState: 'queued',
    lastError: null,
    mutationRevision: 1,
    ...overrides,
  }
}

describe('start-work session pending mutations', () => {
  test('empty session starts with an empty pending mutation queue', () => {
    const session = createEmptyStartWorkSessionSnapshotV2()
    expect(session.pendingMutations).toEqual([])
  })

  test('clone deep-copies pending mutations and keeps them independent', () => {
    const mutation = createPendingMutation()
    const session: StartWorkSessionSnapshotV2 = {
      ...createEmptyStartWorkSessionSnapshotV2(),
      pendingMutations: [mutation],
    }

    const cloned = cloneStartWorkSessionSnapshotV2(session)

    expect(cloned.pendingMutations).toEqual([mutation])
    expect(cloned.pendingMutations?.[0]).not.toBe(mutation)
    cloned.pendingMutations?.splice(0, 1)
    expect(session.pendingMutations).toHaveLength(1)
  })

  test('normalize preserves a queued pending mutation', () => {
    const session: StartWorkSessionSnapshotV2 = {
      ...createEmptyStartWorkSessionSnapshotV2(),
      editor: { targetType: 'slot', targetId: 'worksite', phase: 'capture' },
      pendingMutations: [createPendingMutation()],
    }

    const normalized = normalizeStartWorkSessionSnapshotV2(session)

    expect(normalized.editor).toBeNull()
    expect(normalized.pendingMutations).toEqual([createPendingMutation()])
  })

  test('clone of a legacy session without the field keeps it absent', () => {
    const legacy = createEmptyStartWorkSessionSnapshotV2()
    delete (legacy as { pendingMutations?: unknown }).pendingMutations

    const cloned = cloneStartWorkSessionSnapshotV2(legacy)

    expect('pendingMutations' in cloned).toBe(false)
  })
})
