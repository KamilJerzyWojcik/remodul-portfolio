import { apiRequest } from '../../shared/api/apiClient'
import type { OrdersRealtimeEvent } from './ordersRealtime'

export async function listOrdersRealtimeEvents(afterEventId: number,
  signal?: AbortSignal,
): Promise<OrdersRealtimeEvent[]> {
  return apiRequest<OrdersRealtimeEvent[]>(`/api/orders-v2/realtime/events?afterEventId=${afterEventId}`, {
    method: 'GET',
    signal,
  })
}
