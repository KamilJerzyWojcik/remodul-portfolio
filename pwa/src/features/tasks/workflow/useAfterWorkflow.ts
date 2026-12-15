import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { useI18n } from '../../../i18n/I18nProvider'
import { useAuth } from '../../auth/AuthContext'
import { useOrdersRealtime } from '../OrdersRealtimeProvider'
import { ORDERS_REALTIME_CHANGE_KIND, shouldRunOrdersRealtimeCatchUp } from '../ordersRuntimeRealtimeSync'
import { buildAfterWorkWorkflowVm } from './afterWorkflowModel'
import { finalizeAfterWorkflow } from './workflowApi'
import { createEmptyStartWorkSessionSnapshotV2 } from './startWorkSession'
import {
  buildPhotoEvidenceRuntimeCopy,
  getOrCreatePhotoEvidenceRuntime,
  prunePhotoEvidenceRuntimeRegistry,
  type PhotoEvidenceRuntimeState,
} from './photoEvidence/photoEvidenceRuntime'
import { buildWorkflowPresentationCopy } from './workflowCopy'
import { buildAfterWorkSessionScope, buildStartWorkOwnerKey } from './workflowOwnerScope'
import type {
  PwaTaskWorkflow,
  StartWorkEditorDraftSaveCommand,
  StartWorkSessionSnapshotV2,
  StartWorkWorkflowVm,
} from './workflowTypes'

type UseAfterWorkflowResult = {
  workflow: PwaTaskWorkflow | null
  afterWork: StartWorkWorkflowVm
  session: StartWorkSessionSnapshotV2
  isSnapshotRestorePending: boolean
  refreshWorkflow: () => Promise<void>
  retryFailedSubmit: () => Promise<void>
  retryFailedPhotoSync: () => Promise<void>
  saveAfterWorkEditorDraft: (command: StartWorkEditorDraftSaveCommand) => Promise<void>
  retryEntry: (entryId: string) => Promise<void>
  queueSubmit: () => Promise<void>
  finalizeAfter: () => Promise<void>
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

export function useAfterWorkflow(orderId: string | null | undefined): UseAfterWorkflowResult {
  const { t, tx } = useI18n()
  const { session: authSession, sessionTrust, status, handleConfirmedSessionLoss } = useAuth()
  const {
    reconnectVersion: ordersRealtimeReconnectVersion,
    status: ordersRealtimeStatus,
    subscribeToOrder,
  } = useOrdersRealtime()
  const ownerKey = buildStartWorkOwnerKey(authSession)
  const scopeKey = orderId && ownerKey ? buildAfterWorkSessionScope(ownerKey, orderId) : null
  const runtime = useMemo(() => {
    if (!scopeKey || !ownerKey || !orderId) {
      return null
    }

    return getOrCreatePhotoEvidenceRuntime({
      flowId: 'after',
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

  const workflowCopy = useMemo(() => buildWorkflowPresentationCopy({ t, tx }), [t, tx])
  const runtimeCopy = useMemo(() => buildPhotoEvidenceRuntimeCopy('after', { t }), [t])
  useEffect(() => {
    runtime?.updateCopy(runtimeCopy)
  }, [runtime, runtimeCopy])

  const isUiLoading = runtimeState.isSnapshotRestorePending || (runtimeState.isLoading && !runtimeState.workflow)
  const afterWork = useMemo(
    () => buildAfterWorkWorkflowVm(orderId ?? '', runtimeState.workflow, {
      copy: workflowCopy,
      hasWorkflowLoadError: !!runtimeState.error && !runtimeState.workflow,
      isOnline: runtimeState.isOnline,
      isWorkflowLoading: isUiLoading,
      localSnapshot: runtimeState.session,
    }),
    [isUiLoading, orderId, runtimeState.error, runtimeState.isOnline, runtimeState.session, runtimeState.workflow, workflowCopy],
  )

  const refreshWorkflow = useCallback(async () => {
    await runtime?.refreshWorkflow()
  }, [runtime])

  const retryFailedSubmit = useCallback(async () => {
    await runtime?.retryFailedSubmit()
  }, [runtime])

  const retryFailedPhotoSync = useCallback(async () => {
    await runtime?.retryFailedPhotoSync()
  }, [runtime])

  const saveAfterWorkEditorDraft = useCallback(async (command: StartWorkEditorDraftSaveCommand) => {
    await runtime?.saveEditorDraft(command)
  }, [runtime])

  const retryEntry = useCallback(async (entryId: string) => {
    await runtime?.retryEntry(entryId)
  }, [runtime])

  const queueSubmit = useCallback(async () => {
    await runtime?.queueSubmit()
  }, [runtime])

  const finalizeAfter = useCallback(async () => {
    if (!orderId) {
      return
    }

    await finalizeAfterWorkflow(orderId)
    void runtime?.refreshWorkflow().catch(() => undefined)
  }, [orderId, runtime])

  return {
    afterWork,
    error: runtimeState.error,
    finalizeAfter,
    isSnapshotRestorePending: runtimeState.isSnapshotRestorePending,
    queueSubmit,
    refreshWorkflow,
    retryEntry,
    retryFailedPhotoSync,
    retryFailedSubmit,
    saveAfterWorkEditorDraft,
    session: runtimeState.session,
    workflow: runtimeState.workflow,
  }
}
