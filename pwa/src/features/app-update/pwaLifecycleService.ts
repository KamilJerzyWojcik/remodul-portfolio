import type { AppVersionManifest } from '../../shared/pwaVersion'

type ListenerTarget<TEventName extends string> = {
  addEventListener: (type: TEventName, listener: () => void) => void
  removeEventListener: (type: TEventName, listener: () => void) => void
}

type WaitingWorker = Pick<ServiceWorker, 'postMessage'>
type ServiceWorkerControllerLike = Pick<ServiceWorker, 'postMessage'>
type RefreshAppShellAck = { ok?: boolean }

type ServiceWorkerRegistrationLike = ListenerTarget<'updatefound'> & {
  waiting: WaitingWorker | null
  installing: (Pick<ServiceWorker, 'state'> & ListenerTarget<'statechange'>) | null
  update: () => Promise<unknown>
}

type ServiceWorkerContainerLike = ListenerTarget<'controllerchange'> & {
  controller: ServiceWorkerControllerLike | null
  register: (scriptURL: string, options: { scope: string }) => Promise<ServiceWorkerRegistrationLike>
}

type DocumentLike = ListenerTarget<'visibilitychange'> & {
  visibilityState: DocumentVisibilityState
}

export type PwaUpdatePromptReason = 'waiting-worker' | 'new-release'

export type PwaUpdatePrompt = {
  reason: PwaUpdatePromptReason
  releaseId: string
  apply: () => Promise<void>
  dismiss: () => void
}

const REFRESH_APP_SHELL_TIMEOUT_MS = 5000

async function refreshOfflineAppShell(
  controller: ServiceWorkerControllerLike,
  timeoutMs = REFRESH_APP_SHELL_TIMEOUT_MS,
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const channel = new MessageChannel()
    const timeoutHandle = window.setTimeout(() => {
      channel.port1.close()
      reject(new Error('Timed out while refreshing the offline app shell.'))
    }, timeoutMs)

    channel.port1.onmessage = (event: MessageEvent<RefreshAppShellAck>) => {
      window.clearTimeout(timeoutHandle)
      channel.port1.close()

      if (event.data?.ok === true) {
        resolve()
        return
      }

      reject(new Error('Unable to refresh the offline app shell.'))
    }

    try {
      controller.postMessage({ type: 'REFRESH_APP_SHELL' }, [channel.port2])
    } catch {
      window.clearTimeout(timeoutHandle)
      channel.port1.close()
      reject(new Error('Unable to refresh the offline app shell.'))
    }
  })
}

type StartPwaLifecycleOptions = {
  serviceWorker?: ServiceWorkerContainerLike
  document?: DocumentLike
  currentVersion: AppVersionManifest
  fetchVersionManifest: () => Promise<AppVersionManifest | null>
  now: () => number
  onUpdateReady: (prompt: PwaUpdatePrompt) => void
  onReloadRequested: () => void
  intervalMs?: number
}

export async function startPwaLifecycle(options: StartPwaLifecycleOptions): Promise<{ dispose: () => void }> {
  const {
    serviceWorker,
    document,
    currentVersion,
    fetchVersionManifest,
    onUpdateReady,
    onReloadRequested,
    intervalMs = 60 * 60 * 1000,
  } = options

  if (!serviceWorker) {
    return { dispose: () => undefined }
  }

  const registration = await serviceWorker.register('/service-worker.js', { scope: '/' })
  const cleanups: Array<() => void> = []
  const intervalHandle = window.setInterval(() => {
    void refreshRegistration()
  }, intervalMs)
  let latestKnownVersion = currentVersion

  const emitWaitingWorker = () => {
    if (!serviceWorker.controller || !registration.waiting) {
      return
    }

    onUpdateReady({
      reason: 'waiting-worker',
      releaseId: latestKnownVersion.releaseId,
      apply: async () => {
        registration.waiting?.postMessage({ type: 'SKIP_WAITING' })
      },
      dismiss: () => undefined,
    })
  }

  const emitNewRelease = (releaseId: string) => {
    onUpdateReady({
      reason: 'new-release',
      releaseId,
      apply: async () => {
        if (serviceWorker.controller) {
          await refreshOfflineAppShell(serviceWorker.controller)
        }

        onReloadRequested()
      },
      dismiss: () => undefined,
    })
  }

  const refreshRegistration = async () => {
    try {
      await registration.update()
    } catch {
      // Preview and first-install service workers can briefly reject update() while
      // the registration is still settling. Treat that as a transient no-op.
    }
    const remoteVersion = await fetchVersionManifest()
    if (remoteVersion) {
      latestKnownVersion = remoteVersion
    }

    if (remoteVersion && remoteVersion.releaseId !== currentVersion.releaseId && registration.waiting) {
      emitWaitingWorker()
      return
    }

    if (registration.waiting) {
      emitWaitingWorker()
      return
    }

    if (remoteVersion && remoteVersion.releaseId !== currentVersion.releaseId) {
      emitNewRelease(remoteVersion.releaseId)
    }
  }

  const handleUpdateFound = () => {
    const installing = registration.installing
    if (!installing) {
      return
    }

    const handleStateChange = () => {
      const workerState = installing as Pick<ServiceWorker, 'state'>
      if (workerState.state === 'installed' && serviceWorker.controller) {
        void (async () => {
          const remoteVersion = await fetchVersionManifest()
          if (remoteVersion) {
            latestKnownVersion = remoteVersion
          }

          emitWaitingWorker()
        })()
      }
    }

    installing.addEventListener('statechange', handleStateChange)
    cleanups.push(() => installing.removeEventListener('statechange', handleStateChange))
  }

  const handleControllerChange = () => {
    onReloadRequested()
  }

  const handleVisibilityChange = () => {
    if (document?.visibilityState === 'visible') {
      void refreshRegistration()
    }
  }

  registration.addEventListener('updatefound', handleUpdateFound)
  cleanups.push(() => registration.removeEventListener('updatefound', handleUpdateFound))

  serviceWorker.addEventListener('controllerchange', handleControllerChange)
  cleanups.push(() => serviceWorker.removeEventListener('controllerchange', handleControllerChange))

  if (document) {
    document.addEventListener('visibilitychange', handleVisibilityChange)
    cleanups.push(() => document.removeEventListener('visibilitychange', handleVisibilityChange))
  }

  cleanups.push(() => {
    window.clearInterval(intervalHandle)
  })

  await refreshRegistration()

  return {
    dispose: () => {
      for (const cleanup of cleanups.splice(0, cleanups.length)) {
        cleanup()
      }
    },
  }
}
