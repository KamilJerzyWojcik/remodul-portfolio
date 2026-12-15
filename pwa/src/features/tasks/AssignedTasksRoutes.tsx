import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Card } from '@remodul/ui-web'
import { usePwaHeaderRefreshAction, type PwaHeaderRefreshActionRegistration } from '../../app/shell/PwaHeaderRefreshContext'
import { useI18n } from '../../i18n/I18nProvider'
import { PwaScreenScaffold } from '../../shared/ui/PwaMobileLayout'
import type { OrdersRole } from '../auth/authTypes'
import { useAuth } from '../auth/AuthContext'
import { CoordinatorTaskDetailsPage } from '../coordinator-tasks/CoordinatorTaskDetailsPage'
import { CoordinatorTasksPage } from '../coordinator-tasks/CoordinatorTasksPage'
import { CoordinatorTasksRuntimeProvider, useCoordinatorTasksRuntime } from '../coordinator-tasks/CoordinatorTasksRuntimeContext'
import { PartnerTasksPage } from '../partner-tasks/PartnerTasksPage'
import { PartnerTaskDetailsPage } from '../partner-tasks/PartnerTaskDetailsPage'
import { PartnerTasksRuntimeProvider, usePartnerTasksRuntime } from '../partner-tasks/PartnerTasksRuntimeContext'
import { WarehousemanTaskDetailsPage } from '../warehouseman-tasks/WarehousemanTaskDetailsPage'
import { WarehousemanTasksPage } from '../warehouseman-tasks/WarehousemanTasksPage'
import { WarehousemanTasksRuntimeProvider, useWarehousemanTasksRuntime } from '../warehouseman-tasks/WarehousemanTasksRuntimeContext'
import { PwaTasksRuntimeProvider, usePwaTasksRuntime } from './PwaTasksRuntimeContext'
import { TaskDetailsPage } from './TaskDetailsPage'
import { TasksPage } from './TasksPage'
import { useTaskWorkflow } from './workflow/useTaskWorkflow'

const FOREMAN_ROLE: OrdersRole = 'Pracownik'
const PARTNER_ROLE: OrdersRole = 'Partner'
const WAREHOUSEMAN_ROLE: OrdersRole = 'Magazynier'
const COORDINATOR_ROLE: OrdersRole = 'Koordynator'

type TaskRefreshTarget = {
  orderId: string | null
  objectId: string | null
}

type TaskScreenEnterRefreshRegistration = {
  disabled?: boolean
  onRefresh: () => Promise<void>
  refreshKey: string
}

function getTaskRefreshTarget(pathname: string): TaskRefreshTarget | null {
  const normalizedPath = pathname.replace(/\/+$/, '') || '/'
  if (normalizedPath === '/tasks') {
    return {
      orderId: null,
      objectId: null,
    }
  }

  const orderMatch = normalizedPath.match(/^\/tasks\/([^/]+)/)
  if (!orderMatch) {
    return null
  }

  const objectMatch = normalizedPath.match(/^\/tasks\/[^/]+\/objects\/([^/]+)/)
  return {
    orderId: orderMatch[1],
    objectId: objectMatch?.[1] ?? null,
  }
}

function useTaskRefreshTarget(): TaskRefreshTarget | null {
  const location = useLocation()
  return useMemo(() => getTaskRefreshTarget(location.pathname), [location.pathname])
}

function useTaskHeaderRefreshAction(action: PwaHeaderRefreshActionRegistration | null) {
  usePwaHeaderRefreshAction(action)
}

function useTaskScreenEnterRefresh(action: TaskScreenEnterRefreshRegistration | null) {
  const location = useLocation()
  const { sessionTrust, status } = useAuth()
  const lastRefreshKeyRef = useRef<string | null>(null)
  const inFlightRefreshKeyRef = useRef<string | null>(null)

  useEffect(() => {
    if (
      !action
      || action.disabled
      || status !== 'authenticated'
      || sessionTrust !== 'verified'
    ) {
      return
    }

    const refreshKey = `${action.refreshKey}:${location.pathname}`
    if (
      lastRefreshKeyRef.current === refreshKey
      || inFlightRefreshKeyRef.current === refreshKey
    ) {
      return
    }

    lastRefreshKeyRef.current = refreshKey
    inFlightRefreshKeyRef.current = refreshKey

    void action.onRefresh()
      .catch(() => undefined)
      .finally(() => {
        if (inFlightRefreshKeyRef.current === refreshKey) {
          inFlightRefreshKeyRef.current = null
        }
      })
  }, [action, location.pathname, sessionTrust, status])
}

function ForemanHeaderRefreshRegistrar() {
  const { t } = useI18n()
  const target = useTaskRefreshTarget()
  const orderId = target?.orderId ?? null
  const { refreshTasks, refreshTaskDetails, syncState } = usePwaTasksRuntime()
  const { refreshWorkflow } = useTaskWorkflow(orderId)
  const onRefresh = useCallback(async () => {
    if (!orderId) {
      await refreshTasks()
      return
    }

    await Promise.all([
      refreshTasks(),
      refreshTaskDetails(orderId),
      refreshWorkflow({ force: true }),
    ])
  }, [orderId, refreshTaskDetails, refreshTasks, refreshWorkflow])
  const action = useMemo<PwaHeaderRefreshActionRegistration | null>(() => (
    target
      ? {
          label: t('shell.refreshData'),
          disabled: syncState === 'offline',
          onRefresh,
        }
      : null
  ), [onRefresh, syncState, t, target])
  const screenEnterRefresh = useMemo<TaskScreenEnterRefreshRegistration | null>(() => (
    target
      ? {
          disabled: syncState === 'offline',
          onRefresh,
          refreshKey: `foreman:${orderId ?? 'list'}`,
        }
      : null
  ), [onRefresh, orderId, syncState, target])

  useTaskHeaderRefreshAction(action)
  useTaskScreenEnterRefresh(screenEnterRefresh)
  return null
}

function PartnerHeaderRefreshRegistrar() {
  const { t } = useI18n()
  const target = useTaskRefreshTarget()
  const { refreshTasks, refreshTaskDetails, syncState } = usePartnerTasksRuntime()
  const orderId = target?.orderId ?? null
  const onRefresh = useCallback(async () => {
    if (!orderId) {
      await refreshTasks()
      return
    }

    await Promise.all([
      refreshTasks(),
      refreshTaskDetails(orderId),
    ])
  }, [orderId, refreshTaskDetails, refreshTasks])
  const action = useMemo<PwaHeaderRefreshActionRegistration | null>(() => (
    target
      ? {
          label: t('shell.refreshData'),
          disabled: syncState === 'offline',
          onRefresh,
        }
      : null
  ), [onRefresh, syncState, t, target])
  const screenEnterRefresh = useMemo<TaskScreenEnterRefreshRegistration | null>(() => (
    target
      ? {
          disabled: syncState === 'offline',
          onRefresh,
          refreshKey: `partner:${orderId ?? 'list'}`,
        }
      : null
  ), [onRefresh, orderId, syncState, target])

  useTaskHeaderRefreshAction(action)
  useTaskScreenEnterRefresh(screenEnterRefresh)
  return null
}

function WarehousemanHeaderRefreshRegistrar() {
  const { t } = useI18n()
  const target = useTaskRefreshTarget()
  const { refreshTasks, refreshTaskDetails, refreshObjectDetail, syncState } = useWarehousemanTasksRuntime()
  const orderId = target?.orderId ?? null
  const objectId = target?.objectId ?? null
  const onRefresh = useCallback(async () => {
    if (!orderId) {
      await refreshTasks()
      return
    }

    if (!objectId) {
      await Promise.all([
        refreshTasks(),
        refreshTaskDetails(orderId),
      ])
      return
    }

    await Promise.all([
      refreshTasks(),
      refreshTaskDetails(orderId),
      refreshObjectDetail(orderId, objectId),
    ])
  }, [objectId, orderId, refreshObjectDetail, refreshTaskDetails, refreshTasks])
  const action = useMemo<PwaHeaderRefreshActionRegistration | null>(() => (
    target
      ? {
          label: t('shell.refreshData'),
          disabled: syncState === 'offline',
          onRefresh,
        }
      : null
  ), [onRefresh, syncState, t, target])
  const screenEnterRefresh = useMemo<TaskScreenEnterRefreshRegistration | null>(() => (
    target
      ? {
          disabled: syncState === 'offline',
          onRefresh,
          refreshKey: `warehouseman:${orderId ?? 'list'}:${objectId ?? 'none'}`,
        }
      : null
  ), [objectId, onRefresh, orderId, syncState, target])

  useTaskHeaderRefreshAction(action)
  useTaskScreenEnterRefresh(screenEnterRefresh)
  return null
}

function CoordinatorHeaderRefreshRegistrar() {
  const { t } = useI18n()
  const target = useTaskRefreshTarget()
  const { refreshTasks, refreshTaskDetails } = useCoordinatorTasksRuntime()
  const orderId = target?.orderId ?? null
  const onRefresh = useCallback(async () => {
    if (!orderId) {
      await refreshTasks()
      return
    }

    await Promise.all([
      refreshTasks(),
      refreshTaskDetails(orderId),
    ])
  }, [orderId, refreshTaskDetails, refreshTasks])
  const action = useMemo<PwaHeaderRefreshActionRegistration | null>(() => (
    target
      ? {
          label: t('shell.refreshData'),
          onRefresh,
        }
      : null
  ), [onRefresh, t, target])
  const screenEnterRefresh = useMemo<TaskScreenEnterRefreshRegistration | null>(() => (
    target
      ? {
          onRefresh,
          refreshKey: `coordinator:${orderId ?? 'list'}`,
        }
      : null
  ), [onRefresh, orderId, target])

  useTaskHeaderRefreshAction(action)
  useTaskScreenEnterRefresh(screenEnterRefresh)
  return null
}

function UnsupportedTasksRolePage() {
  const { t } = useI18n()

  return (
    <PwaScreenScaffold
      testId="pwa-tasks-unsupported-role"
      contentMaxWidth="xl"
      contentClassName="min-h-[calc(100vh-5rem)] justify-center"
    >
      <Card className="flex w-full flex-col gap-2 text-center">
        <h1 className="text-xl font-semibold text-ink">{t('tasks.unsupportedRoleTitle')}</h1>
        <p className="text-sm text-muted">{t('tasks.unsupportedRoleBody')}</p>
      </Card>
    </PwaScreenScaffold>
  )
}

export function AssignedTasksRuntimeBoundary() {
  const { session } = useAuth()

  if (session?.ordersRole === FOREMAN_ROLE) {
    return (
      <PwaTasksRuntimeProvider>
        <ForemanHeaderRefreshRegistrar />
        <Outlet />
      </PwaTasksRuntimeProvider>
    )
  }

  if (session?.ordersRole === PARTNER_ROLE) {
    return (
      <PartnerTasksRuntimeProvider>
        <PartnerHeaderRefreshRegistrar />
        <Outlet />
      </PartnerTasksRuntimeProvider>
    )
  }

  if (session?.ordersRole === WAREHOUSEMAN_ROLE) {
    return (
      <WarehousemanTasksRuntimeProvider>
        <WarehousemanHeaderRefreshRegistrar />
        <Outlet />
      </WarehousemanTasksRuntimeProvider>
    )
  }

  if (session?.ordersRole === COORDINATOR_ROLE) {
    return (
      <CoordinatorTasksRuntimeProvider>
        <CoordinatorHeaderRefreshRegistrar />
        <Outlet />
      </CoordinatorTasksRuntimeProvider>
    )
  }

  return <UnsupportedTasksRolePage />
}

export function AssignedTasksIndexPage() {
  const { session } = useAuth()

  if (session?.ordersRole === FOREMAN_ROLE) {
    return <TasksPage />
  }

  if (session?.ordersRole === PARTNER_ROLE) {
    return <PartnerTasksPage />
  }

  if (session?.ordersRole === WAREHOUSEMAN_ROLE) {
    return <WarehousemanTasksPage />
  }

  if (session?.ordersRole === COORDINATOR_ROLE) {
    return <CoordinatorTasksPage />
  }

  return <UnsupportedTasksRolePage />
}

export function AssignedTaskDetailsPage() {
  const { session } = useAuth()

  if (session?.ordersRole === FOREMAN_ROLE) {
    return <TaskDetailsPage />
  }

  if (session?.ordersRole === PARTNER_ROLE) {
    return <PartnerTaskDetailsPage />
  }

  if (session?.ordersRole === WAREHOUSEMAN_ROLE) {
    return <WarehousemanTaskDetailsPage />
  }

  if (session?.ordersRole === COORDINATOR_ROLE) {
    return <CoordinatorTaskDetailsPage />
  }

  return <UnsupportedTasksRolePage />
}

export function RequireOrdersRole({
  allowed,
  children,
}: {
  allowed: OrdersRole[]
  children: ReactNode
}) {
  const { session } = useAuth()

  if (!session?.ordersRole || !allowed.includes(session.ordersRole)) {
    return <Navigate to="/tasks" replace />
  }

  return <>{children}</>
}
