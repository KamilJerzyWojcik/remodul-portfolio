import { startPwaLifecycle } from './pwaLifecycleService'

class FakeEventTarget<TEvents extends Record<string, unknown[]>> {
  private readonly listeners = new Map<keyof TEvents, Set<(...args: unknown[]) => void>>()

  addEventListener<K extends keyof TEvents>(type: K, listener: (...args: TEvents[K]) => void) {
    const existing = this.listeners.get(type) ?? new Set()
    existing.add(listener as (...args: unknown[]) => void)
    this.listeners.set(type, existing)
  }

  removeEventListener<K extends keyof TEvents>(type: K, listener: (...args: TEvents[K]) => void) {
    this.listeners.get(type)?.delete(listener as (...args: unknown[]) => void)
  }

  dispatch<K extends keyof TEvents>(type: K, ...args: TEvents[K]) {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(...args)
    }
  }
}

type FakeWorkerEvents = {
  statechange: []
}

type FakeRegistrationEvents = {
  updatefound: []
}

type FakeServiceWorkerContainerEvents = {
  controllerchange: []
}

type RefreshShellMessage = {
  type: 'REFRESH_APP_SHELL'
}

type SkipWaitingMessage = {
  type: 'SKIP_WAITING'
}

type WorkerMessage = RefreshShellMessage | SkipWaitingMessage

class FakeWorker extends FakeEventTarget<FakeWorkerEvents> {
  public state: ServiceWorkerState = 'installing'
  public readonly postMessage = vi.fn()

  setState(state: ServiceWorkerState) {
    this.state = state
    this.dispatch('statechange')
  }
}

class FakeController {
  public readonly postMessageMock = vi.fn<(message: WorkerMessage, transferOrOptions?: Transferable[] | StructuredSerializeOptions) => void>()

  postMessage(message: WorkerMessage, transferOrOptions?: Transferable[] | StructuredSerializeOptions) {
    this.postMessageMock(message, transferOrOptions)
  }
}

class FakeRegistration extends FakeEventTarget<FakeRegistrationEvents> {
  public waiting: FakeWorker | null = null
  public installing: FakeWorker | null = null
  public readonly update = vi.fn(async () => undefined)

  startInstalling(worker: FakeWorker) {
    this.installing = worker
    this.dispatch('updatefound')
  }
}

class FakeDocument extends FakeEventTarget<{ visibilitychange: [] }> {
  public visibilityState: DocumentVisibilityState = 'hidden'

  setVisibility(state: DocumentVisibilityState) {
    this.visibilityState = state
    this.dispatch('visibilitychange')
  }
}

class FakeServiceWorkerContainer extends FakeEventTarget<FakeServiceWorkerContainerEvents> {
  public controller: FakeController | null = new FakeController()
  public readonly register
  private readonly registration: FakeRegistration

  constructor(registration: FakeRegistration) {
    super()
    this.registration = registration
    this.register = vi.fn(async () => this.registration)
  }
}

function createVersionManifest(releaseId: string) {
  return {
    releaseId,
    gitSha: `${releaseId}-sha`,
    builtAtUtc: '2026-04-09T08:00:00.000Z',
  }
}

test('checks for updates on start, on foreground, and when a waiting worker already exists', async () => {
  vi.useFakeTimers()

  const registration = new FakeRegistration()
  const waitingWorker = new FakeWorker()
  registration.waiting = waitingWorker
  const serviceWorker = new FakeServiceWorkerContainer(registration)
  const documentLike = new FakeDocument()
  const onUpdateReady = vi.fn()

  const lifecycle = await startPwaLifecycle({
    serviceWorker,
    document: documentLike,
    now: () => Date.UTC(2026, 3, 9, 8, 0, 0),
    fetchVersionManifest: vi.fn(async () => createVersionManifest('release-next')),
    currentVersion: createVersionManifest('release-current'),
    onUpdateReady,
    onReloadRequested: vi.fn(),
  })

  expect(serviceWorker.register).toHaveBeenCalledWith('/service-worker.js', { scope: '/' })
  expect(registration.update).toHaveBeenCalledTimes(1)
  expect(onUpdateReady).toHaveBeenCalledWith(
    expect.objectContaining({
      reason: 'waiting-worker',
      releaseId: 'release-next',
      apply: expect.any(Function),
      dismiss: expect.any(Function),
    }),
  )

  documentLike.setVisibility('visible')
  await Promise.resolve()

  expect(registration.update).toHaveBeenCalledTimes(2)

  lifecycle.dispose()
})

test('surfaces a new-release prompt when the manifest changes without a waiting worker and reloads on confirmation', async () => {
  const registration = new FakeRegistration()
  const serviceWorker = new FakeServiceWorkerContainer(registration)
  const documentLike = new FakeDocument()
  const onReloadRequested = vi.fn()
  const onUpdateReady = vi.fn()

  serviceWorker.controller?.postMessageMock.mockImplementation((message, transfer) => {
    if (message.type !== 'REFRESH_APP_SHELL') {
      return
    }

    const [replyPort] = Array.isArray(transfer) ? transfer : []
    if (replyPort instanceof MessagePort) {
      replyPort.postMessage({ ok: true })
    }
  })

  await startPwaLifecycle({
    serviceWorker,
    document: documentLike,
    now: () => Date.UTC(2026, 3, 9, 8, 0, 0),
    fetchVersionManifest: vi.fn(async () => createVersionManifest('release-next')),
    currentVersion: createVersionManifest('release-current'),
    onUpdateReady,
    onReloadRequested,
  })

  expect(onUpdateReady).toHaveBeenCalledWith(
    expect.objectContaining({
      reason: 'new-release',
      releaseId: 'release-next',
      apply: expect.any(Function),
      dismiss: expect.any(Function),
    }),
  )

  const prompt = onUpdateReady.mock.calls.at(-1)?.[0]
  expect(prompt).toBeDefined()

  await prompt.apply()

  expect(onReloadRequested).toHaveBeenCalledTimes(1)
  expect(serviceWorker.controller?.postMessageMock).toHaveBeenCalledWith(
    { type: 'REFRESH_APP_SHELL' },
    expect.any(Array),
  )
})

test('falls back to a plain reload when there is no active service worker controller', async () => {
  const registration = new FakeRegistration()
  const serviceWorker = new FakeServiceWorkerContainer(registration)
  const documentLike = new FakeDocument()
  const onReloadRequested = vi.fn()
  const onUpdateReady = vi.fn()

  serviceWorker.controller = null

  await startPwaLifecycle({
    serviceWorker,
    document: documentLike,
    now: () => Date.UTC(2026, 3, 9, 8, 0, 0),
    fetchVersionManifest: vi.fn(async () => createVersionManifest('release-next')),
    currentVersion: createVersionManifest('release-current'),
    onUpdateReady,
    onReloadRequested,
  })

  const prompt = onUpdateReady.mock.calls.at(-1)?.[0]
  expect(prompt).toBeDefined()

  await prompt.apply()

  expect(onReloadRequested).toHaveBeenCalledTimes(1)
})

test('does not reload when the worker rejects the shell refresh request', async () => {
  const registration = new FakeRegistration()
  const serviceWorker = new FakeServiceWorkerContainer(registration)
  const documentLike = new FakeDocument()
  const onReloadRequested = vi.fn()
  const onUpdateReady = vi.fn()

  serviceWorker.controller?.postMessageMock.mockImplementation((message, transfer) => {
    if (message.type !== 'REFRESH_APP_SHELL') {
      return
    }

    const [replyPort] = Array.isArray(transfer) ? transfer : []
    if (replyPort instanceof MessagePort) {
      replyPort.postMessage({ ok: false })
    }
  })

  await startPwaLifecycle({
    serviceWorker,
    document: documentLike,
    now: () => Date.UTC(2026, 3, 9, 8, 0, 0),
    fetchVersionManifest: vi.fn(async () => createVersionManifest('release-next')),
    currentVersion: createVersionManifest('release-current'),
    onUpdateReady,
    onReloadRequested,
  })

  const prompt = onUpdateReady.mock.calls.at(-1)?.[0]
  expect(prompt).toBeDefined()

  await expect(prompt.apply()).rejects.toThrow('Unable to refresh the offline app shell.')
  expect(onReloadRequested).not.toHaveBeenCalled()
})

test('times out instead of reloading when the worker never acknowledges shell refresh', async () => {
  vi.useFakeTimers()

  const registration = new FakeRegistration()
  const serviceWorker = new FakeServiceWorkerContainer(registration)
  const documentLike = new FakeDocument()
  const onReloadRequested = vi.fn()
  const onUpdateReady = vi.fn()

  await startPwaLifecycle({
    serviceWorker,
    document: documentLike,
    now: () => Date.UTC(2026, 3, 9, 8, 0, 0),
    fetchVersionManifest: vi.fn(async () => createVersionManifest('release-next')),
    currentVersion: createVersionManifest('release-current'),
    onUpdateReady,
    onReloadRequested,
  })

  const prompt = onUpdateReady.mock.calls.at(-1)?.[0]
  expect(prompt).toBeDefined()

  const applyPromise = prompt.apply()
  const rejectionExpectation = expect(applyPromise).rejects.toThrow('Timed out while refreshing the offline app shell.')
  await vi.advanceTimersByTimeAsync(5000)

  await rejectionExpectation
  expect(onReloadRequested).not.toHaveBeenCalled()

  vi.useRealTimers()
})

test('surfaces a waiting worker after updatefound, applies SKIP_WAITING, and reloads on controllerchange', async () => {
  const registration = new FakeRegistration()
  const serviceWorker = new FakeServiceWorkerContainer(registration)
  const documentLike = new FakeDocument()
  const onReloadRequested = vi.fn()
  const onUpdateReady = vi.fn()

  await startPwaLifecycle({
    serviceWorker,
    document: documentLike,
    now: () => Date.UTC(2026, 3, 9, 8, 0, 0),
    fetchVersionManifest: vi.fn(async () => createVersionManifest('release-current')),
    currentVersion: createVersionManifest('release-current'),
    onUpdateReady,
    onReloadRequested,
  })

  const installingWorker = new FakeWorker()
  registration.startInstalling(installingWorker)
  registration.waiting = installingWorker
  installingWorker.setState('installed')
  await Promise.resolve()

  const prompt = onUpdateReady.mock.calls.at(-1)?.[0]
  expect(prompt).toBeDefined()
  expect(prompt.releaseId).toBe('release-current')

  await prompt.apply()

  expect(installingWorker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })

  serviceWorker.dispatch('controllerchange')

  expect(onReloadRequested).toHaveBeenCalledTimes(1)
})
