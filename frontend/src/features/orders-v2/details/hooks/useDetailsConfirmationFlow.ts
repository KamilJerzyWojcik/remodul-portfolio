import { useMemo, useState } from 'react'

export type OrdersV2DetailsConfirmationIntent =
  | null
  | 'approveException'
  | 'rejectException'
  | 'startExecution'
  | 'markExecutionDone'
  | 'cancelOrder'

type OrdersV2DetailsConfirmationActions = {
  approveException: () => Promise<unknown> | unknown
  rejectException: () => Promise<unknown> | unknown
  startExecution: () => Promise<unknown> | unknown
  markExecutionDone: () => Promise<unknown> | unknown
  cancelOrder: () => Promise<unknown> | unknown
}

export function useDetailsConfirmationFlow({
  isCancelAfterSla,
  actions,
}: {
  isCancelAfterSla: boolean
  actions: OrdersV2DetailsConfirmationActions
}) {
  const [confirmationIntent, setConfirmationIntent] = useState<OrdersV2DetailsConfirmationIntent>(null)

  const confirmationCopy = useMemo(() => {
    switch (confirmationIntent) {
      case 'approveException':
        return {
          actionId: 'approve-exception',
          title: 'Potwierdz akceptacje wyjatku',
          description: 'Akceptacja wyjatku odblokuje dalszy przebieg zlecenia.',
        }
      case 'rejectException':
        return {
          actionId: 'reject-exception',
          title: 'Potwierdz odrzucenie wyjatku',
          description: 'Odrzucenie wyjatku zatrzyma zlecenie.',
        }
      case 'startExecution':
        return {
          actionId: 'start-execution',
          title: 'Potwierdz przejscie do realizacji',
          description: 'Zmiana statusu uruchomi etap realizacji operacyjnej.',
        }
      case 'markExecutionDone':
        return {
          actionId: 'mark-execution-done',
          title: 'Potwierdz zakonczenie realizacji',
          description: 'Po tej akcji zlecenie przejdzie do etapu wystawiania faktury.',
        }
      case 'cancelOrder':
        return {
          actionId: 'cancel-order',
          title: 'Potwierdz odwolanie zlecenia',
          description: isCancelAfterSla
            ? 'Uwaga: zlecenie jest po SLA, grozi kara 72h po odwolaniu.'
            : 'Odwolanie zatrzymuje zlecenie i konczy jego dalsza obsluge.',
        }
      default:
        return null
    }
  }, [confirmationIntent, isCancelAfterSla])

  function openConfirmation(intent: Exclude<OrdersV2DetailsConfirmationIntent, null>) {
    setConfirmationIntent(intent)
  }

  function closeConfirmation() {
    setConfirmationIntent(null)
  }

  async function confirmCriticalAction() {
    const intent = confirmationIntent
    if (!intent) return

    setConfirmationIntent(null)

    switch (intent) {
      case 'approveException':
        await actions.approveException()
        break
      case 'rejectException':
        await actions.rejectException()
        break
      case 'startExecution':
        await actions.startExecution()
        break
      case 'markExecutionDone':
        await actions.markExecutionDone()
        break
      case 'cancelOrder':
        await actions.cancelOrder()
        break
    }
  }

  return {
    confirmationCopy,
    openConfirmation,
    closeConfirmation,
    confirmCriticalAction,
  }
}
