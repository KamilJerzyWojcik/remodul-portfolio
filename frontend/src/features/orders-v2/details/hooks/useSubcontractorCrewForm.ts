import { useMemo, useState } from 'react'
import { useAbortableEffect } from '../../../../shared/hooks/useAbortableEffect'
import { isApiError } from '../../../auth/authErrors'
import * as ordersV2Api from '../../ordersV2Api'
import {
  readPayloadGuid,
  readPayloadGuidList,
} from '../utils/detailsPayloadReaders'

type OrdersV2SubcontractorCrewApi = Pick<
  typeof ordersV2Api,
  'completeOrderV2Crew' | 'listOrderWorkers'
>

function workerLabel(worker: ordersV2Api.OrdersV2Worker): string {
  return `${worker.firstName} ${worker.lastName}`
}

type CrewDraftState = {
  orderId: string
  foremanWorkerId: string
  workerIds: string[]
  isWorkersDropdownOpen: boolean
  isEditing: boolean
  error: string | null
  completed: boolean
}

export function useSubcontractorCrewForm({
  orderId,
  isSubcontractor,
  details,
  history,
  refreshDetailsAndHistory,
  api = ordersV2Api,
}: {  orderId: string
  isSubcontractor: boolean
  details: ordersV2Api.OrdersV2State | null
  history: ordersV2Api.OrdersV2HistoryItem[]
  refreshDetailsAndHistory: () => Promise<void>
  api?: OrdersV2SubcontractorCrewApi
}) {
  const [workers, setWorkers] = useState<ordersV2Api.OrdersV2Worker[]>([])
  const [draftState, setDraftState] = useState<CrewDraftState | null>(null)

  const crewCompletion = useMemo(() => {
    const completionEntry = history.find((entry) => entry.eventType === 'CrewCompletedBySubcontractor')
    return {
      foremanWorkerId: readPayloadGuid(completionEntry?.payload ?? null, 'foremanWorkerId'),
      workerIds: readPayloadGuidList(completionEntry?.payload ?? null, 'workerIds'),
    }
  }, [history])
  const baseCompleted = Boolean(details && isSubcontractor && details.crewStatus === 'Completed')
  const baseState = useMemo<CrewDraftState>(
    () => ({
      orderId,
      foremanWorkerId: baseCompleted ? crewCompletion.foremanWorkerId : '',
      workerIds: baseCompleted ? crewCompletion.workerIds : [],
      isWorkersDropdownOpen: false,
      isEditing: !baseCompleted,
      error: null,
      completed: baseCompleted,
    }),
    [baseCompleted, crewCompletion.foremanWorkerId, crewCompletion.workerIds, orderId],
  )
  const state = draftState?.orderId === orderId ? draftState : baseState

  function updateDraftState(updater: (current: CrewDraftState) => CrewDraftState) {
    setDraftState((current) => {
      const currentState = current?.orderId === orderId ? current : baseState
      return updater(currentState)
    })
  }

  useAbortableEffect((signal) => {
    if (!isSubcontractor || !orderId) {
      setWorkers([])
      return
    }

    api
      .listOrderWorkers(orderId)
      .then((items) => {
        if (signal.aborted) return
        setWorkers(items)
      })
      .catch(() => {
        if (signal.aborted) return
        setWorkers([])
      })
  }, [api, isSubcontractor, orderId])

  const selectedWorkers = useMemo(
    () => workers.filter((worker) => state.workerIds.includes(worker.workerId)),
    [state.workerIds, workers],
  )

  const foremanLabel = useMemo(() => {
    if (!state.foremanWorkerId) return '-'
    const worker = workers.find((item) => item.workerId === state.foremanWorkerId)
    return worker ? workerLabel(worker) : state.foremanWorkerId
  }, [state.foremanWorkerId, workers])

  const workerLabels = useMemo(() => {
    if (state.workerIds.length === 0) return '-'
    return state.workerIds
      .map((workerId) => {
        const worker = workers.find((item) => item.workerId === workerId)
        return worker ? workerLabel(worker) : workerId
      })
      .join(', ')
  }, [state.workerIds, workers])

  function toggleWorkersDropdown() {
    updateDraftState((current) => ({
      ...current,
      isWorkersDropdownOpen: !current.isWorkersDropdownOpen,
    }))
  }

  function setForemanWorkerId(nextForemanWorkerId: string) {
    updateDraftState((current) => ({
      ...current,
      foremanWorkerId: nextForemanWorkerId,
    }))
  }

  function toggleWorker(workerId: string) {
    updateDraftState((current) => {
      if (current.workerIds.includes(workerId)) {
        const nextWorkerIds = current.workerIds.filter((id) => id !== workerId)
        return {
          ...current,
          workerIds: nextWorkerIds,
          foremanWorkerId: nextWorkerIds.includes(current.foremanWorkerId) ? current.foremanWorkerId : '',
        }
      }

      return {
        ...current,
        workerIds: [...current.workerIds, workerId],
      }
    })
  }

  function enterEditMode() {
    updateDraftState((current) => ({
      ...current,
      error: null,
      completed: false,
      isEditing: true,
    }))
  }

  async function confirmCrew() {
    const currentState = state
    updateDraftState((current) => ({
      ...current,
      error: null,
      completed: false,
    }))

    try {
      await api.completeOrderV2Crew(
        orderId,
        currentState.foremanWorkerId,
        currentState.workerIds,
      )
      updateDraftState((current) => ({
        ...current,
        error: null,
        completed: true,
        isEditing: false,
        isWorkersDropdownOpen: false,
      }))
      await refreshDetailsAndHistory()
      return true
    } catch (err: unknown) {
      const nextError = isApiError(err)
        ? (err.code ?? `HTTP_${err.status}`)
        : err instanceof Error && err.message.trim().length > 0
          ? err.message
          : 'UNKNOWN_ERROR'

      updateDraftState((current) => ({
        ...current,
        error: nextError,
      }))

      return false
    }
  }

  return {
    workers,
    foremanWorkerId: state.foremanWorkerId,
    setForemanWorkerId,
    workerIds: state.workerIds,
    isWorkersDropdownOpen: state.isWorkersDropdownOpen,
    isEditing: state.isEditing,
    error: state.error,
    completed: state.completed,
    selectedWorkers,
    foremanLabel,
    workerLabels,
    toggleWorkersDropdown,
    toggleWorker,
    enterEditMode,
    confirmCrew,
  }
}
