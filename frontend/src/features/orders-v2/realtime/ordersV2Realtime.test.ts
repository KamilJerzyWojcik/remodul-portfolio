import { API_BASE_URL, BROWSER_SURFACE_HEADER_NAME, BROWSER_SURFACE_HEADER_VALUE } from '../../../shared/api/apiClient'
import { createOrdersV2RealtimeConnection } from './ordersV2Realtime'

const signalrMocks = vi.hoisted(() => ({
  startMock: vi.fn(),
  stopMock: vi.fn(),
  invokeMock: vi.fn(),
  onMock: vi.fn(),
  onReconnectedMock: vi.fn(),
  withUrlMock: vi.fn(),
  withAutomaticReconnectMock: vi.fn(),
  configureLoggingMock: vi.fn(),
  buildMock: vi.fn(),
}))

vi.mock('@microsoft/signalr', () => {
  const builder = {
    withUrl: (...args: unknown[]) => {
      signalrMocks.withUrlMock(...args)
      return builder
    },
    withAutomaticReconnect: (...args: unknown[]) => {
      signalrMocks.withAutomaticReconnectMock(...args)
      return builder
    },
    configureLogging: (...args: unknown[]) => {
      signalrMocks.configureLoggingMock(...args)
      return builder
    },
    build: signalrMocks.buildMock,
  }

  return {
    HubConnectionBuilder: vi.fn(function HubConnectionBuilder() {
      return builder
    }),
    HttpTransportType: {
      WebSockets: 1,
      ServerSentEvents: 2,
      LongPolling: 4,
    },
    LogLevel: {
      None: 'none',
      Warning: 'warning',
    },
  }
})

describe('createOrdersV2RealtimeConnection', () => {
  beforeEach(() => {
    signalrMocks.startMock.mockReset()
    signalrMocks.stopMock.mockReset()
    signalrMocks.invokeMock.mockReset()
    signalrMocks.onMock.mockReset()
    signalrMocks.onReconnectedMock.mockReset()
    signalrMocks.withUrlMock.mockReset()
    signalrMocks.withAutomaticReconnectMock.mockReset()
    signalrMocks.configureLoggingMock.mockReset()
    signalrMocks.buildMock.mockReset()

    signalrMocks.startMock.mockResolvedValue(undefined)
    signalrMocks.stopMock.mockResolvedValue(undefined)
    signalrMocks.invokeMock.mockResolvedValue(undefined)

    signalrMocks.buildMock.mockReturnValue({
      start: signalrMocks.startMock,
      stop: signalrMocks.stopMock,
      invoke: signalrMocks.invokeMock,
      on: signalrMocks.onMock,
      onreconnected: signalrMocks.onReconnectedMock,
    })
  })

  test('starts connection, subscribes order stream and resubscribes after reconnect', async () => {
    let orderChangedHandler: ((event: { orderId: string; changeKind: string }) => void) | null = null
    let reconnectedHandler: (() => Promise<void> | void) | null = null
    signalrMocks.onMock.mockImplementation((_eventName: string, handler: (event: { orderId: string; changeKind: string }) => void) => {
      orderChangedHandler = handler
    })
    signalrMocks.onReconnectedMock.mockImplementation((handler: () => Promise<void> | void) => {
      reconnectedHandler = handler
    })
    const onOrderChanged = vi.fn()

    const connection = createOrdersV2RealtimeConnection()
    await connection.start('order-1', onOrderChanged)

    expect(signalrMocks.withUrlMock).toHaveBeenCalledWith(
      `${API_BASE_URL}/hubs/orders-v2`,
      {
        transport: 4,
        headers: {
          [BROWSER_SURFACE_HEADER_NAME]: BROWSER_SURFACE_HEADER_VALUE,
        },
      },
    )
    const options = signalrMocks.withUrlMock.mock.calls[0][1] as Record<string, unknown>
    expect(options.accessTokenFactory).toBeUndefined()
    expect(signalrMocks.withAutomaticReconnectMock).toHaveBeenCalledWith([0, 2000, 10000, 30000])
    expect(signalrMocks.startMock).toHaveBeenCalledTimes(1)
    expect(signalrMocks.invokeMock).toHaveBeenCalledWith('SubscribeOrder', 'order-1')

    if (orderChangedHandler === null) {
      throw new Error('order changed handler was not registered')
    }

    const registeredOrderChangedHandler = orderChangedHandler as (event: { orderId: string; changeKind: string }) => void

    registeredOrderChangedHandler({ orderId: 'order-1', changeKind: 'workflow' })
    expect(onOrderChanged).toHaveBeenCalledWith({
      orderId: 'order-1',
      changeKind: 'workflow',
      workflowVersion: null,
      workDocumentationFingerprint: null,
      occurredAtUtc: undefined,
    })

    if (reconnectedHandler === null) {
      throw new Error('reconnected handler was not registered')
    }

    const registeredReconnectedHandler = reconnectedHandler as () => Promise<void> | void

    await registeredReconnectedHandler()
    expect(signalrMocks.invokeMock).toHaveBeenNthCalledWith(2, 'SubscribeOrder', 'order-1')

    await connection.stop()
    expect(signalrMocks.stopMock).toHaveBeenCalledTimes(1)
  })

  test('starts connection, subscribes actor inbox stream and resubscribes after reconnect', async () => {
    let orderChangedHandler: ((event: { orderId: string; changeKind: string }) => void) | null = null
    let reconnectedHandler: (() => Promise<void> | void) | null = null
    signalrMocks.onMock.mockImplementation((_eventName: string, handler: (event: { orderId: string; changeKind: string }) => void) => {
      orderChangedHandler = handler
    })
    signalrMocks.onReconnectedMock.mockImplementation((handler: () => Promise<void> | void) => {
      reconnectedHandler = handler
    })
    const onOrderChanged = vi.fn()

    const connection = createOrdersV2RealtimeConnection()
    await connection.startActorInbox(onOrderChanged)

    expect(signalrMocks.withUrlMock).toHaveBeenCalledWith(
      `${API_BASE_URL}/hubs/orders-v2`,
      {
        transport: 4,
        headers: {
          [BROWSER_SURFACE_HEADER_NAME]: BROWSER_SURFACE_HEADER_VALUE,
        },
      },
    )
    const options = signalrMocks.withUrlMock.mock.calls[0][1] as Record<string, unknown>
    expect(options.accessTokenFactory).toBeUndefined()
    expect(signalrMocks.withAutomaticReconnectMock).toHaveBeenCalledWith([0, 2000, 10000, 30000])
    expect(signalrMocks.startMock).toHaveBeenCalledTimes(1)
    expect(signalrMocks.invokeMock).toHaveBeenCalledWith('SubscribeActorInbox')

    if (orderChangedHandler === null) {
      throw new Error('order changed handler was not registered')
    }

    const registeredOrderChangedHandler = orderChangedHandler as (event: { orderId: string; changeKind: string }) => void

    registeredOrderChangedHandler({ orderId: 'order-1', changeKind: 'workflow' })
    expect(onOrderChanged).toHaveBeenCalledWith({
      orderId: 'order-1',
      changeKind: 'workflow',
      workflowVersion: null,
      workDocumentationFingerprint: null,
      occurredAtUtc: undefined,
    })

    if (reconnectedHandler === null) {
      throw new Error('reconnected handler was not registered')
    }

    const registeredReconnectedHandler = reconnectedHandler as () => Promise<void> | void

    await registeredReconnectedHandler()
    expect(signalrMocks.invokeMock).toHaveBeenNthCalledWith(2, 'SubscribeActorInbox')

    await connection.stop()
    expect(signalrMocks.stopMock).toHaveBeenCalledTimes(1)
  })

  test('normalizes PascalCase SignalR payload before forwarding it to the app', async () => {
    let orderChangedHandler: ((event: unknown) => void) | null = null
    signalrMocks.onMock.mockImplementation((_eventName: string, handler: (event: unknown) => void) => {
      orderChangedHandler = handler
    })
    const onOrderChanged = vi.fn()

    const connection = createOrdersV2RealtimeConnection()
    await connection.start('order-1', onOrderChanged)

    if (orderChangedHandler === null) {
      throw new Error('order changed handler was not registered')
    }

    const registeredOrderChangedHandler = orderChangedHandler as (event: unknown) => void
    registeredOrderChangedHandler({
      OrderId: 'order-1',
      ChangeKind: 'workflow',
      WorkflowVersion: 7,
      OccurredAtUtc: '2026-03-20T08:00:00.000Z',
    })

    expect(onOrderChanged).toHaveBeenCalledWith({
      orderId: 'order-1',
      changeKind: 'workflow',
      workflowVersion: 7,
      workDocumentationFingerprint: null,
      occurredAtUtc: '2026-03-20T08:00:00.000Z',
    })
  })

  test('defers stopping SignalR until an in-flight start finishes', async () => {
    let resolveStart: () => void = () => {}
    signalrMocks.startMock.mockReturnValue(new Promise<void>((resolve) => {
      resolveStart = resolve
    }))

    const connection = createOrdersV2RealtimeConnection()
    const startPromise = connection.start('order-1', vi.fn())

    expect(signalrMocks.startMock).toHaveBeenCalledTimes(1)

    const stopPromise = connection.stop()

    expect(signalrMocks.stopMock).not.toHaveBeenCalled()
    expect(signalrMocks.invokeMock).not.toHaveBeenCalled()

    resolveStart()
    await Promise.all([startPromise, stopPromise])

    expect(signalrMocks.stopMock).toHaveBeenCalledTimes(1)
    expect(signalrMocks.invokeMock).not.toHaveBeenCalled()
  })

  test('propagates start failures that were not caused by local cancellation', async () => {
    signalrMocks.startMock.mockRejectedValue(new Error('start failed'))

    const connection = createOrdersV2RealtimeConnection()

    await expect(connection.start('order-1', vi.fn())).rejects.toThrow('start failed')
    expect(signalrMocks.invokeMock).not.toHaveBeenCalled()
    expect(signalrMocks.stopMock).not.toHaveBeenCalled()
  })
})
