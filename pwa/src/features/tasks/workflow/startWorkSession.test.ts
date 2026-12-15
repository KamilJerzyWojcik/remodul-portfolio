import { describe, expect, test } from 'vitest'
import {
  commitStartWorkEditorDraft,
  createEmptyStartWorkSessionSnapshotV2,
  normalizeStartWorkSessionSnapshotV2,
  queueStartWorkSubmit,
} from './startWorkSession'
import * as startWorkSessionModule from './startWorkSession'
import type {
  StartWorkPhotoEntry,
  StartWorkPhotoTags,
  StartWorkRemotePhotoSeed,
  StartWorkSessionSnapshotV2,
} from './workflowTypes'

const WORKSITE_TAGS: StartWorkPhotoTags = {
  mainTag: { kind: 'preset', value: 'stan-ogolny' },
  additionalTags: [],
}

const RETAGGED_TAGS: StartWorkPhotoTags = {
  mainTag: { kind: 'preset', value: 'punkt-demontazu' },
  additionalTags: [{ kind: 'custom', value: 'ryzyko' }],
}

function createSyncedRequiredEntry(overrides: Partial<StartWorkPhotoEntry> = {}): StartWorkPhotoEntry {
  return {
    entryId: 'slot:worksite',
    kind: 'required',
    slotId: 'worksite',
    clientMediaId: 'start-work-worksite-synced-1',
    remoteMediaId: 'media-old-1',
    replaceTargetMediaId: null,
    blobKey: null,
    tags: WORKSITE_TAGS,
    syncAction: null,
    syncState: 'synced',
    entryRevision: 1,
    lastError: null,
    ...overrides,
  }
}

function createRemoteSeed(overrides: Partial<StartWorkRemotePhotoSeed> = {}): StartWorkRemotePhotoSeed {
  return {
    entryId: 'slot:worksite',
    kind: 'required',
    slotId: 'worksite',
    mediaId: 'media-old-1',
    clientMediaId: 'start-work-worksite-seeded',
    contentType: 'image/jpeg',
    previewUrl: '/preview/worksite',
    tags: WORKSITE_TAGS,
    ...overrides,
  }
}

function createSnapshot(
  entries: StartWorkPhotoEntry[],
  overrides: Partial<StartWorkSessionSnapshotV2> = {},
): StartWorkSessionSnapshotV2 {
  return {
    ...createEmptyStartWorkSessionSnapshotV2(),
    entries,
    ...overrides,
  }
}

describe('startWorkSession', () => {
  test('does not expose legacy durable editor mutation commands', () => {
    expect(startWorkSessionModule).not.toHaveProperty('openStartWorkSlotEditor')
    expect(startWorkSessionModule).not.toHaveProperty('openStartWorkExtraEditor')
    expect(startWorkSessionModule).not.toHaveProperty('attachStartWorkEditorFile')
    expect(startWorkSessionModule).not.toHaveProperty('setStartWorkEditorTags')
    expect(startWorkSessionModule).not.toHaveProperty('confirmStartWorkEditor')
  })

  test('commits a new required photo only from the confirmed editor draft', () => {
    const result = commitStartWorkEditorDraft(createEmptyStartWorkSessionSnapshotV2(), {
      target: { targetType: 'slot', targetId: 'worksite' },
      tags: WORKSITE_TAGS,
      file: {
        blobKey: 'blob-worksite-1',
        clientMediaId: 'start-work-worksite-local-1',
      },
      remoteSeed: null,
      workflowStarted: false,
    })

    expect(result.didCommit).toBe(true)
    expect(result.replacedBlobKey).toBeNull()
    expect(result.session.editor).toBeNull()
    expect(result.session.startIntent).toEqual(
      expect.objectContaining({
        status: 'queued',
        lastError: null,
      }),
    )
    expect(result.session.entries).toEqual([
      expect.objectContaining({
        entryId: 'slot:worksite',
        kind: 'required',
        slotId: 'worksite',
        clientMediaId: 'start-work-worksite-local-1',
        remoteMediaId: null,
        replaceTargetMediaId: null,
        blobKey: 'blob-worksite-1',
        tags: WORKSITE_TAGS,
        syncAction: 'create',
        syncState: 'local_ready',
        entryRevision: 1,
      }),
    ])
  })

  test('returns a no-op when an existing remote photo is confirmed without changes', () => {
    const session = createEmptyStartWorkSessionSnapshotV2()

    const result = commitStartWorkEditorDraft(session, {
      target: { targetType: 'slot', targetId: 'worksite' },
      tags: WORKSITE_TAGS,
      file: null,
      remoteSeed: createRemoteSeed(),
      workflowStarted: true,
    })

    expect(result.didCommit).toBe(false)
    expect(result.replacedBlobKey).toBeNull()
    expect(result.session).toEqual(session)
  })

  test('replaces an existing remote photo only when confirm supplies a new file', () => {
    const session = createEmptyStartWorkSessionSnapshotV2()
    const result = commitStartWorkEditorDraft(session, {
      target: { targetType: 'slot', targetId: 'worksite' },
      tags: WORKSITE_TAGS,
      file: {
        blobKey: 'blob-worksite-2',
        clientMediaId: 'start-work-worksite-local-2',
      },
      remoteSeed: createRemoteSeed(),
      workflowStarted: true,
    })

    expect(session.entries).toHaveLength(0)
    expect(result.didCommit).toBe(true)
    expect(result.replacedBlobKey).toBeNull()
    expect(result.session.startIntent).toBeNull()
    expect(result.session.entries).toEqual([
      expect.objectContaining({
        entryId: 'slot:worksite',
        clientMediaId: 'start-work-worksite-local-2',
        remoteMediaId: 'media-old-1',
        replaceTargetMediaId: 'media-old-1',
        blobKey: 'blob-worksite-2',
        syncAction: 'replace',
        syncState: 'local_ready',
      }),
    ])
  })

  test('retags an existing remote photo without blob metadata', () => {
    const result = commitStartWorkEditorDraft(createEmptyStartWorkSessionSnapshotV2(), {
      target: { targetType: 'slot', targetId: 'worksite' },
      tags: RETAGGED_TAGS,
      file: null,
      remoteSeed: createRemoteSeed(),
      workflowStarted: true,
    })

    expect(result.didCommit).toBe(true)
    expect(result.replacedBlobKey).toBeNull()
    expect(result.session.entries).toEqual([
      expect.objectContaining({
        entryId: 'slot:worksite',
        clientMediaId: 'start-work-worksite-seeded',
        remoteMediaId: 'media-old-1',
        replaceTargetMediaId: null,
        blobKey: null,
        tags: RETAGGED_TAGS,
        syncAction: 'retag',
        syncState: 'local_ready',
      }),
    ])
  })

  test('updates tags on an unsynced local photo without changing its sync action', () => {
    const session = createSnapshot([
      createSyncedRequiredEntry({
        remoteMediaId: null,
        blobKey: 'blob-worksite-1',
        syncAction: 'create',
        syncState: 'local_ready',
      }),
    ])

    const result = commitStartWorkEditorDraft(session, {
      target: { targetType: 'slot', targetId: 'worksite' },
      tags: RETAGGED_TAGS,
      file: null,
      remoteSeed: null,
      workflowStarted: false,
    })

    expect(result.didCommit).toBe(true)
    expect(result.session.entries[0]).toEqual(
      expect.objectContaining({
        blobKey: 'blob-worksite-1',
        tags: RETAGGED_TAGS,
        syncAction: 'create',
        syncState: 'local_ready',
        entryRevision: 2,
      }),
    )
  })

  test('normalizes legacy editor state without discarding committed entries', () => {
    const session = createSnapshot(
      [createSyncedRequiredEntry()],
      {
        editor: {
          targetType: 'slot',
          targetId: 'worksite',
          phase: 'review',
        },
      },
    )

    const normalized = normalizeStartWorkSessionSnapshotV2(session)

    expect(normalized.editor).toBeNull()
    expect(normalized.entries).toEqual(session.entries)
  })

  test('queues submit without introducing draft or resume state', () => {
    const queued = queueStartWorkSubmit(createSnapshot([
      createSyncedRequiredEntry({ entryId: 'slot:worksite', slotId: 'worksite' }),
      createSyncedRequiredEntry({ entryId: 'slot:main-element', slotId: 'main-element' }),
      createSyncedRequiredEntry({ entryId: 'slot:surroundings', slotId: 'surroundings' }),
    ]))

    expect(queued.submitIntent).toEqual(
      expect.objectContaining({
        status: 'queued',
      }),
    )
    expect((queued as Record<string, unknown>).draft).toBeUndefined()
    expect((queued as Record<string, unknown>).resumeTarget).toBeUndefined()
  })
})
