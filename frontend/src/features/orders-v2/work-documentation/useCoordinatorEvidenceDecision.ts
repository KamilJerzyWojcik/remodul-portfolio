import { useCallback, useEffect, useMemo, useState } from 'react'

type EvidenceDecisionPayload = { decision: 'approved' | 'rejected'; note?: string }

export type CoordinatorEvidenceDecisionApi = {
  decideOrderV2ForemanBeforeDecision: (orderId: string, payload: EvidenceDecisionPayload) => Promise<void>
  decideOrderV2ForemanAfterDecision: (orderId: string, payload: EvidenceDecisionPayload) => Promise<void>
}

export type CoordinatorEvidenceDecisionController = {
  canDecide: boolean
  isApproving: boolean
  isRejecting: boolean
  rejectNote: string
  rejectDisabled: boolean
  setRejectNote: (value: string) => void
  approve: () => Promise<void>
  reject: () => Promise<void>
}

type EvidenceDecisionFlow = 'before' | 'after'

type EvidenceDecisionArgs = {
  flow: EvidenceDecisionFlow
  orderId: string
  canDecide: boolean
  api: CoordinatorEvidenceDecisionApi
  refreshForemanWorkflow: () => Promise<unknown>
  refreshDetailsAndHistory: () => Promise<unknown>
}

type UseCoordinatorEvidenceDecisionArgs = {
  orderId: string
  canDecideBefore: boolean
  canDecideAfter: boolean
  api: CoordinatorEvidenceDecisionApi
  refreshForemanWorkflow: () => Promise<unknown>
  refreshDetailsAndHistory: () => Promise<unknown>
}

export function useCoordinatorEvidenceDecision({
  orderId,
  canDecideBefore,
  canDecideAfter,
  api,
  refreshForemanWorkflow,
  refreshDetailsAndHistory,
}: UseCoordinatorEvidenceDecisionArgs): {
  before: CoordinatorEvidenceDecisionController
  after: CoordinatorEvidenceDecisionController
} {
  const before = useEvidenceDecision({
    flow: 'before',
    orderId,
    canDecide: canDecideBefore,
    api,
    refreshForemanWorkflow,
    refreshDetailsAndHistory,
  })
  const after = useEvidenceDecision({
    flow: 'after',
    orderId,
    canDecide: canDecideAfter,
    api,
    refreshForemanWorkflow,
    refreshDetailsAndHistory,
  })

  return useMemo(() => ({ before, after }), [after, before])
}

function useEvidenceDecision({
  flow,
  orderId,
  canDecide,
  api,
  refreshForemanWorkflow,
  refreshDetailsAndHistory,
}: EvidenceDecisionArgs): CoordinatorEvidenceDecisionController {
  const [isApproving, setIsApproving] = useState(false)
  const [isRejecting, setIsRejecting] = useState(false)
  const [rejectNote, setRejectNote] = useState('')
  const rejectNoteValue = rejectNote.trim()
  const scopeKey = canDecide ? `${orderId}::${flow}::pending` : null

  useEffect(() => {
    setRejectNote('')
  }, [scopeKey])

  const approve = useCallback(async () => {
    if (!canDecide || isApproving) {
      return
    }

    setIsApproving(true)
    try {
      await submitDecision(api, flow, orderId, { decision: 'approved', note: '' })
      await refreshForemanWorkflow()
      await refreshDetailsAndHistory()
    } finally {
      setIsApproving(false)
    }
  }, [api, canDecide, flow, isApproving, orderId, refreshDetailsAndHistory, refreshForemanWorkflow])

  const reject = useCallback(async () => {
    if (!canDecide || isRejecting || rejectNoteValue.length === 0) {
      return
    }

    setIsRejecting(true)
    try {
      await submitDecision(api, flow, orderId, {
        decision: 'rejected',
        note: rejectNoteValue,
      })
      setRejectNote('')
      await refreshForemanWorkflow()
      await refreshDetailsAndHistory()
    } finally {
      setIsRejecting(false)
    }
  }, [api, canDecide, flow, isRejecting, orderId, refreshDetailsAndHistory, refreshForemanWorkflow, rejectNoteValue])

  return useMemo(() => ({
    canDecide,
    isApproving,
    isRejecting,
    rejectNote,
    rejectDisabled: isRejecting || rejectNoteValue.length === 0,
    setRejectNote,
    approve,
    reject,
  }), [approve, canDecide, isApproving, isRejecting, reject, rejectNote, rejectNoteValue.length])
}

function submitDecision(
  api: CoordinatorEvidenceDecisionApi,
  flow: EvidenceDecisionFlow,
  orderId: string,
  payload: EvidenceDecisionPayload,
): Promise<void> {
  return flow === 'before'
    ? api.decideOrderV2ForemanBeforeDecision(orderId, payload)
    : api.decideOrderV2ForemanAfterDecision(orderId, payload)
}
