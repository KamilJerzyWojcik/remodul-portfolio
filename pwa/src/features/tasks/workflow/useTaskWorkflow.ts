import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { useI18n } from '../../../i18n/I18nProvider'
import { useAuth } from '../../auth/AuthContext'
import { useOrdersRealtime } from '../OrdersRealtimeProvider'
import { ORDERS_REALTIME_CHANGE_KIND, shouldRunOrdersRealtimeCatchUp } from '../ordersRuntimeRealtimeSync'
import {
  buildPhotoEvidenceRuntimeCopy,
  getOrCreatePhotoEvidenceRuntime,
  prunePhotoEvidenceRuntimeRegistry,
  type PhotoEvidenceRuntimeState,
} from './photoEvidence/photoEvidenceRuntime'
import {
  buildStartWorkWorkflowVm,
  createTaskWorkflowPresentation,
} from './workflowPresentation'
import { buildWorkflowPresentationCopy, type WorkflowPresentationCopy } from './workflowCopy'
import { buildStartWorkOwnerKey, buildStartWorkSessionScope } from './workflowOwnerScope'
import type {
  PwaTaskWorkflow,
  StartWorkEditorDraftSaveCommand,
  StartWorkSessionSnapshotV2,
  StartWorkWorkflowVm,
  TaskWorkflowPresentation,
} from './workflowTypes'
import { createEmptyStartWorkSessionSnapshotV2 } from './startWorkSession'

type UseTaskWorkflowResult = {
  workflow: PwaTaskWorkflow | null
  presentation: TaskWorkflowPresentation
  startWork: StartWorkWorkflowVm
  session: StartWorkSessionSnapshotV2
  isSnapshotRestorePending: boolean
  refreshWorkflow: (options?: { force?: boolean }) => Promise<void>
  retryFailedSubmit: () => Promise<void>
  retryFailedPhotoSync: () => Promise<void>
  saveStartWorkEditorDraft: (command: StartWorkEditorDraftSaveCommand) => Promise<void>
  retryEntry: (entryId: string) => Promise<void>
  queueSubmit: () => Promise<void>
  error: string | null
}

const EMPTY_SESSION = createEmptyStartWorkSessionSnapshotV2()
const EMPTY_RUNTIME_STATE: PhotoEvidenceRuntimeState = {
  error: null,
  isLoading: false,
  isOnline: typeof window === 'undefined' ? true : window.navigator.onLine,
  isSnapshotRestorePending: false,
  session: EMPTY_SESSION,
  workflow: null,
}

function subscribeNoop() {
  return () => undefined
}

function getEmptyRuntimeSnapshot() {
  return EMPTY_RUNTIME_STATE
}

function buildLoadingPresentation(orderId: string, copy: WorkflowPresentationCopy): TaskWorkflowPresentation {
  return {
    ...createTaskWorkflowPresentation(orderId, null, { copy }),
    loading: true,
    statusLabel: copy.loadingStatusLabel,
    helperText: copy.loadingHelper,
    ctaDisabled: true,
    ctaLabel: copy.loadingCtaLabel,
  }
}

export function useTaskWorkflow(orderId: string | null | undefined): UseTaskWorkflowResult {
  const { t, tx } = useI18n()
  const { session: authSession, sessionTrust, status, handleConfirmedSessionLoss } = useAuth()
  const {
    reconnectVersion: ordersRealtimeReconnectVersion,
    status: ordersRealtimeStatus,
    subscribeToOrder,
  } = useOrdersRealtime()
  const ownerKey = buildStartWorkOwnerKey(authSession)
  const scopeKey = orderId && ownerKey ? buildStartWorkSessionScope(ownerKey, orderId) : null
  const runtime = useMemo(() => {
    if (!scopeKey || !ownerKey || !orderId) {
      return null
    }

    return getOrCreatePhotoEvidenceRuntime({
      flowId: 'before',
      initialIsLoading: status === 'authenticated' && sessionTrust === 'verified',
      orderId,
      ownerKey,
      scopeKey,
    })
  }, [orderId, ownerKey, scopeKey, sessionTrust, status])

  useEffect(() => {
    prunePhotoEvidenceRuntimeRegistry(scopeKey)
    runtime?.start()
  }, [runtime, scopeKey])

  useEffect(() => {
    if (!runtime) {
      return
    }

    runtime.updateEnvironment({
      handleConfirmedSessionLoss,
      sessionTrust,
      status,
    })
  }, [handleConfirmedSessionLoss, runtime, sessionTrust, status])

  useEffect(() => {
    if (!runtime || !orderId) {
      return undefined
    }

    return subscribeToOrder(orderId, (event) => {
      if (event.changeKind === ORDERS_REALTIME_CHANGE_KIND.Workflow) {
        void runtime.refreshWorkflow()
      }
    })
  }, [orderId, runtime, subscribeToOrder])

  useEffect(() => {
    if (!runtime || !orderId || !shouldRunOrdersRealtimeCatchUp(ordersRealtimeStatus)) {
      return
    }

    void runtime.refreshWorkflow()
  }, [orderId, ordersRealtimeReconnectVersion, ordersRealtimeStatus, runtime])

  const runtimeState = useSyncExternalStore(
    runtime?.subscribe ?? subscribeNoop,
    runtime?.getSnapshot ?? getEmptyRuntimeSnapshot,
    getEmptyRuntimeSnapshot,
  )

  const workflowCopy = useMemo(
    () => buildWorkflowPresentationCopy({ t, tx }),
    [t, tx],
  )
  const runtimeCopy = useMemo(() => buildPhotoEvidenceRuntimeCopy('before', { t }), [t])
  const isUiLoading = runtimeState.isSnapshotRestorePending || (runtimeState.isLoading && !runtimeState.workflow)

  useEffect(() => {
    runtime?.updateCopy(runtimeCopy)
  }, [runtime, runtimeCopy])

  const startWork = useMemo(
    () => buildStartWorkWorkflowVm(orderId ?? '', runtimeState.workflow, {
      copy: workflowCopy,
      hasWorkflowLoadError: !!runtimeState.error && !runtimeState.workflow,
      isOnline: runtimeState.isOnline,
      isWorkflowLoading: isUiLoading,
      localSnapshot: runtimeState.session,
    }),
    [isUiLoading, orderId, runtimeState.error, runtimeState.isOnline, runtimeState.session, runtimeState.workflow, workflowCopy],
  )

  const presentation = useMemo(
    () => (
      orderId
        ? (isUiLoading
            ? buildLoadingPresentation(orderId, workflowCopy)
            : createTaskWorkflowPresentation(orderId, runtimeState.workflow, {
                copy: workflowCopy,
                hasWorkflowLoadError: !!runtimeState.error && !runtimeState.workflow,
                isOnline: runtimeState.isOnline,
                isWorkflowLoading: isUiLoading,
                localSnapshot: runtimeState.session,
              }))
        : buildLoadingPresentation('', workflowCopy)
    ),
    [isUiLoading, orderId, runtimeState.error, runtimeState.isOnline, runtimeState.session, runtimeState.workflow, workflowCopy],
  )

  const refreshWorkflow = useCallback(async (options?: { force?: boolean }) => {
    await runtime?.refreshWorkflow(options)
  }, [runtime])

  const retryFailedSubmit = useCallback(async () => {
    await runtime?.retryFailedSubmit()
  }, [runtime])

  const retryFailedPhotoSync = useCallback(async () => {
    await runtime?.retryFailedPhotoSync()
  }, [runtime])

  const saveStartWorkEditorDraft = useCallback(async (command: StartWorkEditorDraftSaveCommand) => {
    await runtime?.saveEditorDraft(command)
  }, [runtime])

  const retryEntry = useCallback(async (entryId: string) => {
    await runtime?.retryEntry(entryId)
  }, [runtime])

  const queueSubmit = useCallback(async () => {
    await runtime?.queueSubmit()
  }, [runtime])

  return {
    error: runtimeState.error,
    isSnapshotRestorePending: runtimeState.isSnapshotRestorePending,
    presentation,
    queueSubmit,
    refreshWorkflow,
    retryEntry,
    retryFailedPhotoSync,
    retryFailedSubmit,
    saveStartWorkEditorDraft,
    session: runtimeState.session,
    startWork,
    workflow: runtimeState.workflow,
  }
}
