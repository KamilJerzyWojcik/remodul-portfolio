import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, clearCsrfTokenCache, isAbortError, isSessionLossApiError } from '../../shared/api/apiClient'
import { useOptionalPwaBootstrap } from '../../providers/PwaBootstrapProvider'
import { createAuthBroadcastChannel } from './authBroadcast'
import { isAllowedPwaAccount } from './authAccess'
import { me, login as loginRequest, logout as logoutRequest } from './authApi'
import { clearAuthLoginNotice, writeAuthLoginNotice } from './authLoginNotice'
import {
  clearStoredAuthSession,
  writeStoredAuthSession,
} from './authStorage'
import type { LoginResponse, MeResponse, PwaAuthSession } from './authTypes'
import { AuthContext, type AuthContextValue, type AuthStatus, type SessionTrust } from './AuthContext'

type RestoreMode = 'cold' | 'replacement' | 'manual' | 'reconnect'

type RestoreContext = {
  mode: RestoreMode
  previousSession: PwaAuthSession | null
  previousStatus: AuthStatus
  previousTrust: SessionTrust
}

export type AuthProviderInitialState = {
  session: PwaAuthSession | null
  verifySession?: boolean
}

type AuthProviderProps = {
  children: React.ReactNode
  initialState?: Partial<AuthProviderInitialState>
}

const SESSION_LIVENESS_HEARTBEAT_MS = 30 * 60 * 1000
const SESSION_LIVENESS_MIN_VISIBLE_CHECK_INTERVAL_MS = 60 * 1000

function mapSession(response: LoginResponse | MeResponse): PwaAuthSession {
  return {
    accountId: response.accountId,
    accountKind: response.accountKind,
    role: response.role,
    tenantRole: response.tenantRole,
    ordersRole: response.ordersRole ?? null,
    tenantAccountId: response.tenantAccountId ?? response.accountId,
    companyName: response.companyName,
    displayName: response.displayName ?? null,
  }
}

function readCachedSession(storedSession: PwaAuthSession | null): PwaAuthSession | null {
  if (
    !storedSession
    || !isAllowedPwaAccount(storedSession.accountKind, storedSession.ordersRole ?? null)
  ) {
    return null
  }

  return storedSession
}

function createRoleNotAllowedError() {
  return new ApiError('This account cannot access the PWA.', 403, 'ROLE_NOT_ALLOWED')
}

function isUnauthorizedApiError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401
}

function isBrowserOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine
}

function isDocumentVisible(): boolean {
  return typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'
}

function areSessionsSemanticallyEqual(left: PwaAuthSession | null, right: PwaAuthSession | null): boolean {
  if (left === right) {
    return true
  }

  if (!left || !right) {
    return false
  }

  return (
    left.accountId === right.accountId
    && left.tenantAccountId === right.tenantAccountId
    && left.accountKind === right.accountKind
    && left.role === right.role
    && (left.tenantRole ?? null) === (right.tenantRole ?? null)
    && (left.ordersRole ?? null) === (right.ordersRole ?? null)
    && left.companyName === right.companyName
    && (left.displayName ?? null) === (right.displayName ?? null)
  )
}

function createInitialAuthState(input: AuthProviderInitialState) {
  const cachedSession = readCachedSession(input.session)
  const shouldVerifySession = input.verifySession === true || !!cachedSession

  return {
    session: cachedSession,
    status: shouldVerifySession ? (cachedSession ? 'authenticated' : 'loading') : ('anonymous' as AuthStatus),
    sessionTrust: cachedSession ? ('cached' as SessionTrust) : ('none' as SessionTrust),
    shouldVerifySession,
  }
}

export function AuthProvider({ children, initialState }: AuthProviderProps) {
  const bootstrap = useOptionalPwaBootstrap()
  const bootstrapState = initialState ?? {
    session: bootstrap?.snapshot.authSession ?? null,
    verifySession: !!bootstrap?.snapshot.authSession,
  }
  const initialAuthState = createInitialAuthState({
    session: bootstrapState.session ?? null,
    verifySession: bootstrapState.verifySession,
  })

  const [session, setSession] = useState<PwaAuthSession | null>(() => initialAuthState.session)
  const [status, setStatus] = useState<AuthStatus>(() => initialAuthState.status)
  const [sessionTrust, setSessionTrust] = useState<SessionTrust>(() => initialAuthState.sessionTrust)
  const [restoreAttempt, setRestoreAttempt] = useState(0)
  const restoreGenerationRef = useRef(0)
  const restoreControllerRef = useRef<AbortController | null>(null)
  const sessionRef = useRef<PwaAuthSession | null>(initialAuthState.session)
  const statusRef = useRef<AuthStatus>(initialAuthState.status)
  const sessionTrustRef = useRef<SessionTrust>(initialAuthState.sessionTrust)
  const shouldVerifySessionRef = useRef(initialAuthState.shouldVerifySession)
  const persistedSessionRef = useRef<PwaAuthSession | null>(initialAuthState.session)
  const persistQueueRef = useRef<Promise<void>>(Promise.resolve())
  const wasOfflineRef = useRef(typeof navigator !== 'undefined' ? !navigator.onLine : false)
  const lastSilentSessionCheckAtRef = useRef(0)
  const broadcastChannelRef = useRef<ReturnType<typeof createAuthBroadcastChannel> | null>(null)
  const restoreContextRef = useRef<RestoreContext>({
    mode: 'cold',
    previousSession: initialAuthState.session,
    previousStatus: initialAuthState.status,
    previousTrust: initialAuthState.sessionTrust,
  })

  useEffect(() => {
    sessionRef.current = session
    statusRef.current = status
    sessionTrustRef.current = sessionTrust
  }, [session, sessionTrust, status])

  const cancelRestoreSession = useCallback(() => {
    restoreGenerationRef.current += 1
    restoreControllerRef.current?.abort()
    restoreControllerRef.current = null
  }, [])

  const persistSessionSnapshot = useCallback((nextSession: PwaAuthSession | null) => {
    shouldVerifySessionRef.current = nextSession !== null
    persistedSessionRef.current = nextSession

    persistQueueRef.current = persistQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        if (nextSession) {
          await writeStoredAuthSession(nextSession)
        } else {
          await clearStoredAuthSession()
        }
      })
  }, [])

  const clearSession = useCallback((options: { persist?: boolean; broadcast?: boolean } = {}) => {
    cancelRestoreSession()
    clearCsrfTokenCache()

    if (options.persist !== false) {
      persistSessionSnapshot(null)
    } else {
      shouldVerifySessionRef.current = false
      persistedSessionRef.current = null
    }

    sessionRef.current = null
    statusRef.current = 'anonymous'
    sessionTrustRef.current = 'none'
    setSession(null)
    setStatus('anonymous')
    setSessionTrust('none')

    if (options.broadcast !== false) {
      broadcastChannelRef.current?.post({ type: 'logout' })
    }
  }, [cancelRestoreSession, persistSessionSnapshot])

  const clearSessionForConfirmedLoss = useCallback(() => {
    void writeAuthLoginNotice({ kind: 'session-expired-work-preserved' })
    clearSession()
  }, [clearSession])

  const applySession = useCallback((
    next: PwaAuthSession,
    trust: SessionTrust,
    options: { persist?: boolean; broadcast?: boolean } = {},
  ) => {
    if (options.persist !== false) {
      persistSessionSnapshot(next)
    } else {
      shouldVerifySessionRef.current = true
      persistedSessionRef.current = next
    }

    sessionRef.current = next
    statusRef.current = 'authenticated'
    sessionTrustRef.current = trust
    setSession(next)
    setStatus('authenticated')
    setSessionTrust(trust)

    if (trust === 'verified') {
      lastSilentSessionCheckAtRef.current = Date.now()
    }

    if (options.broadcast !== false && (trust === 'cached' || trust === 'verified')) {
      broadcastChannelRef.current?.post({
        type: 'session-replaced',
        session: next,
        trust,
      })
    }
  }, [persistSessionSnapshot])

  const showNeutralRestoreState = useCallback(() => {
    shouldVerifySessionRef.current = true
    persistedSessionRef.current = null
    sessionRef.current = null
    statusRef.current = 'loading'
    sessionTrustRef.current = 'none'
    setSession(null)
    setStatus('loading')
    setSessionTrust('none')
  }, [])

  const requestRestoreSession = useCallback((mode: RestoreMode = 'cold') => {
    if (!shouldVerifySessionRef.current) {
      clearSession({ persist: false, broadcast: false })
      return
    }

    restoreContextRef.current = {
      mode,
      previousSession: sessionRef.current,
      previousStatus: statusRef.current,
      previousTrust: sessionTrustRef.current,
    }

    cancelRestoreSession()
    setRestoreAttempt((value) => value + 1)
  }, [cancelRestoreSession, clearSession])

  const requestSilentSessionCheck = useCallback((mode: RestoreMode = 'manual') => {
    if (!shouldVerifySessionRef.current || !isBrowserOnline() || !isDocumentVisible()) {
      return
    }

    const now = Date.now()
    if (now - lastSilentSessionCheckAtRef.current < SESSION_LIVENESS_MIN_VISIBLE_CHECK_INTERVAL_MS) {
      return
    }

    lastSilentSessionCheckAtRef.current = now
    requestRestoreSession(mode)
  }, [requestRestoreSession])

  const isCurrentRestore = useCallback((generation: number) => {
    return generation === restoreGenerationRef.current && shouldVerifySessionRef.current
  }, [])

  const restoreSession = useCallback(async () => {
    if (!shouldVerifySessionRef.current) {
      clearSession({ persist: false, broadcast: false })
      return
    }

    const cachedSession = readCachedSession(persistedSessionRef.current)
    const controller = new AbortController()
    const generation = restoreGenerationRef.current + 1
    const restoreContext = restoreContextRef.current
    const hasVisibleAuthenticatedSession =
      restoreContext.previousStatus === 'authenticated' && restoreContext.previousSession !== null
    const canReusePreviousSession = hasVisibleAuthenticatedSession

    restoreGenerationRef.current = generation
    restoreControllerRef.current?.abort()
    restoreControllerRef.current = controller

    if (!canReusePreviousSession) {
      showNeutralRestoreState()
    }

    try {
      const response = await me(controller.signal)
      if (!isCurrentRestore(generation)) {
        return
      }

      if (!isAllowedPwaAccount(response.accountKind, response.ordersRole ?? null)) {
        clearSession()
        return
      }

      applySession(mapSession(response), 'verified')
      wasOfflineRef.current = false
    } catch (error) {
      if (isAbortError(error)) {
        return
      }

      if (!isCurrentRestore(generation)) {
        return
      }

      if (isSessionLossApiError(error) || isUnauthorizedApiError(error)) {
        clearSessionForConfirmedLoss()
        wasOfflineRef.current = false
        return
      }

      if (canReusePreviousSession && restoreContext.previousSession) {
        applySession(
          restoreContext.previousSession,
          restoreContext.previousTrust === 'none' ? 'cached' : restoreContext.previousTrust,
          { persist: false, broadcast: false },
        )
        return
      }

      if (cachedSession) {
        applySession(cachedSession, 'cached', { persist: false, broadcast: false })
        return
      }

      showNeutralRestoreState()
      setStatus('verification_failed')
    } finally {
      if (restoreControllerRef.current === controller) {
        restoreControllerRef.current = null
      }
    }
  }, [applySession, clearSession, clearSessionForConfirmedLoss, isCurrentRestore, showNeutralRestoreState])

  useEffect(() => {
    void restoreSession()
  }, [restoreAttempt, restoreSession])

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined
    }

    const handleOffline = () => {
      wasOfflineRef.current = true
    }

    const handleOnline = () => {
      if (!shouldVerifySessionRef.current || !isDocumentVisible()) {
        return
      }

      requestRestoreSession(wasOfflineRef.current ? 'reconnect' : 'manual')
    }

    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)

    return () => {
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
    }
  }, [requestRestoreSession])

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return undefined
    }

    const handleVisibleActivation = () => {
      requestSilentSessionCheck('manual')
    }

    const handleVisibilityChange = () => {
      if (isDocumentVisible()) {
        handleVisibleActivation()
      }
    }

    const heartbeatId = window.setInterval(() => {
      requestSilentSessionCheck('manual')
    }, SESSION_LIVENESS_HEARTBEAT_MS)

    window.addEventListener('focus', handleVisibleActivation)
    window.addEventListener('pageshow', handleVisibleActivation)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      window.clearInterval(heartbeatId)
      window.removeEventListener('focus', handleVisibleActivation)
      window.removeEventListener('pageshow', handleVisibleActivation)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [requestSilentSessionCheck])

  useEffect(() => {
    const channel = createAuthBroadcastChannel()
    broadcastChannelRef.current = channel

    const unsubscribe = channel.subscribe((message) => {
      if (message.type === 'logout') {
        void clearAuthLoginNotice()
        clearSession({ persist: false, broadcast: false })
        return
      }

      if (!isAllowedPwaAccount(message.session.accountKind, message.session.ordersRole ?? null)) {
        clearSession({ persist: false, broadcast: false })
        return
      }

      cancelRestoreSession()
      wasOfflineRef.current = false

      if (
        areSessionsSemanticallyEqual(sessionRef.current, message.session)
        && sessionTrustRef.current === message.trust
      ) {
        return
      }

      applySession(message.session, message.trust, { persist: false, broadcast: false })
    })

    return () => {
      unsubscribe()
      if (broadcastChannelRef.current === channel) {
        broadcastChannelRef.current = null
      }
      channel.close()
    }
  }, [applySession, cancelRestoreSession, clearSession])

  useEffect(() => {
    return () => {
      cancelRestoreSession()
    }
  }, [cancelRestoreSession])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      sessionTrust,
      session,
      login: async (loginValue, password) => {
        clearCsrfTokenCache()
        const response = await loginRequest(loginValue, password)
        if (!isAllowedPwaAccount(response.accountKind, response.ordersRole ?? null)) {
          clearSession()
          throw createRoleNotAllowedError()
        }

        cancelRestoreSession()
        const nextSession = mapSession(response)
        void clearAuthLoginNotice()
        applySession(nextSession, 'verified')
        return nextSession
      },
      logout: () => {
        wasOfflineRef.current = false
        clearCsrfTokenCache()
        void clearAuthLoginNotice()
        void Promise.resolve(logoutRequest()).catch(() => undefined)
        clearSession()
      },
      retrySessionCheck: async () => {
        requestRestoreSession(wasOfflineRef.current ? 'reconnect' : 'manual')
      },
      handleConfirmedSessionLoss: () => {
        wasOfflineRef.current = false
        clearSessionForConfirmedLoss()
      },
    }),
    [applySession, cancelRestoreSession, clearSession, clearSessionForConfirmedLoss, requestRestoreSession, session, sessionTrust, status],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
