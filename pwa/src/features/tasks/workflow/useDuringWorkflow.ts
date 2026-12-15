import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useI18n } from '../../../i18n/I18nProvider'
import { useAuth } from '../../auth/AuthContext'
import { ApiError } from '../../../shared/api/apiClient'
import { isBrowserOnline } from './duringWorkflowNetwork'
import { addForemanAdditionalNote, buildWorkflowMutationId, completeDuringWorkflow } from './workflowApi'
import { buildDuringWorkflowCompletionPayload } from './duringWorkflowCompletion'
import {
  buildDuringNotes,
  buildDuringOverview,
  createEmptyDuringWorkflowDraft,
  getRemoteCro,
  getRemoteObjects,
  isDuringWorkflowAvailable,
  mergeCro,
  mergeObject,
  type DuringOverviewVm,
} from './duringWorkflowModel'
import { getOrCreateDuringWorkflowStore } from './duringWorkflowStore'
import { buildDuringWorkflowOverviewPath } from './duringPaths'
import { buildDuringWorkflowCopy } from './duringWorkflowCopy'
import { buildStartWorkOwnerKey, buildStartWorkSessionScope } from './workflowOwnerScope'
import { useDuringWorkflowCroActions } from './useDuringWorkflowCroActions'
import { useDuringWorkflowObjectActions } from './useDuringWorkflowObjectActions'
import { useDuringWorkflowPersistence } from './useDuringWorkflowPersistence'
import { useTaskWorkflow } from './useTaskWorkflow'
import type {
  DuringCroDetailVm,
  DuringCroPhotoKey,
  DuringNoteDraft,
  DuringNoteVm,
  DuringObjectDetailVm,
  DuringShotKey,
  DuringWorkflowDraft,
} from './duringWorkflowTypes'
import type { PwaTaskWorkflow } from './workflowTypes'

type UseDuringWorkflowResult = {
  workflow: PwaTaskWorkflow | null
  guardState: 'loading' | 'ready' | 'error'
  overview: DuringOverviewVm
  objectDetail: (objectId: string) => DuringObjectDetailVm | null
  croDetail: DuringCroDetailVm
  addObject: () => string
  setObjectIdentityDraft: (objectId: string, input: { name: string; isClientWarehouse: boolean; isMissingOnStore?: boolean }) => void
  updateObjectIdentity: (objectId: string, input: { name: string; isClientWarehouse: boolean; isMissingOnStore?: boolean }) => Promise<void>
  discardObjectDraft: (objectId: string) => Promise<void>
  refreshWorkflow: (options?: { force?: boolean }) => Promise<void>
  saveObjectShot: (objectId: string, shotKey: DuringShotKey, file: File) => Promise<void>
  saveObjectExtraPhoto: (objectId: string, file: File, replacePhotoId?: string) => Promise<void>
  cancelObjectWithReason: (objectId: string, reason: string) => Promise<void>
  restoreCancelledObject: (objectId: string) => Promise<void>
  deleteObject: (objectId: string) => Promise<void>
  setCroQuantity: (value: string) => Promise<void>
  saveCroPhoto: (photoKey: DuringCroPhotoKey, file: File) => Promise<void>
  delegateCroToCoordinator: () => Promise<void>
  resumeCroMeasurement: () => Promise<void>
  notes: DuringNoteVm[]
  addNote: (body: string) => Promise<void>
  retryNote: (mutationId: string) => Promise<void>
  completeStep: () => Promise<void>
}

function shouldQueueNoteSync(error: unknown): boolean {
  if (!isBrowserOnline()) {
    return true
  }

  return error instanceof ApiError && (error.status === 0 || error.code === 'NETWORK_ERROR')
}

function getNoteSyncErrorMessage(error: unknown, fallbackMessage: string): string {
  return error instanceof Error && error.message && error.message !== 'Network error'
    ? error.message
    : fallbackMessage
}

export function useDuringWorkflow(orderId: string | null | undefined): UseDuringWorkflowResult {
  const { t, tx } = useI18n()
  const { session } = useAuth()
  const { workflow, refreshWorkflow, startWork } = useTaskWorkflow(orderId)
  const ownerKey = buildStartWorkOwnerKey(session)
  const scopeKey = orderId && ownerKey ? buildStartWorkSessionScope(ownerKey, orderId) : null
  const store = useMemo(() => (scopeKey ? getOrCreateDuringWorkflowStore(scopeKey) : null), [scopeKey])
  const draft = useSyncExternalStore(
    store?.subscribe ?? (() => () => undefined),
    store?.getSnapshot ?? createEmptyDuringWorkflowDraft,
    createEmptyDuringWorkflowDraft,
  )
  const syncingNotesRef = useRef(new Set<string>())
  const [onlineVersion, setOnlineVersion] = useState(0)
  const guardState: UseDuringWorkflowResult['guardState']
    = startWork.guardState === 'ready' && !workflow ? 'loading' : startWork.guardState
  const workflowCopy = useMemo(() => buildDuringWorkflowCopy({ t, tx }), [t, tx])

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined
    }

    const handleOnline = () => setOnlineVersion((current) => current + 1)
    window.addEventListener('online', handleOnline)
    return () => window.removeEventListener('online', handleOnline)
  }, [])

  useDuringWorkflowPersistence({
    ownerKey,
    orderId,
    store,
    draft,
  })

  const patchDraft = useCallback((updater: (current: DuringWorkflowDraft) => DuringWorkflowDraft) => {
    store?.update(updater)
  }, [store])

  const readDraft = useCallback(() => store?.getSnapshot() ?? createEmptyDuringWorkflowDraft(), [store])

  const updateNoteDraft = useCallback((
    mutationId: string,
    updater: (note: DuringNoteDraft) => DuringNoteDraft,
  ) => {
    patchDraft((current) => ({
      ...current,
      notes: (current.notes ?? []).map((note) => (note.mutationId === mutationId ? updater(note) : note)),
    }))
  }, [patchDraft])

  const syncNote = useCallback(async (
    note: DuringNoteDraft,
    options: { throwOnPermanent: boolean },
  ) => {
    if (!orderId) {
      return
    }

    if (syncingNotesRef.current.has(note.mutationId)) {
      return
    }

    syncingNotesRef.current.add(note.mutationId)
    updateNoteDraft(note.mutationId, (current) => ({
      ...current,
      syncState: 'syncing',
      syncError: null,
    }))

    try {
      await addForemanAdditionalNote(orderId, {
        body: note.body,
        mutationId: note.mutationId,
      })
      updateNoteDraft(note.mutationId, (current) => ({
        ...current,
        syncState: 'synced',
        syncError: null,
      }))
      await refreshWorkflow()
    } catch (error) {
      if (shouldQueueNoteSync(error)) {
        updateNoteDraft(note.mutationId, (current) => ({
          ...current,
          syncState: 'queued',
          syncError: null,
        }))
        return
      }

      updateNoteDraft(note.mutationId, (current) => ({
        ...current,
        syncState: 'error',
        syncError: getNoteSyncErrorMessage(error, t('workflow.during.note.saveError')),
      }))
      if (options.throwOnPermanent) {
        throw error
      }
    } finally {
      syncingNotesRef.current.delete(note.mutationId)
    }
  }, [orderId, refreshWorkflow, t, updateNoteDraft])

  const addNote = useCallback(async (body: string) => {
    const normalizedBody = body.trim()
    if (!normalizedBody) {
      return
    }

    const note: DuringNoteDraft = {
      clientNoteId: buildWorkflowMutationId('foreman-note-client'),
      body: normalizedBody,
      createdAt: new Date().toISOString(),
      mutationId: buildWorkflowMutationId('foreman-note'),
      syncState: isBrowserOnline() ? 'syncing' : 'queued',
      syncError: null,
    }

    patchDraft((current) => ({
      ...current,
      notes: [...(current.notes ?? []), note],
    }))
    await syncNote(note, { throwOnPermanent: true })
  }, [patchDraft, syncNote])

  const retryNote = useCallback(async (mutationId: string) => {
    const note = (readDraft().notes ?? []).find((item) => item.mutationId === mutationId)
    if (!note) {
      return
    }

    await syncNote({ ...note, syncState: 'syncing', syncError: null }, { throwOnPermanent: false })
  }, [readDraft, syncNote])

  useEffect(() => {
    if (!orderId || !isBrowserOnline()) {
      return
    }

    for (const note of draft.notes ?? []) {
      if (note.syncState === 'queued') {
        void syncNote(note, { throwOnPermanent: false })
      }
    }
  }, [draft.notes, onlineVersion, orderId, syncNote])

  useEffect(() => {
    const remoteMutationIds = new Set((workflow?.additionalNotes ?? []).flatMap((note) => (note.mutationId ? [note.mutationId] : [])))
    if (remoteMutationIds.size === 0) {
      return
    }

    patchDraft((current) => {
      const currentNotes = current.notes ?? []
      const notes = currentNotes.filter((note) => !remoteMutationIds.has(note.mutationId))
      return notes.length === currentNotes.length ? current : { ...current, notes }
    })
  }, [patchDraft, workflow?.additionalNotes])

  const overview = useMemo(() => buildDuringOverview(workflow, draft, workflowCopy), [draft, workflow, workflowCopy])
  const notes = useMemo(() => buildDuringNotes(workflow, draft), [draft, workflow])

  const objectDetail = useCallback((objectId: string) => {
    const remoteObject = getRemoteObjects(workflow).find((item) => item.objectId === objectId) ?? null
    const localObject = draft.objects[objectId] ?? null
    return mergeObject(remoteObject, localObject, workflowCopy)
  }, [draft.objects, workflow, workflowCopy])

  const readObjectIdentity = useCallback((objectId: string) => {
    const remoteObject = getRemoteObjects(workflow).find((item) => item.objectId === objectId) ?? null
    const localObject = draft.objects[objectId] ?? null

    if (!remoteObject && !localObject) {
      return null
    }

    const resolvedLocalName = localObject && (localObject.isLocalOnly || localObject.name.trim().length > 0)
      ? localObject.name
      : null
    const shouldPreferLocalIdentity = !!localObject && (
      !remoteObject
      || localObject.isLocalOnly
      || localObject.syncState === 'local'
      || localObject.syncState === 'syncing'
      || localObject.syncState === 'queued'
      || localObject.syncState === 'error'
    )

    return {
      name: resolvedLocalName ?? remoteObject?.name ?? '',
      isClientWarehouse: shouldPreferLocalIdentity
        ? localObject?.isClientWarehouse ?? false
        : remoteObject?.isClientWarehouse ?? false,
      isMissingOnStore: shouldPreferLocalIdentity
        ? localObject?.isMissingOnStore ?? false
        : remoteObject?.isMissingOnStore ?? false,
      existsRemotely: !!remoteObject,
    }
  }, [draft.objects, workflow])

  const readRemoteObjectIdentity = useCallback((objectId: string) => {
    const remoteObject = getRemoteObjects(workflow).find((item) => item.objectId === objectId) ?? null
    if (!remoteObject) {
      return null
    }

    return {
      name: remoteObject.name,
      isClientWarehouse: remoteObject.isClientWarehouse ?? false,
      isMissingOnStore: remoteObject.isMissingOnStore ?? false,
      existsRemotely: true,
    }
  }, [workflow])

  const croDetail = useMemo(() => mergeCro(getRemoteCro(workflow), draft.cro, workflowCopy), [draft.cro, workflow, workflowCopy])

  const objectActions = useDuringWorkflowObjectActions({
    ownerKey,
    orderId,
    readDraft,
    readObjectIdentity,
    readRemoteObjectIdentity,
    patchDraft,
    refreshWorkflow,
    copy: {
      objectSaveError: t('workflow.during.object.saveError'),
      photoSaveError: t('workflow.during.shot.saveError'),
      cancellationSaveError: t('workflow.during.object.cancelled.saveError'),
      cancellationRestoreError: t('workflow.during.object.cancelled.restoreError'),
      deleteError: t('workflow.during.object.delete.saveError'),
    },
  })

  const croActions = useDuringWorkflowCroActions({
    ownerKey,
    orderId,
    workflow,
    readDraft,
    patchDraft,
    refreshWorkflow,
    copy: {
      croSaveError: t('workflow.during.cro.saveError'),
      delegateError: t('workflow.during.cro.delegateError'),
      photoSaveError: t('workflow.during.cro.photoSaveError'),
    },
  })

  const retryQueuedShots = objectActions.retryQueuedShots
  const retryQueuedObjectMutations = objectActions.retryQueuedObjectMutations
  const retryQueuedExtraPhotos = objectActions.retryQueuedExtraPhotos
  useEffect(() => {
    if (!orderId || !isBrowserOnline()) {
      return
    }

    for (const [objectId, object] of Object.entries(draft.objects)) {
      if (!object) {
        continue
      }

      // Scalar mutation (identity) parked offline replays before queued media so the object exists
      // on the backend before its photos are attached.
      if (object.pendingMutation && object.syncState === 'queued') {
        void retryQueuedObjectMutations(objectId)
      }

      if (Object.values(object.shots).some((shot) => shot?.syncState === 'queued')) {
        void retryQueuedShots(objectId)
      }

      if (object.extraPhotos.some((photo) => photo.syncState === 'queued')) {
        void retryQueuedExtraPhotos(objectId)
      }
    }
  }, [draft.objects, onlineVersion, orderId, retryQueuedExtraPhotos, retryQueuedObjectMutations, retryQueuedShots])

  const retryQueuedCro = croActions.retryQueuedCro
  useEffect(() => {
    if (!orderId || !isBrowserOnline()) {
      return
    }

    if (draft.cro?.syncState === 'queued') {
      void retryQueuedCro()
    }
  }, [draft.cro, onlineVersion, orderId, retryQueuedCro])

  const completeStep = useCallback(async () => {
    if (!orderId) {
      return
    }

    // Finalisation requires the network: edits/photos queue offline, but the final submit must not
    // be parked (the partner/coordinator are only notified once it actually lands on the backend).
    if (!isBrowserOnline()) {
      throw new Error(t('workflow.during.page.completeOfflineBlocked'))
    }

    await completeDuringWorkflow(
      orderId,
      buildDuringWorkflowCompletionPayload(workflow, readDraft()),
    )
    await refreshWorkflow({ force: true })
  }, [orderId, readDraft, refreshWorkflow, t, workflow])

  return {
    workflow,
    guardState,
    overview,
    objectDetail,
    croDetail,
    addObject: objectActions.addObject,
    setObjectIdentityDraft: objectActions.setObjectIdentityDraft,
    updateObjectIdentity: objectActions.updateObjectIdentity,
    discardObjectDraft: objectActions.discardObjectDraft,
    refreshWorkflow,
    saveObjectShot: objectActions.saveObjectShot,
    saveObjectExtraPhoto: objectActions.saveObjectExtraPhoto,
    cancelObjectWithReason: objectActions.cancelObjectWithReason,
    restoreCancelledObject: objectActions.restoreCancelledObject,
    deleteObject: objectActions.deleteObject,
    setCroQuantity: croActions.setCroQuantity,
    saveCroPhoto: croActions.saveCroPhoto,
    delegateCroToCoordinator: croActions.delegateCroToCoordinator,
    resumeCroMeasurement: croActions.resumeCroMeasurement,
    notes,
    addNote,
    retryNote,
    completeStep,
  }
}

export function buildDuringWorkflowFallbackPath(orderId: string | null | undefined): string {
  return orderId ? buildDuringWorkflowOverviewPath(orderId) : '/tasks'
}

export function isDuringWorkflowOpen(workflow: PwaTaskWorkflow | null): boolean {
  return isDuringWorkflowAvailable(workflow)
}
