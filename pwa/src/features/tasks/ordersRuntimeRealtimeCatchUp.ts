import { useEffect } from 'react'
import { isSessionLossApiError } from '../../shared/api/apiClient'
import type { AuthStatus, SessionTrust } from '../auth/AuthContext'
import type { OrdersRealtimeStatus } from './OrdersRealtimeProvider'
import type { OrdersRealtimeEvent } from './ordersRealtime'
import { shouldRunOrdersRealtimeCatchUp } from './ordersRuntimeRealtimeSync'
import { listOrdersRealtimeEvents } from './realtimeEventsApi'

export type OrdersRealtimeCatchUpSessionLossHandler = (mode?: 'generic' | 'reconnect') => void

export type UseOrdersRealtimeCatchUpOptions = {
  ownerKey: string | null
  isOnline: boolean
  authStatus: AuthStatus
  sessionTrust: SessionTrust
  isHydrated: boolean
  realtimeStatus: OrdersRealtimeStatus
  reconnectVersion: number
  getAfterEventId: () => number
  onEvents: (events: readonly OrdersRealtimeEvent[]) => void
  onSessionLoss: OrdersRealtimeCatchUpSessionLossHandler
}

export function useOrdersRealtimeCatchUp({
  authStatus,
  getAfterEventId,
  isHydrated,
  isOnline,
  onEvents,
  onSessionLoss,
  ownerKey,
  reconnectVersion,
  realtimeStatus,
  sessionTrust,
}: UseOrdersRealtimeCatchUpOptions) {
  useEffect(() => {
    if (
      !ownerKey
      || !isOnline
      || authStatus !== 'authenticated'
      || sessionTrust !== 'verified'
      || !isHydrated
      || !shouldRunOrdersRealtimeCatchUp(realtimeStatus)
    ) {
      return undefined
    }

    const controller = new AbortController()

    void listOrdersRealtimeEvents(getAfterEventId(), controller.signal)
      .then((events) => {
        if (!controller.signal.aborted) {
          onEvents(events)
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted && isSessionLossApiError(error)) {
          onSessionLoss('reconnect')
        }
      })

    return () => {
      controller.abort()
    }
  }, [
    authStatus,
    getAfterEventId,
    isHydrated,
    isOnline,
    onEvents,
    onSessionLoss,
    ownerKey,
    reconnectVersion,
    realtimeStatus,
    sessionTrust,
  ])
}
