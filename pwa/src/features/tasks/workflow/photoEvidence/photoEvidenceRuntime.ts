import { ApiError, isAbortError, isSessionLossApiError } from '../../../../shared/api/apiClient'
import {
  completeForemanMediaReplacement,
  completeForemanMediaUpload,
  getForemanWorkflow,
  initForemanMedia,
  startBeforeWorkflow,
  updateForemanMediaTags,
  uploadForemanMediaContent,
} from '../workflowApi'
import {
  commitStartWorkEditorDraft,
  createEmptyStartWorkSessionSnapshotV2,
  normalizeStartWorkSessionSnapshotV2,
  queueStartWorkSubmit,
  retryStartWorkEntry,
} from '../startWorkSession'
import { startWorkOfflineStore } from '../workflowOfflineStore'
import {
  createPhotoEvidenceRuntimeState,
  resolvePhotoEvidenceRuntimeDefinition,
} from './photoEvidenceRuntimeDefinition'
import type {
  PhotoEvidenceRuntimeConfig,
  PhotoEvidenceRuntimeCopy,
  PhotoEvidenceRuntimeDefinition,
  PhotoEvidenceRuntimeEnvironment,
  PhotoEvidenceRuntimeState,
} from './photoEvidenceRuntimeDefinition'
import type {
  AfterWorkRequiredSlotId,
  PwaTaskWorkflow,
  StartWorkEditorDraftSaveCommand,
  StartWorkEditorTarget,
  StartWorkPhotoEntry,
  StartWorkRequiredSlotId,
  StartWorkSessionSnapshotV2,
} from '../workflowTypes'

export type {
  PhotoEvidenceRuntimeCopy,
  PhotoEvidenceFlowId,
  PhotoEvidenceRuntimeConfig,
  PhotoEvidenceRuntimeEnvironment,
  PhotoEvidenceRuntimeState,
} from './photoEvidenceRuntimeDefinition'
export { buildPhotoEvidenceRuntimeCopy } from './photoEvidenceRuntimeDefinition'

type Listener = () => void

const runtimeRegistry = new Map<string, PhotoEvidenceRuntime>()
const restoreRetryDelaysMs = [250, 1000, 3000]

function isNetworkFailure(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 0 || error.code === 'NETWORK_ERROR')
}

function buildClientMediaId(prefix: string, slotId: StartWorkRequiredSlotId | AfterWorkRequiredSlotId | 'extra'): string {
  return `${prefix}-${slotId}-${crypto.randomUUID()}`
}

function getEntryIdForEditorTarget(target: StartWorkEditorTarget): string {
  return target.targetType === 'slot' ? `slot:${target.targetId}` : target.targetId
}

function getClientMediaIdSlot(target: StartWorkEditorTarget): StartWorkRequiredSlotId | AfterWorkRequiredSlotId | 'extra' {
  return target.targetType === 'slot' ? target.targetId : 'extra'
}


function isEmptySession(session: StartWorkSessionSnapshotV2): boolean {
  return session.entries.length === 0 && !session.startIntent && !session.submitIntent
}

function reconcileSessionAfterWorkflowRead(
  session: StartWorkSessionSnapshotV2,
  workflow: PwaTaskWorkflow | null,
  definition: PhotoEvidenceRuntimeDefinition,
): StartWorkSessionSnapshotV2 {
  let nextSession = session

  if (nextSession.startIntent && definition.hasStartedState(workflow)) {
    nextSession = {
      ...nextSession,
      startIntent: null,
      sessionVersion: nextSession.sessionVersion + 1,
    }
  }

  if (nextSession.submitIntent && definition.hasSubmittedState(workflow, nextSession.submitIntent)) {
    nextSession = {
      ...nextSession,
      submitIntent: null,
      sessionVersion: nextSession.sessionVersion + 1,
    }
  }

  return nextSession.editor ? normalizeStartWorkSessionSnapshotV2(nextSession) : nextSession
}

function createEntryErrorMessage(action: StartWorkPhotoEntry['syncAction'], copy: PhotoEvidenceRuntimeCopy): string {
  if (action === 'retag') {
    return copy.entryRetagSaveErrorMessage
  }

  return copy.entryPhotoSaveErrorMessage
}

function hasPendingSyncWork(session: StartWorkSessionSnapshotV2): boolean {
  return (session.startIntent?.status !== 'error' && !!session.startIntent)
    || (session.submitIntent?.status !== 'error' && !!session.submitIntent)
    || session.entries.some((entry) => entry.syncAction !== null && entry.syncState !== 'error')
}

export function getOrCreatePhotoEvidenceRuntime(config: PhotoEvidenceRuntimeConfig): PhotoEvidenceRuntime {
  const existing = runtimeRegistry.get(config.scopeKey)
  if (existing) {
    return existing
  }

  const runtime = new PhotoEvidenceRuntime(config)
  runtimeRegistry.set(config.scopeKey, runtime)
  return runtime
}

export function prunePhotoEvidenceRuntimeRegistry(activeScopeKey: string | null) {
  for (const [scopeKey, runtime] of runtimeRegistry.entries()) {
    if (scopeKey === activeScopeKey) {
      continue
    }

    runtime.dispose()
    runtimeRegistry.delete(scopeKey)
  }
}

export class PhotoEvidenceRuntime {
  private readonly listeners = new Set<Listener>()
  private readonly definition: PhotoEvidenceRuntimeDefinition
  private readonly orderId: string
  private readonly scopeKey: string
  private runtimeCopy: PhotoEvidenceRuntimeCopy
  private state: PhotoEvidenceRuntimeState
  private environment: PhotoEvidenceRuntimeEnvironment | null = null
  private commandChain: Promise<void> = Promise.resolve()
  private lifecycleToken = 0
  private refreshAbortController: AbortController | null = null
  private refreshPromise: Promise<void> | null = null
  private refreshQueued = false
  private restoreRetryTimeout: ReturnType<typeof setTimeout> | null = null
  private started = false
  private syncPromise: Promise<void> | null = null
  private disposed = false
  private readonly handleOnline = () => {
    this.patchState({ isOnline: true })
    if (this.canRefresh()) {
      void this.refreshWorkflow()
    }
    void this.ensureSyncLoop()
  }
  private readonly handleOffline = () => {
    this.patchState({ isOnline: false })
    this.refreshAbortController?.abort()
  }
  private syncQueued = false

  constructor(config: PhotoEvidenceRuntimeConfig) {
    this.definition = resolvePhotoEvidenceRuntimeDefinition(config.flowId)
    this.orderId = config.orderId
    this.scopeKey = config.scopeKey
    this.runtimeCopy = this.definition.defaultCopy
    this.state = createPhotoEvidenceRuntimeState(config.initialIsLoading)
  }

  subscribe = (listener: Listener) => {
    this.listeners.add(listener)

    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot = () => this.state

  updateCopy(nextCopy: PhotoEvidenceRuntimeCopy) {
    this.runtimeCopy = nextCopy
  }

  start() {
    if (this.started || this.disposed) {
      return
    }

    this.started = true

    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline)
      window.addEventListener('offline', this.handleOffline)
    }

    void this.restoreSnapshot()
    if (this.canRefresh()) {
      void this.refreshWorkflow()
    } else if (this.state.isLoading) {
      this.patchState({ isLoading: false })
    }
    void this.ensureSyncLoop()
  }

  dispose() {
    if (this.disposed) {
      return
    }

    this.disposed = true
    this.lifecycleToken += 1
    this.refreshAbortController?.abort()
    this.refreshAbortController = null
    this.refreshPromise = null
    this.syncPromise = null
    if (this.restoreRetryTimeout) {
      clearTimeout(this.restoreRetryTimeout)
      this.restoreRetryTimeout = null
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline)
      window.removeEventListener('offline', this.handleOffline)
    }
    this.listeners.clear()
  }

  updateEnvironment(nextEnvironment: PhotoEvidenceRuntimeEnvironment) {
    const previous = this.environment
    this.environment = nextEnvironment

    if (!this.started || this.disposed) {
      return
    }

    const refreshInputsChanged = !previous
      || previous.status !== nextEnvironment.status
      || previous.sessionTrust !== nextEnvironment.sessionTrust

    if (this.canRefresh() && refreshInputsChanged) {
      void this.refreshWorkflow()
    } else if (!this.canRefresh() && this.state.isLoading && !this.state.workflow) {
      this.patchState({ isLoading: false })
    }

    void this.ensureSyncLoop()
  }

  async refreshWorkflow(options?: { force?: boolean }) {
    if (this.refreshPromise) {
      if (!options?.force) {
        this.refreshQueued = true
        return await this.refreshPromise
      }

      // Force: a stale GET may already be in flight (e.g. a SignalR-triggered
      // refresh that started before our write committed). Wait for it, then
      // guarantee a freshly started fetch so the awaited result reflects the
      // write. Refreshes stay serial — we never run two GETs concurrently.
      try {
        await this.refreshPromise
      } catch {
        // The in-flight refresh records its own error into state; don't mask it.
      }

      if (this.refreshPromise) {
        return await this.refreshPromise
      }
      // No refresh in flight anymore — fall through and start our own fresh GET.
    }

    if (!this.canRefresh()) {
      if (this.state.isLoading && !this.state.workflow) {
        this.patchState({ isLoading: false })
      }
      return
    }

    const lifecycleToken = this.lifecycleToken
    const baselineSessionVersion = this.state.session.sessionVersion
    const controller = new AbortController()
    this.refreshAbortController = controller
    this.refreshQueued = false
    this.patchState({ error: null, isLoading: true })

    const refreshPromise = (async () => {
      try {
        const nextWorkflow = await getForemanWorkflow(this.orderId, controller.signal)
        if (!this.isCurrentLifecycle(lifecycleToken)) {
          return
        }

        this.patchState({ workflow: nextWorkflow })

        if (this.state.session.sessionVersion === baselineSessionVersion) {
          const reconciled = reconcileSessionAfterWorkflowRead(this.state.session, nextWorkflow, this.definition)
          if (reconciled !== this.state.session) {
            await this.persistSession(reconciled, lifecycleToken)
          }
        }
      } catch (error) {
        if (isAbortError(error) || !this.isCurrentLifecycle(lifecycleToken)) {
          return
        }

        if (isSessionLossApiError(error)) {
          this.environment?.handleConfirmedSessionLoss('generic')
          return
        }

        this.patchState({ error: 'WORKFLOW_LOAD_FAILED' })
      } finally {
        if (this.refreshAbortController === controller) {
          this.refreshAbortController = null
        }

        if (this.isCurrentLifecycle(lifecycleToken)) {
          this.patchState({ isLoading: false })
        }

        this.refreshPromise = null
        if (this.refreshQueued && this.canRefresh()) {
          this.refreshQueued = false
          void this.refreshWorkflow()
        } else {
          void this.ensureSyncLoop()
        }
      }
    })()

    this.refreshPromise = refreshPromise
    await refreshPromise
  }

  async saveEditorDraft(command: StartWorkEditorDraftSaveCommand) {
    const lifecycleToken = this.lifecycleToken
    const entryId = getEntryIdForEditorTarget(command.target)
    const currentEntry = this.state.session.entries.find((entry) => entry.entryId === entryId) ?? null
    const baselineRevision = currentEntry?.entryRevision ?? 0
    const fileCommit = command.file
      ? {
          blobKey: crypto.randomUUID(),
          clientMediaId: buildClientMediaId(this.definition.clientMediaIdPrefix, getClientMediaIdSlot(command.target)),
        }
      : null

    if (command.file && fileCommit) {
      await startWorkOfflineStore.writeBlob(this.scopeKey, fileCommit.blobKey, command.file)
    }

    await this.runSerialized(async () => {
      if (!this.isCurrentLifecycle(lifecycleToken)) {
        if (fileCommit) {
          await startWorkOfflineStore.deleteBlob(this.scopeKey, fileCommit.blobKey)
        }
        return
      }

      const latestEntry = this.state.session.entries.find((entry) => entry.entryId === entryId) ?? null
      const latestRevision = latestEntry?.entryRevision ?? 0
      if (latestRevision !== baselineRevision) {
        if (fileCommit) {
          await startWorkOfflineStore.deleteBlob(this.scopeKey, fileCommit.blobKey)
        }
        return
      }

      const remoteLayout = this.definition.arrangeRemotePhotos(this.state.workflow)
      const remoteSeed = this.definition.findRemotePhotoSeed(remoteLayout, command.target)
      const { didCommit, replacedBlobKey, session } = commitStartWorkEditorDraft(this.state.session, {
        target: command.target,
        file: fileCommit,
        tags: command.tags,
        remoteSeed,
        workflowStarted: !this.definition.requiresStartIntent || this.definition.hasStartedState(this.state.workflow),
      })

      if (!didCommit) {
        if (fileCommit) {
          await startWorkOfflineStore.deleteBlob(this.scopeKey, fileCommit.blobKey)
        }
        return
      }

      const persisted = await this.persistSession(session, lifecycleToken)
      if (!persisted) {
        if (fileCommit) {
          await startWorkOfflineStore.deleteBlob(this.scopeKey, fileCommit.blobKey)
        }
        return
      }

      if (replacedBlobKey && replacedBlobKey !== fileCommit?.blobKey) {
        await startWorkOfflineStore.deleteBlob(this.scopeKey, replacedBlobKey)
      }
    })
  }

  async retryEntry(entryId: string) {
    await this.mutateSession((current) => retryStartWorkEntry(current, entryId))
  }

  async queueSubmit() {
    await this.mutateSession((current) => queueStartWorkSubmit(current, this.definition.submitMutationPrefix, {
      workflowAttemptNumberAtQueue: this.definition.resolveSubmitAttemptNumber(this.state.workflow),
    }))
  }

  async retryFailedSubmit() {
    await this.mutateSession((current) => (
      current.submitIntent?.status === 'error'
        ? {
            ...current,
            submitIntent: {
              ...current.submitIntent,
              lastError: null,
              status: 'queued',
            },
            sessionVersion: current.sessionVersion + 1,
          }
        : current
    ))
  }

  async retryFailedPhotoSync() {
    await this.mutateSession((current) => ({
      ...current,
      entries: current.entries.map((entry) => (
        entry.syncState === 'error'
          ? {
              ...entry,
              entryRevision: entry.entryRevision + 1,
              lastError: null,
              syncState: 'local_ready',
            }
          : entry
      )),
      sessionVersion: current.sessionVersion + 1,
      startIntent: current.startIntent?.status === 'error'
        ? {
            ...current.startIntent,
            lastError: null,
            status: 'queued',
          }
        : current.startIntent,
    }))
  }

  private emit() {
    for (const listener of this.listeners) {
      listener()
    }
  }

  private patchState(patch: Partial<PhotoEvidenceRuntimeState>) {
    if (this.disposed) {
      return
    }

    this.state = {
      ...this.state,
      ...patch,
    }
    this.emit()
  }

  private isCurrentLifecycle(lifecycleToken: number) {
    return !this.disposed && this.lifecycleToken === lifecycleToken
  }

  private canRefresh() {
    const environment = this.environment
    return environment?.status === 'authenticated'
      && environment.sessionTrust === 'verified'
      && this.state.isOnline
  }

  private async persistSession(
    nextSession: StartWorkSessionSnapshotV2,
    lifecycleToken: number = this.lifecycleToken,
  ) {
    if (!this.isCurrentLifecycle(lifecycleToken)) {
      return false
    }

    this.patchState({ session: nextSession })

    if (isEmptySession(nextSession)) {
      await startWorkOfflineStore.deleteSnapshot(this.scopeKey)
      void this.ensureSyncLoop()
      return true
    }

    await startWorkOfflineStore.writeSnapshot(this.scopeKey, nextSession)
    void this.ensureSyncLoop()
    return true
  }

  private async runSerialized<T>(action: () => Promise<T>): Promise<T> {
    const pending = this.commandChain.catch(() => undefined).then(action)
    this.commandChain = pending.then(() => undefined, () => undefined)
    return await pending
  }

  private async mutateSession(mutator: (current: StartWorkSessionSnapshotV2) => StartWorkSessionSnapshotV2) {
    return await this.runSerialized(async () => {
      const nextSession = mutator(this.state.session)
      await this.persistSession(nextSession)
      return nextSession
    })
  }

  private async restoreSnapshot() {
    const lifecycleToken = this.lifecycleToken
    const baselineSessionVersion = this.state.session.sessionVersion
    let attempt = 0

    const runRestore = async () => {
      try {
        const restoredSnapshot = await startWorkOfflineStore.readSnapshot(this.scopeKey)
        if (!this.isCurrentLifecycle(lifecycleToken)) {
          return
        }

        if (this.state.session.sessionVersion !== baselineSessionVersion) {
          this.patchState({ isSnapshotRestorePending: false })
          return
        }

        const restoredSession = restoredSnapshot
          ? normalizeStartWorkSessionSnapshotV2(restoredSnapshot)
          : createEmptyStartWorkSessionSnapshotV2()

        this.patchState({
          isSnapshotRestorePending: false,
          session: restoredSession,
        })
        if (restoredSnapshot?.editor) {
          await this.persistSession(restoredSession, lifecycleToken)
        }
        void this.ensureSyncLoop()
      } catch {
        if (!this.isCurrentLifecycle(lifecycleToken)) {
          return
        }

        const retryDelayMs = restoreRetryDelaysMs[Math.min(attempt, restoreRetryDelaysMs.length - 1)]
        attempt += 1
        this.restoreRetryTimeout = setTimeout(() => {
          this.restoreRetryTimeout = null
          void runRestore()
        }, retryDelayMs)
      }
    }

    this.patchState({ isSnapshotRestorePending: true })
    await runRestore()
  }

  private async ensureSyncLoop() {
    if (this.syncPromise) {
      this.syncQueued = true
      return
    }

    if (
      !this.canRefresh()
      || this.state.isSnapshotRestorePending
      || !hasPendingSyncWork(this.state.session)
    ) {
      return
    }

    const lifecycleToken = this.lifecycleToken
    const syncPromise = (async () => {
      try {
        while (this.isCurrentLifecycle(lifecycleToken)) {
          const currentSession = this.state.session

          if (currentSession.startIntent && currentSession.startIntent.status !== 'error') {
            const mutationId = currentSession.startIntent.mutationId

            await this.mutateSession((current) => (
              current.startIntent?.mutationId === mutationId
                ? {
                    ...current,
                    sessionVersion: current.sessionVersion + 1,
                    startIntent: {
                      ...current.startIntent,
                      lastError: null,
                      status: 'syncing',
                    },
                  }
                : current
            ))

            try {
              await startBeforeWorkflow(this.orderId, mutationId)
              if (!this.isCurrentLifecycle(lifecycleToken)) {
                return
              }

              await this.refreshWorkflow({ force: true })
              await this.mutateSession((current) => (
                current.startIntent?.mutationId === mutationId
                  ? {
                      ...current,
                      sessionVersion: current.sessionVersion + 1,
                      startIntent: null,
                    }
                  : current
              ))
            } catch (error) {
              if (isSessionLossApiError(error)) {
                this.environment?.handleConfirmedSessionLoss('generic')
                return
              }

              await this.mutateSession((current) => (
                current.startIntent?.mutationId === mutationId
                  ? {
                      ...current,
                      sessionVersion: current.sessionVersion + 1,
                      startIntent: {
                        ...current.startIntent,
                        lastError: isNetworkFailure(error) ? null : this.runtimeCopy.startIntentErrorMessage,
                        status: isNetworkFailure(error) ? 'queued' : 'error',
                      },
                    }
                  : current
              ))
              if (!isNetworkFailure(error)) {
                return
              }
            }

            continue
          }

          const nextEntry = currentSession.entries.find((entry) => (
            entry.syncAction !== null
            && entry.syncState !== 'error'
          ))

          if (nextEntry) {
            const actionToken = crypto.randomUUID()
            const capturedAction = nextEntry.syncAction
            const capturedRevision = nextEntry.entryRevision
            const entryId = nextEntry.entryId

            const applyIfCurrent = async (
              updater: (entry: StartWorkPhotoEntry) => StartWorkPhotoEntry,
            ): Promise<StartWorkPhotoEntry | null> => {
              return await this.runSerialized(async () => {
                const currentEntry = this.state.session.entries.find((entry) => entry.entryId === entryId)
                if (
                  !currentEntry
                  || currentEntry.entryRevision !== capturedRevision
                  || currentEntry.syncAction !== capturedAction
                  || !this.isCurrentLifecycle(lifecycleToken)
                ) {
                  return null
                }

                const nextSession = {
                  ...this.state.session,
                  entries: this.state.session.entries.map((entry) => (entry.entryId === entryId ? updater(entry) : entry)),
                  sessionVersion: this.state.session.sessionVersion + 1,
                }
                await this.persistSession(nextSession, lifecycleToken)
                return nextSession.entries.find((entry) => entry.entryId === entryId) ?? null
              })
            }

            let trackedEntry = await applyIfCurrent((entry) => ({
              ...entry,
              lastError: null,
              syncState: 'syncing',
            }))
            if (!trackedEntry) {
              continue
            }

            try {
              if (trackedEntry.syncAction === 'create' || trackedEntry.syncAction === 'replace') {
                if (!trackedEntry.blobKey) {
                  throw new Error(this.definition.missingBlobError)
                }

                const blob = await startWorkOfflineStore.readBlob(this.scopeKey, trackedEntry.blobKey)
                if (!blob) {
                  throw new Error(this.definition.missingBlobError)
                }

                let uploadMediaId = trackedEntry.remoteMediaId
                const needsInit = trackedEntry.syncAction === 'create'
                  ? !uploadMediaId
                  : (!uploadMediaId || uploadMediaId === trackedEntry.replaceTargetMediaId)

                if (needsInit) {
                  const init = await initForemanMedia(this.orderId, {
                    clientMediaId: trackedEntry.clientMediaId,
                    context: this.definition.context,
                    mime: blob.type || 'image/jpeg',
                    mutationId: `${this.definition.context}-init-${trackedEntry.clientMediaId}`,
                    objectId: null,
                    sha256: null,
                    shotKey: null,
                    size: blob.size,
                  })
                  uploadMediaId = init.mediaId

                  trackedEntry = await applyIfCurrent((entry) => ({
                    ...entry,
                    remoteMediaId: init.mediaId,
                  }))
                  if (!trackedEntry) {
                    continue
                  }
                }

                await uploadForemanMediaContent(this.orderId, uploadMediaId!, blob)

                const latestEntry = this.state.session.entries.find((entry) => entry.entryId === entryId)
                if (
                  !latestEntry
                  || latestEntry.entryRevision !== capturedRevision
                  || latestEntry.syncAction !== capturedAction
                  || !this.isCurrentLifecycle(lifecycleToken)
                ) {
                  continue
                }

                if (trackedEntry.syncAction === 'replace') {
                  await completeForemanMediaReplacement(this.orderId, uploadMediaId!, {
                    clientMediaId: trackedEntry.clientMediaId,
                    replaceTargetMediaId: trackedEntry.replaceTargetMediaId!,
                    tags: trackedEntry.tags,
                  }, `${this.definition.completeMutationPrefix}-${trackedEntry.clientMediaId}`)
                } else {
                  await completeForemanMediaUpload(this.orderId, uploadMediaId!, {
                    clientMediaId: trackedEntry.clientMediaId,
                    tags: trackedEntry.tags,
                  }, `${this.definition.completeMutationPrefix}-${trackedEntry.clientMediaId}`)
                }

                const finalized = await applyIfCurrent((entry) => ({
                  ...entry,
                  lastError: null,
                  remoteMediaId: uploadMediaId!,
                  replaceTargetMediaId: null,
                  syncAction: null,
                  syncState: 'synced',
                }))
                if (!finalized) {
                  continue
                }
              } else if (trackedEntry.syncAction === 'retag') {
                if (!trackedEntry.remoteMediaId) {
                  continue
                }

                await updateForemanMediaTags(
                  this.orderId,
                  trackedEntry.remoteMediaId,
                  trackedEntry.tags.mainTag,
                  trackedEntry.tags.additionalTags,
                  `${this.definition.context}-tags-${actionToken}`,
                )

                const finalized = await applyIfCurrent((entry) => ({
                  ...entry,
                  lastError: null,
                  syncAction: null,
                  syncState: 'synced',
                }))
                if (!finalized) {
                  continue
                }
              }

              await this.refreshWorkflow({ force: true })
            } catch (error) {
              if (isSessionLossApiError(error)) {
                this.environment?.handleConfirmedSessionLoss('generic')
                return
              }

              const nextState = isNetworkFailure(error) ? 'local_ready' : 'error'
              const nextMessage = isNetworkFailure(error)
                ? null
                : (error instanceof Error && error.message === this.definition.missingBlobError
                    ? this.runtimeCopy.missingLocalPhotoMessage
                    : createEntryErrorMessage(capturedAction, this.runtimeCopy))

              await applyIfCurrent((entry) => ({
                ...entry,
                lastError: nextMessage,
                syncState: nextState,
              }))
              if (!isNetworkFailure(error)) {
                return
              }
            }

            continue
          }

          if (currentSession.submitIntent && currentSession.submitIntent.status !== 'error') {
            const currentStartWork = this.definition.buildWorkflowVm(this.orderId, this.state.workflow, {
              isOnline: this.state.isOnline,
              localSnapshot: currentSession,
            })
            const allRequiredSynced = currentStartWork.requiredSlots.every((slot) => slot.photo?.syncState === 'synced')
            const hasPendingEntries = currentSession.entries.some((entry) => entry.syncAction !== null || entry.syncState === 'syncing')

            if (currentStartWork.requiredCompleted < this.definition.requiredTotal || hasPendingEntries || !allRequiredSynced) {
              break
            }

            const clientMediaIds = [
              ...currentStartWork.requiredSlots.flatMap((slot) => (slot.photo?.clientMediaId ? [slot.photo.clientMediaId] : [])),
              ...currentStartWork.extras.flatMap((photo) => (photo.clientMediaId ? [photo.clientMediaId] : [])),
            ]
            const mutationId = currentSession.submitIntent.mutationId

            await this.mutateSession((current) => (
              current.submitIntent?.mutationId === mutationId
                ? {
                    ...current,
                    sessionVersion: current.sessionVersion + 1,
                    submitIntent: {
                      ...current.submitIntent,
                      lastError: null,
                      status: 'syncing',
                    },
                  }
                : current
            ))

            try {
              await this.definition.submitWorkflow(this.orderId, clientMediaIds, mutationId)
              if (!this.isCurrentLifecycle(lifecycleToken)) {
                return
              }

              await this.refreshWorkflow({ force: true })
              await this.mutateSession((current) => (
                current.submitIntent?.mutationId === mutationId
                  ? {
                      ...current,
                      sessionVersion: current.sessionVersion + 1,
                      submitIntent: null,
                    }
                  : current
              ))
            } catch (error) {
              if (isSessionLossApiError(error)) {
                this.environment?.handleConfirmedSessionLoss('generic')
                return
              }

              await this.mutateSession((current) => (
                current.submitIntent?.mutationId === mutationId
                  ? {
                      ...current,
                      sessionVersion: current.sessionVersion + 1,
                      submitIntent: {
                        ...current.submitIntent,
                        lastError: isNetworkFailure(error) ? null : this.runtimeCopy.submitIntentErrorMessage,
                        status: isNetworkFailure(error) ? 'queued' : 'error',
                      },
                    }
                  : current
              ))
              if (!isNetworkFailure(error)) {
                return
              }
            }

            continue
          }

          break
        }
      } finally {
        this.syncPromise = null
        if (this.syncQueued) {
          this.syncQueued = false
          void this.ensureSyncLoop()
        }
      }
    })()

    this.syncPromise = syncPromise
    await syncPromise
  }
}
