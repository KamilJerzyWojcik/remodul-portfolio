import type { Dispatch, SetStateAction } from 'react'
import { isApiError } from '../../../auth/authErrors'
import * as ordersV2Api from '../../ordersV2Api'

type OrdersV2WorkflowTransition =
  | 'StartExecution'
  | 'MarkExecutionDone'
  | 'MarkInvoiceIssued'
  | 'CloseOrder'
  | 'CancelOrder'

type OrdersV2WorkflowDecision = 'Approved' | 'Rejected'

type OrdersV2WorkflowActionsApi = Pick<
  typeof ordersV2Api,
  'decideOrderV2Exception' | 'transitionOrderV2'
>

function errorCodeFromUnknown(err: unknown): string {
  if (isApiError(err)) {
    return err.code ?? 'UNKNOWN_ERROR'
  }

  if (
    typeof err === 'object'
    && err !== null
    && 'code' in err
    && typeof (err as { code?: unknown }).code === 'string'
  ) {
    return (err as { code: string }).code
  }

  return 'UNKNOWN_ERROR'
}

export function useDetailsWorkflowActions({
  orderId,
  canIssueInvoice,
  setDetails,
  refreshDetailsAndHistory,
  setSettlementError,
  setIsSavingSettlement,
  api = ordersV2Api,
}: {  orderId: string
  canIssueInvoice: boolean
  setDetails: Dispatch<SetStateAction<ordersV2Api.OrdersV2State | null>>
  refreshDetailsAndHistory: () => Promise<void>
  setSettlementError: Dispatch<SetStateAction<string | null>>
  setIsSavingSettlement: Dispatch<SetStateAction<boolean>>
  api?: OrdersV2WorkflowActionsApi
}) {
  async function runTransition(action: OrdersV2WorkflowTransition) {
    setSettlementError(null)
    setIsSavingSettlement(true)

    try {
      const updated = await api.transitionOrderV2(orderId, action)
      setDetails(updated)
      await refreshDetailsAndHistory()
    } catch (err: unknown) {
      setSettlementError(errorCodeFromUnknown(err))
    } finally {
      setIsSavingSettlement(false)
    }
  }

  async function runExceptionDecision(decision: OrdersV2WorkflowDecision) {
    setSettlementError(null)

    try {
      const updated = await api.decideOrderV2Exception(orderId, decision)
      setDetails(updated)
      await refreshDetailsAndHistory()
    } catch (err: unknown) {
      setSettlementError(errorCodeFromUnknown(err))
    }
  }

  return {
    startExecution: async () => runTransition('StartExecution'),
    markExecutionDone: async () => runTransition('MarkExecutionDone'),
    markInvoiceIssued: async () => {
      if (!canIssueInvoice) {
        return
      }

      await runTransition('MarkInvoiceIssued')
    },
    closeOrder: async () => runTransition('CloseOrder'),
    cancelOrder: async () => runTransition('CancelOrder'),
    approveException: async () => runExceptionDecision('Approved'),
    rejectException: async () => runExceptionDecision('Rejected'),
  }
}
