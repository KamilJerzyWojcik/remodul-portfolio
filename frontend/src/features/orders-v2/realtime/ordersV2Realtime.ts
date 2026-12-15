import { HubConnectionBuilder, HttpTransportType, LogLevel } from '@microsoft/signalr'
import { API_BASE_URL, BROWSER_SURFACE_HEADER_NAME, BROWSER_SURFACE_HEADER_VALUE } from '../../../shared/api/apiClient'

export type OrdersV2RealtimeEvent = {
  orderId: string
  changeKind: string
  workflowVersion?: number | null
  workDocumentationFingerprint?: string | null
  occurredAtUtc?: string
}

export type OrdersV2RealtimeConnection = {
  start: (orderId: string, onOrderChanged: (event: OrdersV2RealtimeEvent) => void) => Promise<void>
  startActorInbox: (onOrderChanged: (event: OrdersV2RealtimeEvent) => void) => Promise<void>
  stop: () => Promise<void>
}

type SignalRConnection = ReturnType<HubConnectionBuilder['build']>
type RealtimeSubscription =
  | { kind: 'order'; orderId: string }
  | { kind: 'actorInbox' }

type ActiveOrdersV2RealtimeConnection = {
  connection: SignalRConnection
  subscription: RealtimeSubscription
  onOrderChanged: (event: OrdersV2RealtimeEvent) => void
  cancelled: boolean
  started: boolean
  startPromise: Promise<void> | null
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

function normalizeOrdersV2RealtimeEvent(rawEvent: unknown): OrdersV2RealtimeEvent {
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
    orderId: readStringProperty(source, 'orderId', 'OrderId') ?? '',
    changeKind: readStringProperty(source, 'changeKind', 'ChangeKind') ?? '',
    workflowVersion: readNullableNumberProperty(source, 'workflowVersion', 'WorkflowVersion'),
    workDocumentationFingerprint: readNullableStringProperty(source, 'workDocumentationFingerprint', 'WorkDocumentationFingerprint'),
    occurredAtUtc: readStringProperty(source, 'occurredAtUtc', 'OccurredAtUtc'),
  }
}

export function createOrdersV2RealtimeConnection(): OrdersV2RealtimeConnection {
  let activeConnection: ActiveOrdersV2RealtimeConnection | null = null

  async function subscribeCurrent(record: ActiveOrdersV2RealtimeConnection) {
    if (activeConnection !== record || record.cancelled) return

    if (record.subscription.kind === 'order') {
      await record.connection.invoke('SubscribeOrder', record.subscription.orderId)
      return
    }

    await record.connection.invoke('SubscribeActorInbox')
  }

  async function stopRecord(record: ActiveOrdersV2RealtimeConnection) {
    record.cancelled = true
    if (activeConnection === record) {
      activeConnection = null
    }

    if (record.startPromise && !record.started) {
      try {
        await record.startPromise
      } catch {
        return
      }
      return
    }

    if (record.started) {
      record.started = false
      await record.connection.stop()
    }
  }

  async function startSubscription(
    subscription: RealtimeSubscription,
    onOrderChanged: (event: OrdersV2RealtimeEvent) => void,
  ) {
    if (activeConnection) {
      await stopRecord(activeConnection)
    }

    const connection = new HubConnectionBuilder()
      .withUrl(`${API_BASE_URL}/hubs/orders-v2`, {
        transport: HttpTransportType.LongPolling,
        headers: {
          [BROWSER_SURFACE_HEADER_NAME]: BROWSER_SURFACE_HEADER_VALUE,
        },
      })
      .withAutomaticReconnect([0, 2000, 10000, 30000])
      .configureLogging(LogLevel.None)
      .build()
    const record: ActiveOrdersV2RealtimeConnection = {
      connection,
      subscription,
      onOrderChanged,
      cancelled: false,
      started: false,
      startPromise: null,
    }

    activeConnection = record
    connection.on('OrderChanged', (event: unknown) => {
      if (activeConnection !== record || record.cancelled) return

      record.onOrderChanged(normalizeOrdersV2RealtimeEvent(event))
    })
    connection.onreconnected(async () => {
      await subscribeCurrent(record)
    })

    const startPromise = (async () => {
      await connection.start()
      record.started = true

      if (activeConnection !== record || record.cancelled) {
        record.started = false
        await connection.stop()
        return
      }

      await subscribeCurrent(record)
    })()

    record.startPromise = startPromise
    try {
      await startPromise
    } finally {
      if (record.startPromise === startPromise) {
        record.startPromise = null
      }
    }
  }

  return {
    async start(orderId, onOrderChanged) {
      await startSubscription({ kind: 'order', orderId }, onOrderChanged)
    },
    async startActorInbox(onOrderChanged) {
      await startSubscription({ kind: 'actorInbox' }, onOrderChanged)
    },
    async stop() {
      if (!activeConnection) return

      await stopRecord(activeConnection)
    },
  }
}
