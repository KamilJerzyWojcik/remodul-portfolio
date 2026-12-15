import { useEffect, useRef } from 'react'
import { createOrdersV2RealtimeConnection } from '../realtime/ordersV2Realtime'

export function useCoordinatorOrderRealtime(
  orderId: string | undefined,
  reload: () => Promise<void>,
  onError: (errorKey: string) => void,
) {
  const reloadRef = useRef(reload)
  const onErrorRef = useRef(onError)

  useEffect(() => {
    reloadRef.current = reload
  }, [reload])

  useEffect(() => {
    onErrorRef.current = onError
  }, [onError])

  useEffect(() => {
    if (!orderId) return

    let disposed = false
    let reloading = false
    let queued = false
    const connection = createOrdersV2RealtimeConnection()

    async function runReload() {
      if (disposed) return
      if (reloading) {
        queued = true
        return
      }

      reloading = true
      try {
        do {
          queued = false
          await reloadRef.current()
        } while (queued && !disposed)
      } catch {
        if (!disposed) {
          onErrorRef.current('ordersV2.coordinatorFlow.errors.realtimeReloadFailed')
        }
      } finally {
        reloading = false
      }
    }

    void connection.start(orderId, (event) => {
      if (event.orderId !== orderId) return
      void runReload()
    }).catch(() => {
      if (!disposed) {
        onErrorRef.current('ordersV2.coordinatorFlow.errors.realtimeDisconnected')
      }
    })

    return () => {
      disposed = true
      void connection.stop()
    }
  }, [orderId])
}
