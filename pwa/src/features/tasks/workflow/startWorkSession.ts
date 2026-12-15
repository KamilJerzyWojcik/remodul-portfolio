import type {
  PendingMutation,
  PhotoStepRequiredSlotId,
  StartWorkEditorDraftCommitCommand,
  StartWorkEditorDraftCommitResult,
  StartWorkEditorState,
  StartWorkEditorTarget,
  StartWorkIntentState,
  StartWorkPhotoEntry,
  StartWorkPhotoTags,
  StartWorkRemotePhotoSeed,
  StartWorkSessionSnapshotV2,
  StartWorkSlotId,
} from './workflowTypes'

function clonePendingMutation(mutation: PendingMutation): PendingMutation {
  return {
    ...mutation,
    dependsOn: [...mutation.dependsOn],
  }
}

function clonePendingMutations(
  pendingMutations: PendingMutation[] | undefined,
): { pendingMutations?: PendingMutation[] } {
  return pendingMutations ? { pendingMutations: pendingMutations.map(clonePendingMutation) } : {}
}

function cloneTags(tags: StartWorkPhotoTags): StartWorkPhotoTags {
  return {
    mainTag: tags.mainTag ? { ...tags.mainTag } : null,
    additionalTags: tags.additionalTags.map((tag) => ({ ...tag })),
  }
}

function cloneEntry(entry: StartWorkPhotoEntry): StartWorkPhotoEntry {
  return {
    ...entry,
    tags: cloneTags(entry.tags),
  }
}

function cloneIntent(intent: StartWorkIntentState | null): StartWorkIntentState | null {
  return intent ? { ...intent } : null
}

function cloneEditor(editor: StartWorkEditorState | null): StartWorkEditorState | null {
  return editor ? { ...editor } : null
}

function getEntryIdForSlot(slotId: PhotoStepRequiredSlotId): string {
  return `slot:${slotId}`
}

function getEntryIdForTarget(target: StartWorkEditorTarget): string {
  return target.targetType === 'slot' ? getEntryIdForSlot(target.targetId) : target.targetId
}

function getSlotIdForTarget(target: StartWorkEditorTarget): StartWorkSlotId {
  return target.targetType === 'slot' ? target.targetId : 'extra'
}

function getKindForTarget(target: StartWorkEditorTarget): StartWorkPhotoEntry['kind'] {
  return target.targetType === 'slot' ? 'required' : 'extra'
}

function bumpSessionVersion(session: StartWorkSessionSnapshotV2): StartWorkSessionSnapshotV2 {
  return {
    ...session,
    sessionVersion: session.sessionVersion + 1,
  }
}

function withEntries(
  session: StartWorkSessionSnapshotV2,
  entries: StartWorkPhotoEntry[],
  editor: StartWorkEditorState | null = session.editor,
): StartWorkSessionSnapshotV2 {
  return bumpSessionVersion({
    ...session,
    entries,
    editor: cloneEditor(editor),
  })
}

function createQueuedIntent(prefix: string): StartWorkIntentState {
  return {
    status: 'queued',
    mutationId: `${prefix}-${crypto.randomUUID()}`,
    lastError: null,
  }
}

function getActiveRemoteMediaId(entry: StartWorkPhotoEntry): string | null {
  if (entry.syncAction === 'replace') {
    return entry.replaceTargetMediaId
  }

  return entry.remoteMediaId
}

function areSameTags(left: StartWorkPhotoTags, right: StartWorkPhotoTags): boolean {
  if (left.mainTag?.kind !== right.mainTag?.kind || left.mainTag?.value !== right.mainTag?.value) {
    return false
  }

  if (left.additionalTags.length !== right.additionalTags.length) {
    return false
  }

  return left.additionalTags.every((tag, index) => {
    const other = right.additionalTags[index]
    return tag.kind === other?.kind && tag.value === other?.value
  })
}

function createEntryFromRemoteSeed(
  target: StartWorkEditorTarget,
  tags: StartWorkPhotoTags,
  remoteSeed: StartWorkRemotePhotoSeed,
): StartWorkPhotoEntry {
  return {
    entryId: getEntryIdForTarget(target),
    kind: getKindForTarget(target),
    slotId: getSlotIdForTarget(target),
    clientMediaId: remoteSeed.clientMediaId ?? `start-work-${remoteSeed.slotId}-${crypto.randomUUID()}`,
    remoteMediaId: remoteSeed.mediaId,
    replaceTargetMediaId: null,
    blobKey: null,
    tags: cloneTags(tags),
    syncAction: 'retag',
    syncState: 'local_ready',
    entryRevision: 1,
    lastError: null,
  }
}

function withCommittedEntries(
  session: StartWorkSessionSnapshotV2,
  entries: StartWorkPhotoEntry[],
  workflowStarted: boolean,
): StartWorkSessionSnapshotV2 {
  return bumpSessionVersion({
    ...session,
    entries,
    editor: null,
    startIntent: workflowStarted
      ? session.startIntent
      : (session.startIntent ?? createQueuedIntent('before-start')),
  })
}

export function createEmptyStartWorkSessionSnapshotV2(): StartWorkSessionSnapshotV2 {
  return {
    version: 2,
    startIntent: null,
    submitIntent: null,
    entries: [],
    editor: null,
    sessionVersion: 0,
    pendingMutations: [],
  }
}

export function cloneStartWorkSessionSnapshotV2(session: StartWorkSessionSnapshotV2): StartWorkSessionSnapshotV2 {
  return {
    version: 2,
    startIntent: cloneIntent(session.startIntent),
    submitIntent: cloneIntent(session.submitIntent),
    entries: session.entries.map(cloneEntry),
    editor: cloneEditor(session.editor),
    sessionVersion: session.sessionVersion,
    ...clonePendingMutations(session.pendingMutations),
  }
}

export function normalizeStartWorkSessionSnapshotV2(session: StartWorkSessionSnapshotV2): StartWorkSessionSnapshotV2 {
  const cloned = cloneStartWorkSessionSnapshotV2(session)
  if (!cloned.editor) {
    return cloned
  }

  return {
    ...cloned,
    editor: null,
    sessionVersion: cloned.sessionVersion + 1,
  }
}

export function isStartWorkSessionSnapshotV2(value: unknown): value is StartWorkSessionSnapshotV2 {
  if (!value || typeof value !== 'object') {
    return false
  }

  return (value as { version?: unknown }).version === 2
}

export function commitStartWorkEditorDraft(
  session: StartWorkSessionSnapshotV2,
  command: StartWorkEditorDraftCommitCommand,
): StartWorkEditorDraftCommitResult {
  const nextSession = normalizeStartWorkSessionSnapshotV2(session)
  const entryId = getEntryIdForTarget(command.target)
  const entryIndex = nextSession.entries.findIndex((entry) => entry.entryId === entryId)
  const existingEntry = entryIndex >= 0 ? nextSession.entries[entryIndex] : null
  const baselineTags = existingEntry?.tags ?? command.remoteSeed?.tags ?? { mainTag: null, additionalTags: [] }
  const tagsChanged = !areSameTags(baselineTags, command.tags)

  if (!command.file && !tagsChanged) {
    return {
      didCommit: false,
      replacedBlobKey: null,
      session: nextSession,
    }
  }

  if (!command.file && !existingEntry && !command.remoteSeed) {
    return {
      didCommit: false,
      replacedBlobKey: null,
      session: nextSession,
    }
  }

  const entries = [...nextSession.entries]
  let replacedBlobKey: string | null = null

  if (command.file) {
    const activeRemoteMediaId = existingEntry
      ? getActiveRemoteMediaId(existingEntry)
      : (command.remoteSeed?.mediaId ?? null)
    const nextEntry: StartWorkPhotoEntry = {
      entryId,
      kind: getKindForTarget(command.target),
      slotId: getSlotIdForTarget(command.target),
      clientMediaId: command.file.clientMediaId,
      remoteMediaId: activeRemoteMediaId,
      replaceTargetMediaId: activeRemoteMediaId,
      blobKey: command.file.blobKey,
      tags: cloneTags(command.tags),
      syncAction: activeRemoteMediaId ? 'replace' : 'create',
      syncState: 'local_ready',
      entryRevision: (existingEntry?.entryRevision ?? 0) + 1,
      lastError: null,
    }

    replacedBlobKey = existingEntry?.blobKey ?? null
    if (entryIndex >= 0) {
      entries[entryIndex] = nextEntry
    } else {
      entries.push(nextEntry)
    }

    return {
      didCommit: true,
      replacedBlobKey,
      session: withCommittedEntries(nextSession, entries, command.workflowStarted),
    }
  }

  if (existingEntry) {
    const nextSyncAction = existingEntry.syncAction ?? (getActiveRemoteMediaId(existingEntry) ? 'retag' : null)
    entries[entryIndex] = {
      ...cloneEntry(existingEntry),
      tags: cloneTags(command.tags),
      syncAction: nextSyncAction,
      syncState: nextSyncAction ? 'local_ready' : existingEntry.syncState,
      entryRevision: existingEntry.entryRevision + 1,
      lastError: null,
    }
  } else if (command.remoteSeed) {
    entries.push(createEntryFromRemoteSeed(command.target, command.tags, command.remoteSeed))
  }

  return {
    didCommit: true,
    replacedBlobKey: null,
    session: withCommittedEntries(nextSession, entries, command.workflowStarted),
  }
}

export function queueStartWorkSubmit(
  session: StartWorkSessionSnapshotV2,
  mutationPrefix = 'before-submit',
  options: { workflowAttemptNumberAtQueue?: number | null } = {},
): StartWorkSessionSnapshotV2 {
  const nextSession = cloneStartWorkSessionSnapshotV2(session)

  return bumpSessionVersion({
    ...nextSession,
    submitIntent: nextSession.submitIntent
      ? {
          ...nextSession.submitIntent,
          status: 'queued',
          lastError: null,
        }
      : {
          ...createQueuedIntent(mutationPrefix),
          workflowAttemptNumberAtQueue: options.workflowAttemptNumberAtQueue ?? null,
        },
  })
}

export function retryStartWorkEntry(session: StartWorkSessionSnapshotV2, entryId: string): StartWorkSessionSnapshotV2 {
  const entry = session.entries.find((current) => current.entryId === entryId)
  if (!entry) {
    return cloneStartWorkSessionSnapshotV2(session)
  }

  return withEntries(
    cloneStartWorkSessionSnapshotV2(session),
    session.entries.map((current) => (
      current.entryId === entryId
        ? {
            ...cloneEntry(current),
            syncState: 'local_ready',
            lastError: null,
            entryRevision: current.entryRevision + 1,
          }
        : cloneEntry(current)
    )),
  )
}
