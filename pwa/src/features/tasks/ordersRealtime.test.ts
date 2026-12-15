import { beforeEach, describe, expect, test, vi } from 'vitest'
import { BROWSER_SURFACE_HEADER_NAME, BROWSER_SURFACE_HEADER_VALUE } from '../../shared/api/apiClient'
import { buildOrdersRealtimeConnectionOptions, createOrdersRealtimeConnection } from './ordersRealtime'

const {
  buildMock,
  configureLoggingMock,
  connectionInvokeMock,
  connectionOffMock,
  connectionOnMock,
  connectionSendMock,
  connectionStartMock,
  connectionStopMock,
  withAutomaticReconnectMock,
  withUrlMock,
} = vi.hoisted(() => {
  const builder = {
    withUrl: vi.fn(),
    withAutomaticReconnect: vi.fn(),
    configureLogging: vi.fn(),
    build: vi.fn(),
  }
  builder.withUrl.mockReturnValue(builder)
  builder.withAutomaticReconnect.mockReturnValue(builder)
  builder.configureLogging.mockReturnValue(builder)

  return {
    buildMock: builder.build,
    configureLoggingMock: builder.configureLogging,
    connectionInvokeMock: vi.fn(),
    connectionOffMock: vi.fn(),
    connectionOnMock: vi.fn(),
    connectionSendMock: vi.fn(),
    connectionStartMock: vi.fn(),
    connectionStopMock: vi.fn(),
    withAutomaticReconnectMock: builder.withAutomaticReconnect,
    withUrlMock: builder.withUrl,
    builder,
  }
})

vi.mock('@microsoft/signalr', () => {
  class HubConnectionBuilder {
    withUrl = withUrlMock
    withAutomaticReconnect = withAutomaticReconnectMock
    configureLogging = configureLoggingMock
    build = buildMock
  }

  return {
    HubConnectionBuilder,
    HttpTransportType: {
      WebSockets: 1,
      ServerSentEvents: 2,
      LongPolling: 4,
    },
    LogLevel: {
      None: 0,
      Warning: 3,
    },
  }
})

describe('createOrdersRealtimeConnection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    connectionStartMock.mockResolvedValue(undefined)
    connectionInvokeMock.mockResolvedValue(undefined)
    connectionSendMock.mockResolvedValue(undefined)
    connectionStopMock.mockResolvedValue(undefined)
    buildMock.mockReturnValue({
      on: connectionOnMock,
      onreconnected: vi.fn(),
      onreconnecting: vi.fn(),
      onclose: vi.fn(),
      start: connectionStartMock,
      invoke: connectionInvokeMock,
      send: connectionSendMock,
      off: connectionOffMock,
      stop: connectionStopMock,
    })
  })

  test('uses cookie-authenticated SignalR options without exposing bearer token in local runtime', async () => {
    const connection = createOrdersRealtimeConnection()

    await connection.start({
      onOrderChanged: vi.fn(),
    })

    expect(withUrlMock).toHaveBeenCalledWith(
      '/hubs/orders-v2',
      {
        headers: {
          [BROWSER_SURFACE_HEADER_NAME]: BROWSER_SURFACE_HEADER_VALUE,
        },
      },
    )

    const options = withUrlMock.mock.calls[0][1] as {
      accessTokenFactory?: () => string
      headers: Record<string, string>
      transport?: number
    }
    expect(options.accessTokenFactory).toBeUndefined()
    expect(options.headers[BROWSER_SURFACE_HEADER_NAME]).toBe(BROWSER_SURFACE_HEADER_VALUE)
    expect(options.transport).toBeUndefined()
    // Inbox membership is established server-side via OnConnectedAsync auto-join; the client only
    // issues a Ping readiness barrier and never a SubscribeActorInbox round-trip.
    expect(connectionInvokeMock).toHaveBeenCalledWith('Ping')
    expect(connectionSendMock).not.toHaveBeenCalledWith('SubscribeActorInbox')
  })

  test('keeps production LongPolling available for Firebase-hosted browser realtime', () => {
    const options = buildOrdersRealtimeConnectionOptions({ forceLongPolling: true })

    expect(options).toEqual({
      headers: {
        [BROWSER_SURFACE_HEADER_NAME]: BROWSER_SURFACE_HEADER_VALUE,
      },
      transport: 4,
    })
  })

  test('subscribes to an order group through the hub method', async () => {
    const connection = createOrdersRealtimeConnection()

    await connection.start({
      onOrderChanged: vi.fn(),
    })
    await connection.subscribeOrder('order-1')

    expect(connectionSendMock).toHaveBeenCalledWith('SubscribeOrder', 'order-1')
  })
})
