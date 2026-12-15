import type React from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@remodul/ui-web'
import { useI18n } from '../../i18n/I18nProvider'
import {
  PWA_STORAGE_KEYS,
  getUpdateDismissedStorageKey,
  readPwaStateValue,
  removePwaStateValue,
  writePwaStateValue,
} from '../../shared/pwaStorage'
import { CURRENT_PWA_VERSION, fetchLatestPwaVersion } from '../../shared/pwaVersion'
import { startPwaLifecycle, type PwaUpdatePrompt } from '../app-update/pwaLifecycleService'
import { getPushPermissionPromptState } from '../push-permission/pushPermissionPolicy'
import {
  checkWebPushAvailability,
  getPushChannelsForOrdersRole,
  isIosDevice,
  isStandalonePwa,
  isWebPushSupported,
  requestPushPermissionAndSubscribe,
  syncExistingPushSubscriptionSilently,
} from '../push-permission/pushPermissionService'
import { useAuth } from '../auth/AuthContext'
import { PwaRuntimeContext, type PwaRuntimeContextValue } from './PwaRuntimeContext'
import { RuntimeNoticeCard } from './RuntimePromptSurface'

const slowPushPermissionMs = 15_000
const locationChangeEventName = 'remodul:pwa-location-change'

let patchedHistoryUsers = 0
let originalPushState: History['pushState'] | null = null
let originalReplaceState: History['replaceState'] | null = null

type RuntimePushPromptState =
  | { kind: 'hidden' }
  | { kind: 'readyToAsk' }
  | { kind: 'waitingForBrowserPermission' }
  | { kind: 'slowBrowserPermission' }
  | { kind: 'failed' }
  | { kind: 'settingsRequired' }
  | { kind: 'installRequired' }

async function readTimestamp(key: string) {
  const value = await readPwaStateValue<string | number>(key)
  if (!value) {
    return null
  }

  const parsed = typeof value === 'number' ? value : Number.parseInt(value, 10)
  return Number.isNaN(parsed) ? null : parsed
}

async function getLivePushPromptState(nowUtcMs: number): Promise<RuntimePushPromptState> {
  const promptState = getPushPermissionPromptState({
    supported: isWebPushSupported(),
    permission: typeof Notification === 'undefined' ? 'default' : Notification.permission,
    isIos: isIosDevice(),
    isStandalone: isStandalonePwa(),
    nowUtcMs,
    defaultDismissedAtUtcMs: await readTimestamp(PWA_STORAGE_KEYS.pushDefaultDismissedAt),
    deniedDismissedAtUtcMs: await readTimestamp(PWA_STORAGE_KEYS.pushDeniedDismissedAt),
  })

  if (promptState.kind === 'enable') {
    const availability = await checkWebPushAvailability()
    return availability.kind === 'available'
      ? { kind: 'readyToAsk' }
      : { kind: 'hidden' }
  }

  if (promptState.kind === 'settings') {
    return { kind: 'settingsRequired' }
  }

  if (promptState.kind === 'ios-install') {
    return { kind: 'installRequired' }
  }

  return { kind: 'hidden' }
}

function currentPathname(): string {
  return typeof window === 'undefined' ? '' : window.location.pathname
}

function isCriticalFieldWorkPath(pathname: string): boolean {
  return /^\/tasks\/[^/]+\/?$/.test(pathname)
    || /^\/tasks\/[^/]+\/modernization-protocol\/photos\/?$/.test(pathname)
    || /^\/tasks\/[^/]+\/workflow(?:\/.*)?\/?$/.test(pathname)
    || /^\/tasks\/[^/]+\/objects\/[^/]+(?:\/receipt\/[^/]+)?\/?$/.test(pathname)
}

function subscribeToPathnameChanges(onChange: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => undefined
  }

  const dispatchLocationChange = () => {
    window.dispatchEvent(new Event(locationChangeEventName))
  }

  if (patchedHistoryUsers === 0) {
    originalPushState = window.history.pushState
    originalReplaceState = window.history.replaceState

    window.history.pushState = function pushState(...args) {
      originalPushState?.apply(window.history, args)
      dispatchLocationChange()
    } as History['pushState']

    window.history.replaceState = function replaceState(...args) {
      originalReplaceState?.apply(window.history, args)
      dispatchLocationChange()
    } as History['replaceState']
  }

  patchedHistoryUsers += 1
  window.addEventListener('popstate', onChange)
  window.addEventListener(locationChangeEventName, onChange)

  return () => {
    window.removeEventListener('popstate', onChange)
    window.removeEventListener(locationChangeEventName, onChange)
    patchedHistoryUsers = Math.max(0, patchedHistoryUsers - 1)

    if (patchedHistoryUsers === 0 && originalPushState && originalReplaceState) {
      window.history.pushState = originalPushState
      window.history.replaceState = originalReplaceState
      originalPushState = null
      originalReplaceState = null
    }
  }
}

export function PwaRuntimeProvider({ children }: { children: React.ReactNode }) {
  const { t } = useI18n()
  const { status, session, sessionTrust } = useAuth()
  const [pathname, setPathname] = useState(currentPathname)
  const [pushPrompt, setPushPrompt] = useState<RuntimePushPromptState>({ kind: 'hidden' })
  const [pushError, setPushError] = useState<string | null>(null)
  const [updatePrompt, setUpdatePrompt] = useState<PwaUpdatePrompt | null>(null)
  const [isApplyingUpdate, setIsApplyingUpdate] = useState(false)
  const [applyUpdateError, setApplyUpdateError] = useState<string | null>(null)
  const updateDismissedInSessionRef = useRef<Set<string>>(new Set())
  const pushRequestIdRef = useRef(0)
  const shouldRenderRuntimePrompts = status === 'authenticated'
  const verifiedSession = status === 'authenticated' && sessionTrust === 'verified'
    ? session ?? null
    : null
  const pushChannels = useMemo(
    () => getPushChannelsForOrdersRole(verifiedSession?.ordersRole),
    [verifiedSession?.ordersRole],
  )
  const shouldSuppressPushPrompt = isCriticalFieldWorkPath(pathname)

  useEffect(() => subscribeToPathnameChanges(() => {
    setPathname(currentPathname())
  }), [])

  useEffect(() => {
    if (!shouldSuppressPushPrompt) {
      return
    }

    pushRequestIdRef.current += 1
    setPushError(null)
    setPushPrompt({ kind: 'hidden' })
  }, [shouldSuppressPushPrompt])

  useEffect(() => {
    let cancelled = false

    if (!shouldRenderRuntimePrompts) {
      setPushPrompt({ kind: 'hidden' })
      return () => {
        cancelled = true
      }
    }

    void (async () => {
      const nextPrompt = await getLivePushPromptState(Date.now())
      if (!cancelled) {
        setPushPrompt(nextPrompt)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [shouldRenderRuntimePrompts, shouldSuppressPushPrompt])

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return undefined
    }

    let isDisposed = false
    let dispose: () => void = () => undefined

    const getPromptStorageKey = (prompt: PwaUpdatePrompt) => getUpdateDismissedStorageKey(prompt.releaseId, prompt.reason)
    const getPromptSessionKey = (prompt: PwaUpdatePrompt) => `${prompt.releaseId}:${prompt.reason}`

    const shouldShowUpdatePrompt = async (prompt: PwaUpdatePrompt) => {
      if (updateDismissedInSessionRef.current.has(getPromptSessionKey(prompt))) {
        return false
      }

      return (await readPwaStateValue(getPromptStorageKey(prompt))) === null
    }

    void startPwaLifecycle({
      serviceWorker: navigator.serviceWorker,
      document,
      currentVersion: CURRENT_PWA_VERSION,
      fetchVersionManifest: () => fetchLatestPwaVersion(),
      now: () => Date.now(),
      onUpdateReady: (prompt) => {
        void (async () => {
          if (!isDisposed && await shouldShowUpdatePrompt(prompt)) {
            setApplyUpdateError(null)
            setIsApplyingUpdate(false)
            setUpdatePrompt(prompt)
          }
        })()
      },
      onReloadRequested: () => {
        window.location.reload()
      },
    }).then((lifecycle) => {
      dispose = lifecycle.dispose
    })

    return () => {
      isDisposed = true
      dispose()
    }
  }, [])

  useEffect(() => {
    if (!verifiedSession || typeof window === 'undefined' || typeof document === 'undefined') {
      return undefined
    }

    let disposed = false
    let syncInFlight = false

    const runSilentSync = () => {
      if (disposed || syncInFlight) {
        return
      }

      syncInFlight = true
      void syncExistingPushSubscriptionSilently({
        channels: pushChannels,
        force: pushChannels.length > 1,
      })
        .catch(() => undefined)
        .finally(() => {
          syncInFlight = false
        })
    }

    const syncWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        runSilentSync()
      }
    }

    runSilentSync()
    window.addEventListener('online', runSilentSync)
    document.addEventListener('visibilitychange', syncWhenVisible)

    return () => {
      disposed = true
      window.removeEventListener('online', runSilentSync)
      document.removeEventListener('visibilitychange', syncWhenVisible)
    }
  }, [pushChannels, verifiedSession])

  const dismissPushPrompt = () => {
    pushRequestIdRef.current += 1

    const storageKey = pushPrompt.kind === 'settingsRequired'
      ? PWA_STORAGE_KEYS.pushDeniedDismissedAt
      : PWA_STORAGE_KEYS.pushDefaultDismissedAt

    void writePwaStateValue(storageKey, String(Date.now()))
    setPushError(null)
    setPushPrompt({ kind: 'hidden' })
  }

  const enablePushNotifications = async () => {
    if (!verifiedSession) {
      setPushPrompt({ kind: 'failed' })
      setPushError(t('push.error'))
      return
    }

    const requestId = pushRequestIdRef.current + 1
    pushRequestIdRef.current = requestId

    setPushPrompt({ kind: 'waitingForBrowserPermission' })
    setPushError(null)

    const slowTimerId = setTimeout(() => {
      if (pushRequestIdRef.current !== requestId) {
        return
      }

      setPushPrompt((current) => current.kind === 'waitingForBrowserPermission'
        ? { kind: 'slowBrowserPermission' }
        : current)
    }, slowPushPermissionMs)

    try {
      const permission = await requestPushPermissionAndSubscribe({ channels: pushChannels })
      clearTimeout(slowTimerId)

      if (pushRequestIdRef.current !== requestId) {
        return
      }

      if (permission === 'granted') {
        await removePwaStateValue(PWA_STORAGE_KEYS.pushDefaultDismissedAt)
        await removePwaStateValue(PWA_STORAGE_KEYS.pushDeniedDismissedAt)
        setPushPrompt({ kind: 'hidden' })
        return
      }

      if (permission === 'denied') {
        setPushPrompt({ kind: 'settingsRequired' })
        return
      }

      setPushPrompt(await getLivePushPromptState(Date.now()))
    } catch {
      clearTimeout(slowTimerId)

      if (pushRequestIdRef.current !== requestId) {
        return
      }

      setPushPrompt({ kind: 'failed' })
      setPushError(t('push.error'))
    }
  }

  const dismissUpdatePrompt = useCallback(() => {
    if (!updatePrompt) {
      return
    }

    updateDismissedInSessionRef.current.add(`${updatePrompt.releaseId}:${updatePrompt.reason}`)
    void writePwaStateValue(getUpdateDismissedStorageKey(updatePrompt.releaseId, updatePrompt.reason), '1')
    updatePrompt.dismiss()
    setApplyUpdateError(null)
    setIsApplyingUpdate(false)
    setUpdatePrompt(null)
  }, [updatePrompt])

  const applyUpdate = useCallback(async () => {
    if (!updatePrompt) {
      return
    }

    setApplyUpdateError(null)
    setIsApplyingUpdate(true)

    try {
      await removePwaStateValue(getUpdateDismissedStorageKey(updatePrompt.releaseId, updatePrompt.reason))
      await updatePrompt.apply()
    } catch {
      setApplyUpdateError(t('update.applyError'))
    } finally {
      setIsApplyingUpdate(false)
    }
  }, [t, updatePrompt])

  const renderPushPrompt = () => {
    if (!shouldRenderRuntimePrompts || shouldSuppressPushPrompt || updatePrompt || pushPrompt.kind === 'hidden') {
      return null
    }

    const title = pushPrompt.kind === 'installRequired' ? t('push.iosInstallTitle') : t('push.title')
    const description = pushPrompt.kind === 'installRequired'
      ? t('push.iosInstallBody')
      : pushPrompt.kind === 'settingsRequired'
        ? t('push.settingsBody')
        : pushPrompt.kind === 'waitingForBrowserPermission'
          ? t('push.waitingBrowserBody')
          : pushPrompt.kind === 'slowBrowserPermission'
            ? t('push.slowBrowserBody')
            : t('push.enableBody')
    const canRequestPushPermission = pushPrompt.kind === 'readyToAsk'
      || pushPrompt.kind === 'waitingForBrowserPermission'
      || pushPrompt.kind === 'slowBrowserPermission'
      || pushPrompt.kind === 'failed'
    const isWaitingForBrowserPermission = pushPrompt.kind === 'waitingForBrowserPermission'
    const enableLabel = pushPrompt.kind === 'slowBrowserPermission' || pushPrompt.kind === 'failed'
      ? t('push.retryAction')
      : t('push.enableAction')

    return (
      <RuntimeNoticeCard
        testId="pwa-push-permission-dialog"
        title={title}
        description={description}
        footer={(
          <>
            {canRequestPushPermission ? (
              <Button
                testId="pwa-push-enable"
                className="touch-target-48"
                onClick={() => void enablePushNotifications()}
                disabled={isWaitingForBrowserPermission}
                loading={isWaitingForBrowserPermission}
              >
                {enableLabel}
              </Button>
            ) : null}

            <Button
              testId="pwa-push-dismiss"
              className="touch-target-48"
              variant="secondary"
              onClick={dismissPushPrompt}
            >
              {pushPrompt.kind === 'settingsRequired' ? t('push.settingsDismiss') : t('push.laterAction')}
            </Button>
          </>
        )}
      >
        {pushError ? <p className="text-sm text-danger-accent">{pushError}</p> : null}
      </RuntimeNoticeCard>
    )
  }

  const runtimeContextValue = useMemo<PwaRuntimeContextValue>(() => ({
    updatePrompt: shouldRenderRuntimePrompts ? updatePrompt : null,
    isApplyingUpdate,
    applyUpdateError,
    applyUpdate,
    dismissUpdatePrompt,
  }), [
    applyUpdate,
    applyUpdateError,
    dismissUpdatePrompt,
    isApplyingUpdate,
    shouldRenderRuntimePrompts,
    updatePrompt,
  ])

  return (
    <PwaRuntimeContext.Provider value={runtimeContextValue}>
      {children}
      {renderPushPrompt()}
    </PwaRuntimeContext.Provider>
  )
}
