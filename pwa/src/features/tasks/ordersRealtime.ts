import { HubConnectionBuilder, HttpTransportType, LogLevel } from '@microsoft/signalr'
import { API_BASE_URL, BROWSER_SURFACE_HEADER_NAME, BROWSER_SURFACE_HEADER_VALUE } from '../../shared/api/apiClient'

export type OrdersRealtimeEvent = {
  eventId?: number | null
  orderId: string
  changeKind: string
  workflowVersion?: number | null
  workDocumentationFingerprint?: string | null
  occurredAtUtc?: string
}

type OrdersRealtimeStartOptions = {
  onOrderChanged: (event: OrdersRealtimeEvent) => void
  onClosed?: () => void
  onReconnected?: () => void | Promise<void>
  onReconnecting?: () => void
}

export type OrdersRealtimeConnection = {
  subscribeOrder: (orderId: string) => Promise<void>
  start: (options: OrdersRealtimeStartOptions) => Promise<void>
  stop: () => Promise<void>
}

type OrdersRealtimeConnectionOptions = {
  headers: Record<string, string>
  transport?: HttpTransportType
}

function shouldUseProductionLongPolling() {
  const hostname = globalThis.location?.hostname ?? ''
  const isLocalHost = hostname === '' || hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1'
  return import.meta.env.PROD && !isLocalHost
}

export function buildOrdersRealtimeConnectionOptions(options: { forceLongPolling?: boolean } = {}): OrdersRealtimeConnectionOptions {
  const connectionOptions: OrdersRealtimeConnectionOptions = {
    headers: {
      [BROWSER_SURFACE_HEADER_NAME]: BROWSER_SURFACE_HEADER_VALUE,
    },
  }

  if (options.forceLongPolling ?? shouldUseProductionLongPolling()) {
    connectionOptions.transport = HttpTransportType.LongPolling
  }

  return connectionOptions
}

function readStringProperty(source: Record<string, unknown>, camelCase: string, pascalCase: string): string | undefined {
  const value = source[camelCase] ?? source[pascalCase]
  return typeof value === 'string' ? value : undefined
}

function readNullableStringProperty(
  source: Record<string, unknown>,
  camelCase: string,
  pascalCase: string,
): string | null | undefined {
  const value = source[camelCase] ?? source[pascalCase]
  if (value == null) {
    return null
  }

  return typeof value === 'string' ? value : undefined
}

function readNullableNumberProperty(
  source: Record<string, unknown>,
  camelCase: string,
  pascalCase: string,
): number | null | undefined {
  const value = source[camelCase] ?? source[pascalCase]
  if (value == null) {
    return null
  }

  return typeof value === 'number' ? value : undefined
}

function normalizeOrdersRealtimeEvent(rawEvent: unknown): OrdersRealtimeEvent {
  if (!rawEvent || typeof rawEvent !== 'object') {
    return {
      orderId: '',
      changeKind: '',
      workflowVersion: null,
      workDocumentationFingerprint: null,
      occurredAtUtc: undefined,
    }
  }

  const source = rawEvent as Record<string, unknown>
  return {
    eventId: readNullableNumberProperty(source, 'eventId', 'EventId'),
    orderId: readStringProperty(source, 'orderId', 'OrderId') ?? '',
    changeKind: readStringProperty(source, 'changeKind', 'ChangeKind') ?? '',
    workflowVersion: readNullableNumberProperty(source, 'workflowVersion', 'WorkflowVersion'),
    workDocumentationFingerprint: readNullableStringProperty(source, 'workDocumentationFingerprint', 'WorkDocumentationFingerprint'),
    occurredAtUtc: readStringProperty(source, 'occurredAtUtc', 'OccurredAtUtc'),
  }
}

export function createOrdersRealtimeConnection(): OrdersRealtimeConnection {
  let connection: ReturnType<HubConnectionBuilder['build']> | null = null

  return {
    async subscribeOrder(orderId: string) {
      if (!connection) {
        return
      }

      await connection.send('SubscribeOrder', orderId)
    },
    async start({ onClosed, onOrderChanged, onReconnected, onReconnecting }) {
      await this.stop()

      const nextConnection = new HubConnectionBuilder()
        .withUrl(`${API_BASE_URL}/hubs/orders-v2`, buildOrdersRealtimeConnectionOptions())
        .withAutomaticReconnect([0, 2000, 10000, 30000])
        .configureLogging(LogLevel.None)
        .build()

      connection = nextConnection

      nextConnection.on('OrderChanged', (rawEvent: unknown) => {
        if (connection !== nextConnection) {
          return
        }

        onOrderChanged(normalizeOrdersRealtimeEvent(rawEvent))
      })

      nextConnection.onreconnected(async () => {
        if (connection !== nextConnection) {
          return
        }

        // The hub re-runs OnConnectedAsync on every (re)connect and auto-joins this account's group
        // server-side, so no client-side inbox subscription is needed. Ping is a readiness barrier
        // that resolves only after OnConnectedAsync (and thus the auto-join) has completed.
        await nextConnection.invoke('Ping')
        await onReconnected?.()
      })

      nextConnection.onreconnecting(() => {
        if (connection !== nextConnection) {
          return
        }

        onReconnecting?.()
      })

      nextConnection.onclose(() => {
        if (connection !== nextConnection) {
          return
        }

        onClosed?.()
      })

      await nextConnection.start()
      // Server-side auto-join (OnConnectedAsync) puts this connection in its acct group; Ping is a
      // readiness barrier confirming that completed before we rely on live events.
      await nextConnection.invoke('Ping')
    },
    async stop() {
      if (!connection) {
        return
      }

      const currentConnection = connection
      connection = null
      currentConnection.off('OrderChanged')
      await currentConnection.stop()
    },
  }
}
