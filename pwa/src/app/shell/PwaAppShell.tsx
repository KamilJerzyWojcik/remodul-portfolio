import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useI18n, type MessageKey } from '../../i18n/I18nProvider'
import { useAuth } from '../../features/auth/AuthContext'
import { useOnlineStatus } from '../../shared/useOnlineStatus'
import { usePwaBackGuardContext } from './PwaBackGuardContext'
import { PwaBackGuardProvider } from './PwaBackGuardProvider'
import { PwaAppHeader } from './PwaAppHeader'
import { PwaUpdateBanner } from './PwaUpdateBanner'
import { usePwaHeaderRefreshState } from './PwaHeaderRefreshContext'
import { PwaHeaderRefreshProvider } from './PwaHeaderRefreshProvider'

type ShellRouteState = {
  returnTo?: string
}

export type PwaRouteChromeMode = 'standard' | 'focused' | 'success' | 'blocking'

type PwaRouteChrome = {
  titleKey: MessageKey
  backTarget: string | null
  chromeMode: PwaRouteChromeMode
}

function safeReturnTo(value: unknown, fallback: string): string {
  const returnTo = typeof (value as ShellRouteState | null)?.returnTo === 'string'
    ? (value as ShellRouteState).returnTo
    : null

  if (!returnTo || !returnTo.startsWith('/') || returnTo.startsWith('//')) {
    return fallback
  }

  return returnTo
}

function titleKeyForPath(pathname: string, ordersRole: string | null): MessageKey {
  if (pathname === '/login') {
    return 'login.title'
  }

  if (pathname === '/options') {
    return 'options.title'
  }

  if (pathname === '/tasks') {
    if (ordersRole === 'Partner') {
      return 'shell.titles.partnerTasks'
    }

    if (ordersRole === 'Magazynier') {
      return 'shell.titles.warehouseTasks'
    }

    if (ordersRole === 'Koordynator') {
      return 'shell.titles.coordinatorTasks'
    }

    return 'shell.titles.tasks'
  }

  if (/^\/tasks\/[^/]+\/modernization-protocol\/photos\/?$/.test(pathname)) {
    return 'shell.titles.protocol'
  }

  if (/^\/tasks\/[^/]+\/review\/[^/]+\/?$/.test(pathname)) {
    return 'shell.titles.review'
  }

  if (/^\/tasks\/[^/]+\/workflow\/after\/completed\/?$/.test(pathname)
    || /^\/tasks\/[^/]+\/warehouseman-completed\/?$/.test(pathname)) {
    return 'shell.titles.done'
  }

  if (/^\/tasks\/[^/]+\/objects\/[^/]+\/receipt\/[^/]+\/?$/.test(pathname)) {
    return 'shell.titles.receipt'
  }

  if (/^\/tasks\/[^/]+\/objects\/[^/]+\/?$/.test(pathname)) {
    return 'shell.titles.object'
  }

  if (/^\/tasks\/[^/]+\/workflow\/start-work(?:\/.*)?\/?$/.test(pathname)) {
    return 'shell.titles.startWork'
  }

  if (/^\/tasks\/[^/]+\/workflow\/during(?:\/.*)?\/?$/.test(pathname)) {
    return 'shell.titles.during'
  }

  if (/^\/tasks\/[^/]+\/workflow\/after(?:\/.*)?\/?$/.test(pathname)) {
    return 'shell.titles.after'
  }

  if (/^\/tasks\/[^/]+\/?$/.test(pathname)) {
    if (ordersRole === 'Magazynier') {
      return 'shell.titles.warehouseDetail'
    }

    if (ordersRole === 'Koordynator') {
      return 'shell.titles.coordinatorDetail'
    }

    return 'shell.titles.taskDetail'
  }

  return 'app.name'
}

function getBackTarget(pathname: string, search: string, state: unknown, isAuthenticated: boolean): string | null {
  if (pathname === '/login' || pathname === '/tasks') {
    return null
  }

  if (pathname === '/options') {
    return safeReturnTo(state, isAuthenticated ? '/tasks' : '/login')
  }

  const match = pathname.match(/^\/tasks\/([^/]+)/)
  const orderId = match?.[1]

  if (!orderId) {
    return '/tasks'
  }

  if (/^\/tasks\/[^/]+\/workflow\/after\/finalize\/?$/.test(pathname)
    || /^\/tasks\/[^/]+\/workflow\/after\/completed\/?$/.test(pathname)
    || /^\/tasks\/[^/]+\/warehouseman-completed\/?$/.test(pathname)) {
    return null
  }

  if (/^\/tasks\/[^/]+\/workflow\/start-work\/(?:slot|extra)\/[^/]+\/?$/.test(pathname)) {
    return `/tasks/${orderId}/workflow/start-work`
  }

  if (/^\/tasks\/[^/]+\/workflow\/start-work\/?$/.test(pathname)
    || /^\/tasks\/[^/]+\/workflow\/during\/?$/.test(pathname)
    || /^\/tasks\/[^/]+\/workflow\/after\/?$/.test(pathname)) {
    return `/tasks/${orderId}`
  }

  const duringObjectMatch = pathname.match(/^\/tasks\/[^/]+\/workflow\/during\/object\/([^/]+)/)
  if (duringObjectMatch && /\/shot\/[^/]+\/?$/.test(pathname)) {
    return `/tasks/${orderId}/workflow/during/object/${duringObjectMatch[1]}`
  }

  if (/^\/tasks\/[^/]+\/workflow\/during\/object\/[^/]+\/?$/.test(pathname)
    || /^\/tasks\/[^/]+\/workflow\/during\/cro\/?$/.test(pathname)) {
    return `/tasks/${orderId}/workflow/during`
  }

  if (/^\/tasks\/[^/]+\/workflow\/after\/(?:slot|extra)\/[^/]+\/?$/.test(pathname)
    || /^\/tasks\/[^/]+\/workflow\/after\/completed\/?$/.test(pathname)) {
    return `/tasks/${orderId}/workflow/after`
  }

  const objectDetailMatch = pathname.match(/^\/tasks\/[^/]+\/objects\/([^/]+)/)
  if (objectDetailMatch && /\/receipt\/[^/]+\/?$/.test(pathname)) {
    return `/tasks/${orderId}/objects/${objectDetailMatch[1]}${search}`
  }

  if (/^\/tasks\/[^/]+\/objects\/[^/]+\/?$/.test(pathname)
    || /^\/tasks\/[^/]+\/review\/[^/]+\/?$/.test(pathname)
    || /^\/tasks\/[^/]+\/modernization-protocol\/photos\/?$/.test(pathname)) {
    return `/tasks/${orderId}${search}`
  }

  if (/^\/tasks\/[^/]+\/?$/.test(pathname)) {
    const params = new URLSearchParams(search)
    const fromTab = params.get('fromTab')
    return fromTab ? `/tasks?tab=${encodeURIComponent(fromTab)}` : '/tasks'
  }

  return '/tasks'
}

function chromeModeForPath(pathname: string): PwaRouteChromeMode {
  if (/^\/tasks\/[^/]+\/workflow\/after\/finalize\/?$/.test(pathname)) {
    return 'blocking'
  }

  if (/^\/tasks\/[^/]+\/workflow\/after\/completed\/?$/.test(pathname)
    || /^\/tasks\/[^/]+\/warehouseman-completed\/?$/.test(pathname)) {
    return 'success'
  }

  if (/^\/tasks\/[^/]+\/workflow\/(?:start-work|during|after)\/(?:slot|extra|object|cro)/.test(pathname)
    || /^\/tasks\/[^/]+\/objects\/[^/]+\/receipt\/[^/]+\/?$/.test(pathname)) {
    return 'focused'
  }

  return 'standard'
}

function getRouteChrome(pathname: string, search: string, state: unknown, ordersRole: string | null, isAuthenticated: boolean): PwaRouteChrome {
  const chromeMode = chromeModeForPath(pathname)
  return {
    titleKey: titleKeyForPath(pathname, ordersRole),
    backTarget: getBackTarget(pathname, search, state, isAuthenticated),
    chromeMode,
  }
}

function PwaAppShellContent() {
  const { t } = useI18n()
  const { status, session, sessionTrust } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const isOnline = useOnlineStatus()
  const backGuardContext = usePwaBackGuardContext()
  const headerRefresh = usePwaHeaderRefreshState()
  const chrome = getRouteChrome(location.pathname, location.search, location.state, session?.ordersRole ?? null, status === 'authenticated')
  const title = t(chrome.titleKey)
  const refreshAction = status === 'authenticated' && sessionTrust === 'verified'
    ? headerRefresh.action
    : null

  function handleBack(target: string) {
    const guard = backGuardContext?.guard
    if (guard && !window.confirm(guard.message)) {
      return
    }

    guard?.onConfirm?.()
    navigate(target)
  }

  return (
    <div className="min-h-screen bg-surface-2 text-ink [--pwa-shell-header-height:3.75rem]" data-pwa-chrome-mode={chrome.chromeMode}>
      <PwaAppHeader
        title={title}
        backTarget={chrome.backTarget}
        chromeMode={chrome.chromeMode}
        isOnline={isOnline}
        isRefreshDisabled={!isOnline || Boolean(refreshAction?.disabled)}
        isRefreshLoading={headerRefresh.isRefreshing}
        onBack={handleBack}
        onRefresh={() => {
          void headerRefresh.runRefresh()
        }}
        refreshAction={refreshAction}
      />
      <PwaUpdateBanner />
      <Outlet />
    </div>
  )
}

export function PwaAppShell() {
  return (
    <PwaBackGuardProvider>
      <PwaHeaderRefreshProvider>
        <PwaAppShellContent />
      </PwaHeaderRefreshProvider>
    </PwaBackGuardProvider>
  )
}
