import { afterEach, beforeEach, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import { routes } from './router'
import { PwaProviders } from '../providers/PwaProviders'
import { writeStoredAuthSession } from '../features/auth/authStorage'

const fetchMock = vi.fn<typeof fetch>()

function createJsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  })
}

async function renderRoute(initialEntry: string) {
  const router = createMemoryRouter(routes, { initialEntries: [initialEntry] })

  render(
    <PwaProviders>
      <RouterProvider router={router} />
    </PwaProviders>,
  )

  return router
}

function createTasksListResponse() {
  return createJsonResponse(200, [])
}

function createWorkflowResponse() {
  return createJsonResponse(200, {
    orderId: 'order-1',
    foremanWorkflowStatus: 'PRZED_W_REALIZACJI',
    stepStatuses: {
      before: 'current',
      during: 'blocked',
      after: 'blocked',
    },
    workflowProgress: {
      version: 1,
      currentStep: 'before',
      steps: [
        { stepId: 'before', status: 'current', canOpen: true, availableActions: [] },
        { stepId: 'during', status: 'blocked', canOpen: false, availableActions: [] },
        { stepId: 'after', status: 'blocked', canOpen: false, availableActions: [] },
      ],
      availableActions: [],
    },
    beforeApproval: {
      state: 'not_requested',
      submittedAt: null,
      approvedByRole: null,
      approvedAt: null,
    },
    latestBeforeAttempt: null,
    beforeDraft: {
      status: 'initial_draft',
      baseAttemptNumber: null,
      photos: [],
    },
  })
}

function joinRoutePath(parentPath: string, ownPath: string) {
  if (ownPath.startsWith('/')) {
    return ownPath
  }

  const normalizedParent = parentPath.endsWith('/') ? parentPath.slice(0, -1) : parentPath
  return `${normalizedParent}/${ownPath}`.replace(/\/+/g, '/')
}

function collectPaths(items: typeof routes, parentPath = ''): string[] {
  return items.flatMap((route) => {
    const currentPath = route.path ? joinRoutePath(parentPath, route.path) : parentPath
    const ownPath = route.path ? [currentPath] : []
    const children = route.children ? collectPaths(route.children, currentPath) : []
    return [...ownPath, ...children]
  })
}

async function seedRememberedSession(
  accountId = 'account-1',
  ordersRole: 'Pracownik' | 'Partner' | 'Magazynier' | 'Koordynator' = 'Pracownik',
) {
  await writeStoredAuthSession({
    accountId,
    role: 'Contractor',
    accountKind: 'OrdersActor',
    ordersRole,
    tenantAccountId: 'tenant-1',
    companyName: 'Acme',
  })
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

test('redirects root route to /login for anonymous start', async () => {
  const router = await renderRoute('/')

  await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
  expect(fetchMock).not.toHaveBeenCalled()
})

test('opens login route without probing /api/auth/me for anonymous start', async () => {
  const router = await renderRoute('/login')

  await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
  await waitFor(() => expect(screen.getByTestId('pwa-login-page')).toBeInTheDocument())
  expect(fetchMock).not.toHaveBeenCalled()
})

test('opens options route for anonymous users without probing /api/auth/me', async () => {
  const router = await renderRoute('/options')

  await waitFor(() => expect(router.state.location.pathname).toBe('/options'))
  await waitFor(() => expect(screen.getByTestId('pwa-options-page')).toBeInTheDocument())
  expect(screen.queryByTestId('pwa-options-logout')).not.toBeInTheDocument()
  expect(fetchMock).not.toHaveBeenCalled()
})

test('opens options route for an authenticated user without entering task runtime', async () => {
  await seedRememberedSession()
  fetchMock.mockImplementation(async (input) => {
    const url = typeof input === 'string'
      ? input
      : input instanceof Request
        ? input.url
        : input.toString()

    if (url.endsWith('/api/auth/me')) {
      return createJsonResponse(200, {
        accountId: 'account-1',
        role: 'Contractor',
        accountKind: 'OrdersActor',
        ordersRole: 'Pracownik',
        tenantAccountId: 'tenant-1',
        companyName: 'Acme',
      })
    }

    if (url.includes('/api/orders-v2/realtime/events')) {
      return createJsonResponse(200, [])
    }

    if (url.includes('/api/pwa/foreman/tasks')) {
      throw new Error(`Options route must not call foreman tasks: ${url}`)
    }

    throw new Error(`Unexpected fetch in options router test: ${url}`)
  })

  const router = await renderRoute('/options')

  await waitFor(() => expect(router.state.location.pathname).toBe('/options'))
  await waitFor(() => expect(screen.getByTestId('pwa-options-page')).toBeInTheDocument())
  await waitFor(() => expect(screen.getByTestId('pwa-options-logout')).toBeInTheDocument())
})

test('shows header refresh only inside the authenticated tasks runtime', async () => {
  await seedRememberedSession()
  let tasksFetchCount = 0
  fetchMock.mockImplementation(async (input) => {
    const url = typeof input === 'string'
      ? input
      : input instanceof Request
        ? input.url
        : input.toString()

    if (url.endsWith('/api/auth/me')) {
      return createJsonResponse(200, {
        accountId: 'account-1',
        role: 'Contractor',
        accountKind: 'OrdersActor',
        ordersRole: 'Pracownik',
        tenantAccountId: 'tenant-1',
        companyName: 'Acme',
      })
    }

    if (url.includes('/api/orders-v2/realtime/events')) {
      return createJsonResponse(200, [])
    }

    if (url.endsWith('/api/pwa/foreman/tasks')) {
      tasksFetchCount += 1
      return createTasksListResponse()
    }

    throw new Error(`Unexpected fetch in header refresh router test: ${url}`)
  })

  const router = await renderRoute('/tasks')

  await waitFor(() => expect(router.state.location.pathname).toBe('/tasks'))
  await waitFor(() => expect(screen.getByTestId('pwa-tasks-page')).toBeInTheDocument())
  expect(await screen.findByTestId('pwa-header-refresh')).toBeInTheDocument()
  await waitFor(() => expect(tasksFetchCount).toBe(1))

  fireEvent.click(screen.getByTestId('pwa-header-refresh'))

  await waitFor(() => expect(tasksFetchCount).toBe(2))

  await act(async () => {
    await router.navigate('/options')
  })

  await waitFor(() => expect(screen.getByTestId('pwa-options-page')).toBeInTheDocument())
  await waitFor(() => expect(screen.queryByTestId('pwa-header-refresh')).not.toBeInTheDocument())
})

test('redirects unsupported options aliases through the router wildcard', async () => {
  const router = await renderRoute('/opcje')

  await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
})

test('opens the canonical start-work slot editor route', async () => {
  await seedRememberedSession()
  fetchMock.mockImplementation(async (input) => {
    const url = typeof input === 'string'
      ? input
      : input instanceof Request
        ? input.url
        : input.toString()

    if (url.endsWith('/api/auth/me')) {
      return createJsonResponse(200, {
        accountId: 'account-1',
        role: 'Contractor',
        accountKind: 'OrdersActor',
        ordersRole: 'Pracownik',
        tenantAccountId: 'tenant-1',
        companyName: 'Acme',
      })
    }

    if (url.endsWith('/api/pwa/foreman/tasks')) {
      return createTasksListResponse()
    }

    if (url.includes('/api/orders-v2/orders/order-1/foreman-workflow')) {
      return createWorkflowResponse()
    }

    throw new Error(`Unexpected fetch in router test: ${url}`)
  })

  const router = await renderRoute('/tasks/order-1/workflow/start-work/slot/worksite')

  await waitFor(() => expect(router.state.location.pathname).toBe('/tasks/order-1/workflow/start-work/slot/worksite'))
  await waitFor(() => expect(screen.getByTestId('pwa-start-work-guard-blocker')).toBeInTheDocument())
})

test('routes partner /tasks to the partner list without calling foreman tasks', async () => {
  await seedRememberedSession('partner-1', 'Partner')
  const requestedUrls: string[] = []
  fetchMock.mockImplementation(async (input) => {
    const url = typeof input === 'string'
      ? input
      : input instanceof Request
        ? input.url
        : input.toString()
    requestedUrls.push(url)

    if (url.endsWith('/api/auth/me')) {
      return createJsonResponse(200, {
        accountId: 'partner-1',
        role: 'Client',
        accountKind: 'OrdersActor',
        ordersRole: 'Partner',
        tenantAccountId: 'tenant-1',
        companyName: 'Acme',
      })
    }

    if (url.endsWith('/api/pwa/partner/tasks')) {
      return createJsonResponse(200, {
        active: [
          {
            orderId: 'order-1',
            orderNumber: 'ZL/2026/0001',
            address: 'Warszawa, ul. Prosta 10',
            listStatus: 'active',
            completedAt: null,
          },
        ],
        completed: [],
      })
    }

    if (url.includes('/api/orders-v2/realtime/events')) {
      return createJsonResponse(200, [])
    }

    if (url.includes('/api/pwa/foreman/tasks')) {
      throw new Error(`Partner route must not call foreman tasks: ${url}`)
    }

    throw new Error(`Unexpected fetch in partner router test: ${url}`)
  })

  const router = await renderRoute('/tasks')

  await waitFor(() => expect(router.state.location.pathname).toBe('/tasks'))
  await waitFor(() => expect(screen.getByTestId('pwa-partner-tasks-page')).toBeInTheDocument())
  await waitFor(() => expect(screen.getByTestId('pwa-partner-task-order-number')).toHaveTextContent('ZL/2026/0001'))
  expect(screen.getByTestId('pwa-partner-task-address')).toHaveTextContent('Warszawa, ul. Prosta 10')
  expect(requestedUrls.some((url) => url.includes('/api/pwa/foreman/tasks'))).toBe(false)
})

test('routes warehouseman /tasks to the warehouseman list without calling foreman or partner tasks', async () => {
  await seedRememberedSession('warehouseman-1', 'Magazynier')
  const requestedUrls: string[] = []
  fetchMock.mockImplementation(async (input) => {
    const url = typeof input === 'string'
      ? input
      : input instanceof Request
        ? input.url
        : input.toString()
    requestedUrls.push(url)

    if (url.endsWith('/api/auth/me')) {
      return createJsonResponse(200, {
        accountId: 'warehouseman-1',
        role: 'Client',
        accountKind: 'OrdersActor',
        ordersRole: 'Magazynier',
        tenantAccountId: 'tenant-1',
        companyName: 'Acme',
      })
    }

    if (url.endsWith('/api/auth/csrf')) {
      return createJsonResponse(200, { csrfToken: 'csrf-token' })
    }

    if (url.endsWith('/api/pwa/warehouseman/tasks')) {
      return createJsonResponse(200, [
        {
          orderId: 'order-1',
          orderNumber: 'ZL/2026/0007',
          executionDate: '2026-04-12',
          location: 'Warszawa, ul. Magazynowa 10',
          warehousemanTask: {
            status: 'open',
            canComplete: false,
            completedAt: null,
            completedObjects: 0,
            totalObjects: 2,
          },
        },
      ])
    }

    if (url.includes('/api/orders-v2/realtime/events')) {
      return createJsonResponse(200, [])
    }

    if (url.includes('/api/pwa/foreman/tasks') || url.includes('/api/pwa/partner/tasks')) {
      throw new Error(`Warehouseman route must not call another runtime: ${url}`)
    }

    throw new Error(`Unexpected fetch in warehouseman router test: ${url}`)
  })

  const router = await renderRoute('/tasks')

  await waitFor(() => expect(router.state.location.pathname).toBe('/tasks'))
  await waitFor(() => expect(screen.getByTestId('pwa-warehouseman-tasks-page')).toBeInTheDocument())
  await waitFor(() => expect(screen.getByTestId('pwa-warehouseman-task-order-number')).toHaveTextContent('ZL/2026/0007'))
  expect(screen.getByTestId('pwa-warehouseman-task-location')).toHaveTextContent('Warszawa, ul. Magazynowa 10')
  expect(requestedUrls.some((url) => url.includes('/api/pwa/foreman/tasks'))).toBe(false)
  expect(requestedUrls.some((url) => url.includes('/api/pwa/partner/tasks'))).toBe(false)
})

test('routes coordinator /tasks to the coordinator alert list without calling worker runtimes', async () => {
  await seedRememberedSession('coordinator-1', 'Koordynator')
  const requestedUrls: string[] = []
  fetchMock.mockImplementation(async (input) => {
    const url = typeof input === 'string'
      ? input
      : input instanceof Request
        ? input.url
        : input.toString()
    requestedUrls.push(url)

    if (url.endsWith('/api/auth/me')) {
      return createJsonResponse(200, {
        accountId: 'coordinator-1',
        role: 'Contractor',
        accountKind: 'OrdersActor',
        ordersRole: 'Koordynator',
        tenantAccountId: 'tenant-1',
        companyName: 'Acme',
      })
    }

    if (url.endsWith('/api/pwa/coordinator/tasks')) {
      return createJsonResponse(200, {
        alerts: [
          {
            orderId: 'order-1',
            orderNumber: 'ZL/2026/0011',
            eventKind: 'NewOrder',
            eventLabel: 'Nowe zlecenie',
            location: 'Warszawa, ul. Alarmowa 10',
            occurredAt: '2026-05-13T08:15:00.000Z',
          },
        ],
        active: [
          {
            orderId: 'order-1',
            orderNumber: 'ZL/2026/0011',
            location: 'Warszawa, ul. Alarmowa 10',
            executionDate: '2026-05-20',
            businessStatus: 'OczekujeNaDane',
          },
        ],
      })
    }

    if (url.includes('/api/orders-v2/realtime/events')) {
      return createJsonResponse(200, [])
    }

    if (
      url.includes('/api/pwa/foreman/tasks')
      || url.includes('/api/pwa/partner/tasks')
      || url.includes('/api/pwa/warehouseman/tasks')
    ) {
      throw new Error(`Coordinator route must not call another runtime: ${url}`)
    }

    throw new Error(`Unexpected fetch in coordinator router test: ${url}`)
  })

  const router = await renderRoute('/tasks')

  await waitFor(() => expect(router.state.location.pathname).toBe('/tasks'))
  await waitFor(() => expect(screen.getByTestId('pwa-coordinator-tasks-page')).toBeInTheDocument())
  await waitFor(() => expect(screen.getByTestId('pwa-coordinator-alert-order-number')).toHaveTextContent('ZL/2026/0011'))
  expect(screen.getByTestId('pwa-coordinator-alert-event')).toHaveTextContent('Nowe zlecenie')
  expect(requestedUrls.some((url) => url.includes('/api/pwa/foreman/tasks'))).toBe(false)
  expect(requestedUrls.some((url) => url.includes('/api/pwa/partner/tasks'))).toBe(false)
  expect(requestedUrls.some((url) => url.includes('/api/pwa/warehouseman/tasks'))).toBe(false)
})

test('routes coordinator notification deep link to read-only coordinator detail', async () => {
  await seedRememberedSession('coordinator-1', 'Koordynator')
  fetchMock.mockImplementation(async (input) => {
    const url = typeof input === 'string'
      ? input
      : input instanceof Request
        ? input.url
        : input.toString()

    if (url.endsWith('/api/auth/me')) {
      return createJsonResponse(200, {
        accountId: 'coordinator-1',
        role: 'Contractor',
        accountKind: 'OrdersActor',
        ordersRole: 'Koordynator',
        tenantAccountId: 'tenant-1',
        companyName: 'Acme',
      })
    }

    if (url.endsWith('/api/pwa/coordinator/tasks')) {
      return createJsonResponse(200, {
        alerts: [],
        active: [],
      })
    }

    if (url.endsWith('/api/pwa/coordinator/tasks/order-1')) {
      return createJsonResponse(200, {
        orderId: 'order-1',
        orderNumber: 'ZL/2026/0011',
        location: 'Warszawa, ul. Alarmowa 10',
        executionDate: '2026-05-20',
        businessStatus: 'OczekujeNaDane',
        latestAlert: {
          orderId: 'order-1',
          orderNumber: 'ZL/2026/0011',
          eventKind: 'SpecialistResigned',
          eventLabel: 'Rezygnacja z zlecenia przez specjaliste',
          location: 'Warszawa, ul. Alarmowa 10',
          occurredAt: '2026-05-13T09:30:00.000Z',
        },
      })
    }

    if (url.includes('/api/orders-v2/realtime/events')) {
      return createJsonResponse(200, [])
    }

    throw new Error(`Unexpected fetch in coordinator detail router test: ${url}`)
  })

  const router = await renderRoute('/tasks/order-1?event=specialist-resigned')

  await waitFor(() => expect(router.state.location.pathname).toBe('/tasks/order-1'))
  await waitFor(() => expect(screen.getByTestId('pwa-coordinator-task-details-page')).toBeInTheDocument())
  expect(screen.getByTestId('pwa-coordinator-detail-event-banner')).toHaveTextContent('Rezygnacja z zlecenia przez specjaliste')
  expect(screen.queryByText(/otwórz w web/i)).not.toBeInTheDocument()
  expect(screen.queryByText(/open in web/i)).not.toBeInTheDocument()
  expect(screen.queryByText(/actor|uzytkownik|użytkownik/i)).not.toBeInTheDocument()
})

test('routes warehouseman task detail to the warehouseman object list', async () => {
  await seedRememberedSession('warehouseman-1', 'Magazynier')
  const requestedUrls: string[] = []
  fetchMock.mockImplementation(async (input) => {
    const url = typeof input === 'string'
      ? input
      : input instanceof Request
        ? input.url
        : input.toString()
    requestedUrls.push(url)

    if (url.endsWith('/api/auth/me')) {
      return createJsonResponse(200, {
        accountId: 'warehouseman-1',
        role: 'Client',
        accountKind: 'OrdersActor',
        ordersRole: 'Magazynier',
        tenantAccountId: 'tenant-1',
        companyName: 'Acme',
      })
    }

    if (url.endsWith('/api/pwa/warehouseman/tasks')) {
      return createJsonResponse(200, [
        {
          orderId: 'order-1',
          orderNumber: 'ZL/2026/0007',
          executionDate: '2026-04-12',
          location: 'Warszawa, ul. Magazynowa 10',
          warehousemanTask: {
            status: 'open',
            canComplete: false,
            completedAt: null,
            completedObjects: 0,
            totalObjects: 2,
          },
        },
      ])
    }

    if (url.endsWith('/api/pwa/warehouseman/tasks/order-1')) {
      return createJsonResponse(200, {
        orderId: 'order-1',
        orderNumber: 'ZL/2026/0007',
        executionDate: '2026-04-12',
        location: 'Warszawa, ul. Magazynowa 10',
        warehousemanTask: {
          status: 'open',
          canComplete: false,
          completedAt: null,
          completedObjects: 0,
          totalObjects: 2,
        },
        objects: [
          {
            objectId: 'object-1',
            name: 'Regał biały',
            tag: 'OBJ-001',
            status: 'active',
            receiptSeriesStatus: 'empty',
          },
          {
            objectId: 'object-2',
            name: 'Lada chłodnicza',
            tag: 'OBJ-002',
            status: 'active',
            receiptSeriesStatus: 'empty',
          },
        ],
      })
    }

    if (url.includes('/api/orders-v2/realtime/events')) {
      return createJsonResponse(200, [])
    }

    if (url.includes('/api/pwa/foreman/tasks') || url.includes('/api/pwa/partner/tasks')) {
      throw new Error(`Warehouseman detail route must not call another runtime: ${url}`)
    }

    throw new Error(`Unexpected fetch in warehouseman detail router test: ${url}`)
  })

  const router = await renderRoute('/tasks/order-1')

  await waitFor(() => expect(router.state.location.pathname).toBe('/tasks/order-1'))
  await waitFor(() => expect(screen.getByTestId('pwa-warehouseman-task-details-page')).toBeInTheDocument())
  await waitFor(() => expect(screen.getAllByTestId('pwa-warehouseman-object-row')).toHaveLength(2))
  expect(screen.getByTestId('pwa-warehouseman-task-detail-order-number')).toHaveTextContent('ZL/2026/0007')
  expect(screen.getAllByTestId('pwa-warehouseman-object-name')[0]).toHaveTextContent('Regał biały')
  expect(requestedUrls.some((url) => url.includes('/api/pwa/foreman/tasks'))).toBe(false)
  expect(requestedUrls.some((url) => url.includes('/api/pwa/partner/tasks'))).toBe(false)
})

test('routes warehouseman task detail with segmented blocked todo and completed objects', async () => {
  await seedRememberedSession('warehouseman-1', 'Magazynier')
  fetchMock.mockImplementation(async (input) => {
    const url = typeof input === 'string'
      ? input
      : input instanceof Request
        ? input.url
        : input.toString()

    if (url.endsWith('/api/auth/me')) {
      return createJsonResponse(200, {
        accountId: 'warehouseman-1',
        role: 'Client',
        accountKind: 'OrdersActor',
        ordersRole: 'Magazynier',
        tenantAccountId: 'tenant-1',
        companyName: 'Acme',
      })
    }

    if (url.endsWith('/api/pwa/warehouseman/tasks')) {
      return createJsonResponse(200, [
        {
          orderId: 'order-1',
          orderNumber: 'ZL/2026/0007',
          executionDate: '2026-04-12',
          location: 'Warszawa, ul. Magazynowa 10',
          warehousemanTask: {
            status: 'open',
            canComplete: false,
            completedAt: null,
            completedObjects: 1,
            totalObjects: 3,
          },
        },
      ])
    }

    if (url.endsWith('/api/pwa/warehouseman/tasks/order-1')) {
      return createJsonResponse(200, {
        orderId: 'order-1',
        orderNumber: 'ZL/2026/0007',
        executionDate: '2026-04-12',
        location: 'Warszawa, ul. Magazynowa 10',
        warehousemanTask: {
          status: 'open',
          canComplete: false,
          completedAt: null,
          completedObjects: 1,
          totalObjects: 3,
        },
        objects: [
          {
            objectId: 'object-blocked',
            name: 'Regał bez K3',
            tag: 'OBJ-001',
            status: 'active',
            receiptSeriesStatus: 'empty',
            warehouseReceiptGateStatus: 'blocked',
          },
          {
            objectId: 'object-ready',
            name: 'Lada gotowa',
            tag: 'OBJ-002',
            status: 'active',
            receiptSeriesStatus: 'in_progress',
            warehouseReceiptGateStatus: 'ready',
          },
          {
            objectId: 'object-complete',
            name: 'Szafa zaliczona',
            tag: 'OBJ-003',
            status: 'active',
            receiptSeriesStatus: 'complete',
            warehouseReceiptGateStatus: 'ready',
          },
        ],
      })
    }

    if (url.includes('/api/orders-v2/realtime/events')) {
      return createJsonResponse(200, [])
    }

    throw new Error(`Unexpected fetch in warehouseman segmented detail router test: ${url}`)
  })

  await renderRoute('/tasks/order-1')

  await waitFor(() => expect(screen.getByTestId('pwa-warehouseman-objects-segment-todo')).toHaveTextContent('Do zrobienia 1'))
  expect(screen.getByTestId('pwa-warehouseman-objects-segment-blocked')).toHaveTextContent('Zablokowane 1')
  expect(screen.getByTestId('pwa-warehouseman-objects-segment-complete')).toHaveTextContent('Zaliczone 1')
  expect(screen.getByTestId('pwa-warehouseman-objects-segment-panel')).toHaveTextContent('Lada gotowa')
  expect(screen.getByTestId('pwa-warehouseman-object-status')).toHaveTextContent('W trakcie')

  fireEvent.click(screen.getByTestId('pwa-warehouseman-objects-segment-complete'))

  await waitFor(() => expect(screen.getByTestId('pwa-warehouseman-objects-segment-panel')).toHaveTextContent('Szafa zaliczona'))
  expect(screen.getByTestId('pwa-warehouseman-object-row')).toHaveClass('border-success-border')
  expect(screen.getByTestId('pwa-warehouseman-object-status')).toHaveTextContent('Zaliczone')
})

test('routes warehouseman task detail completion through success screen and refreshed list', async () => {
  await seedRememberedSession('warehouseman-1', 'Magazynier')
  let completed = false
  fetchMock.mockImplementation(async (input, init) => {
    const url = typeof input === 'string'
      ? input
      : input instanceof Request
        ? input.url
        : input.toString()

    if (url.endsWith('/api/auth/me')) {
      return createJsonResponse(200, {
        accountId: 'warehouseman-1',
        role: 'Client',
        accountKind: 'OrdersActor',
        ordersRole: 'Magazynier',
        tenantAccountId: 'tenant-1',
        companyName: 'Acme',
      })
    }

    if (url.endsWith('/api/auth/csrf')) {
      return createJsonResponse(200, { csrfToken: 'csrf-token' })
    }

    if (url.endsWith('/api/pwa/warehouseman/tasks')) {
      return createJsonResponse(200, completed
        ? []
        : [
            {
              orderId: 'order-1',
              orderNumber: 'ZL/2026/0007',
              executionDate: '2026-04-12',
              location: 'Warszawa, ul. Magazynowa 10',
              warehousemanTask: {
                status: 'open',
                canComplete: true,
                completedAt: null,
                completedObjects: 1,
                totalObjects: 1,
              },
            },
          ])
    }

    if (url.endsWith('/api/pwa/warehouseman/tasks/order-1')) {
      return createJsonResponse(200, {
        orderId: 'order-1',
        orderNumber: 'ZL/2026/0007',
        executionDate: '2026-04-12',
        location: 'Warszawa, ul. Magazynowa 10',
        warehousemanTask: {
          status: 'open',
          canComplete: true,
          completedAt: null,
          completedObjects: 1,
          totalObjects: 1,
        },
        objects: [
          {
            objectId: 'object-complete',
            name: 'Szafa zaliczona',
            tag: 'OBJ-003',
            status: 'active',
            receiptSeriesStatus: 'complete',
            warehouseReceiptGateStatus: 'ready',
          },
        ],
      })
    }

    if (url.endsWith('/api/orders-v2/orders/order-1/warehouseman-task/complete') && init?.method === 'POST') {
      completed = true
      return new Response(null, { status: 204 })
    }

    if (url.includes('/api/orders-v2/realtime/events')) {
      return createJsonResponse(200, [])
    }

    throw new Error(`Unexpected fetch in warehouseman complete router test: ${url}`)
  })

  const router = await renderRoute('/tasks/order-1')

  await waitFor(() => expect(screen.getByTestId('pwa-warehouseman-task-complete-cta')).toBeInTheDocument())
  await act(async () => {
    fireEvent.click(screen.getByTestId('pwa-warehouseman-task-complete-cta'))
  })

  await waitFor(() => expect(screen.getByTestId('pwa-warehouseman-task-completed-page')).toBeInTheDocument())
  expect(router.state.location.pathname).toBe('/tasks/order-1/warehouseman-completed')
  expect(fetchMock).toHaveBeenCalledWith(
    '/api/orders-v2/orders/order-1/warehouseman-task/complete',
    expect.objectContaining({ method: 'POST' }),
  )
})

test('routes warehouseman object detail with foreman references and blocked gate', async () => {
  await seedRememberedSession('warehouseman-1', 'Magazynier')
  fetchMock.mockImplementation(async (input) => {
    const url = typeof input === 'string'
      ? input
      : input instanceof Request
        ? input.url
        : input.toString()

    if (url.endsWith('/api/auth/me')) {
      return createJsonResponse(200, {
        accountId: 'warehouseman-1',
        role: 'Client',
        accountKind: 'OrdersActor',
        ordersRole: 'Magazynier',
        tenantAccountId: 'tenant-1',
        companyName: 'Acme',
      })
    }

    if (url.endsWith('/api/pwa/warehouseman/tasks')) {
      return createJsonResponse(200, [
        {
          orderId: 'order-1',
          orderNumber: 'ZL/2026/0007',
          executionDate: '2026-04-12',
          location: 'Warszawa, ul. Magazynowa 10',
          warehousemanTask: {
            status: 'open',
            canComplete: false,
            completedAt: null,
            completedObjects: 0,
            totalObjects: 1,
          },
        },
      ])
    }

    if (url.endsWith('/api/orders-v2/orders/order-1/warehouseman-objects/object-1')) {
      return createJsonResponse(200, {
        orderId: 'order-1',
        objectId: 'object-1',
        name: 'Regał biały',
        tag: 'OBJ-001',
        status: 'active',
        warehousemanTask: {
          status: 'open',
          canComplete: false,
          completedAt: null,
          completedObjects: 0,
          totalObjects: 1,
        },
        foremanDemolitionPhotos: [
          {
            mediaId: 'media-1',
            previewUrl: '/api/orders-v2/orders/order-1/foreman-media/media-1/preview',
            shotKey: 'front',
            completedAt: '2026-04-10T12:00:00.000Z',
          },
        ],
        warehouseReceiptGate: {
          status: 'blocked',
          blockers: ['foreman_required_photos', 'k3_approval'],
          foremanRequiredPhotos: {
            completed: 1,
            total: 4,
            missingShotKeys: ['left', 'right', 'back'],
          },
          k3Approval: {
            status: 'not_submitted',
            confirmedAt: null,
            approvedByRole: null,
          },
        },
        warehouseReceiptSeries: {
          status: 'empty',
          completedSlots: 0,
          totalSlots: 5,
        },
        warehouseReceiptSlots: [],
      })
    }

    if (url.includes('/api/orders-v2/realtime/events')) {
      return createJsonResponse(200, [])
    }

    if (url.includes('/api/pwa/foreman/tasks') || url.includes('/api/pwa/partner/tasks')) {
      throw new Error(`Warehouseman object route must not call another runtime: ${url}`)
    }

    throw new Error(`Unexpected fetch in warehouseman object router test: ${url}`)
  })

  const router = await renderRoute('/tasks/order-1/objects/object-1')

  await waitFor(() => expect(router.state.location.pathname).toBe('/tasks/order-1/objects/object-1'))
  await waitFor(() => expect(screen.getByTestId('pwa-warehouseman-object-details-page')).toBeInTheDocument())
  await waitFor(() => expect(screen.getByTestId('pwa-warehouseman-object-title')).toHaveTextContent('Regał biały'))
  expect(screen.getAllByTestId('pwa-warehouseman-foreman-reference-photo')).toHaveLength(1)
  expect(screen.getByTestId('pwa-warehouseman-object-gate-blocked')).toBeInTheDocument()
  expect(screen.queryByTestId('pwa-warehouseman-object-primary-cta')).not.toBeInTheDocument()
})

test('routes warehouseman object detail with ready gate and photo CTA', async () => {
  await seedRememberedSession('warehouseman-1', 'Magazynier')
  fetchMock.mockImplementation(async (input) => {
    const url = typeof input === 'string'
      ? input
      : input instanceof Request
        ? input.url
        : input.toString()

    if (url.endsWith('/api/auth/me')) {
      return createJsonResponse(200, {
        accountId: 'warehouseman-1',
        role: 'Client',
        accountKind: 'OrdersActor',
        ordersRole: 'Magazynier',
        tenantAccountId: 'tenant-1',
        companyName: 'Acme',
      })
    }

    if (url.endsWith('/api/pwa/warehouseman/tasks')) {
      return createJsonResponse(200, [
        {
          orderId: 'order-1',
          orderNumber: 'ZL/2026/0007',
          executionDate: '2026-04-12',
          location: 'Warszawa, ul. Magazynowa 10',
          warehousemanTask: {
            status: 'open',
            canComplete: false,
            completedAt: null,
            completedObjects: 0,
            totalObjects: 1,
          },
        },
      ])
    }

    if (url.endsWith('/api/orders-v2/orders/order-1/warehouseman-objects/object-1')) {
      return createJsonResponse(200, {
        orderId: 'order-1',
        objectId: 'object-1',
        name: 'Regał biały',
        tag: 'OBJ-001',
        status: 'active',
        warehousemanTask: {
          status: 'open',
          canComplete: false,
          completedAt: null,
          completedObjects: 0,
          totalObjects: 1,
        },
        foremanDemolitionPhotos: ['front', 'left', 'right', 'back'].map((shotKey, index) => ({
          mediaId: `media-${index + 1}`,
          previewUrl: `/api/orders-v2/orders/order-1/foreman-media/media-${index + 1}/preview`,
          shotKey,
          completedAt: '2026-04-10T12:00:00.000Z',
        })),
        warehouseReceiptGate: {
          status: 'ready',
          blockers: [],
          foremanRequiredPhotos: {
            completed: 4,
            total: 4,
            missingShotKeys: [],
          },
          k3Approval: {
            status: 'confirmed',
            confirmedAt: '2026-04-10T12:30:00.000Z',
            approvedByRole: 'Partner',
          },
        },
        warehouseReceiptSeries: {
          status: 'empty',
          completedSlots: 0,
          totalSlots: 5,
        },
        warehouseReceiptSlots: [],
      })
    }

    if (url.includes('/api/orders-v2/realtime/events')) {
      return createJsonResponse(200, [])
    }

    throw new Error(`Unexpected fetch in ready warehouseman object router test: ${url}`)
  })

  const router = await renderRoute('/tasks/order-1/objects/object-1')

  await waitFor(() => expect(router.state.location.pathname).toBe('/tasks/order-1/objects/object-1'))
  await waitFor(() => expect(screen.getByTestId('pwa-warehouseman-object-details-page')).toBeInTheDocument())
  await waitFor(() => expect(screen.getByTestId('pwa-warehouseman-object-primary-cta')).toBeInTheDocument())
  expect(screen.queryByTestId('pwa-warehouseman-object-gate-blocked')).not.toBeInTheDocument()
})

test('routes partner task detail links to the partner detail without calling foreman endpoints', async () => {
  await seedRememberedSession('partner-1', 'Partner')
  fetchMock.mockImplementation(async (input) => {
    const url = typeof input === 'string'
      ? input
      : input instanceof Request
        ? input.url
        : input.toString()

    if (url.endsWith('/api/auth/me')) {
      return createJsonResponse(200, {
        accountId: 'partner-1',
        role: 'Client',
        accountKind: 'OrdersActor',
        ordersRole: 'Partner',
        tenantAccountId: 'tenant-1',
        companyName: 'Acme',
      })
    }

    if (url.endsWith('/api/pwa/partner/tasks')) {
      return createJsonResponse(200, {
        active: [
          {
            orderId: 'order-1',
            orderNumber: 'ZL/2026/0001',
            address: 'Warszawa, ul. Prosta 10',
            listStatus: 'active',
            completedAt: null,
          },
        ],
        completed: [],
      })
    }

    if (url.endsWith('/api/orders-v2/orders/order-1/partner-view')) {
      return createJsonResponse(200, {
        orderId: 'order-1',
        orderNumber: 'ZL/2026/0001',
        executionDate: '2026-04-10',
        location: 'Warszawa, ul. Prosta 10',
        businessStatus: 'WRealizacji',
        foremanWorkflowStatus: 'W_REALIZACJI',
        foremanContact: {
          fullName: 'Jan Brygadzista',
          phone: '+48 700 100 100',
          contactPrompt: 'Skontaktuj się z brygadzistą.',
        },
        beforePartnerConfirmation: {
          status: 'not_sent',
          sentAt: null,
          confirmedAt: null,
          approvedByRole: null,
          note: null,
        },
        afterPartnerConfirmation: {
          status: 'not_sent',
          sentAt: null,
          confirmedAt: null,
          approvedByRole: null,
          note: null,
        },
        workDocumentation: {
          isAvailable: false,
          fileName: null,
          downloadUrl: null,
          fingerprint: null,
          status: 'not_available',
          generatedAt: null,
        },
        beforePhotos: [],
        afterPhotos: [],
        beforeAttempts: [],
        afterAttempts: [],
        availableActions: [],
      })
    }

    if (url.includes('/api/orders-v2/realtime/events')) {
      return createJsonResponse(200, [])
    }

    if (url.includes('/api/pwa/foreman/tasks') || url.includes('/api/orders-v2/orders/order-1/foreman-workflow')) {
      throw new Error(`Partner detail route must not call foreman runtime: ${url}`)
    }

    throw new Error(`Unexpected fetch in partner deep-link router test: ${url}`)
  })

  const router = await renderRoute('/tasks/order-1')

  await waitFor(() => expect(router.state.location.pathname).toBe('/tasks/order-1'))
  await waitFor(() => expect(screen.getByTestId('pwa-partner-task-details-page')).toBeInTheDocument())
  await waitFor(() => expect(screen.getByTestId('pwa-partner-foreman-contact-card')).toHaveTextContent('Jan Brygadzista'))
})

test('does not silently redirect removed legacy start-work routes back into the editor flow', async () => {
  await seedRememberedSession()
  fetchMock.mockImplementation(async (input) => {
    const url = typeof input === 'string'
      ? input
      : input instanceof Request
        ? input.url
        : input.toString()

    if (url.endsWith('/api/auth/me')) {
      return createJsonResponse(200, {
        accountId: 'account-1',
        role: 'Contractor',
        accountKind: 'OrdersActor',
        ordersRole: 'Pracownik',
        tenantAccountId: 'tenant-1',
        companyName: 'Acme',
      })
    }

    if (url.endsWith('/api/pwa/foreman/tasks')) {
      return createTasksListResponse()
    }

    throw new Error(`Unexpected fetch in router test: ${url}`)
  })

  const router = await renderRoute('/tasks/order-1/workflow/start-work/capture')

  await waitFor(() => expect(router.state.location.pathname).toBe('/tasks'))
})

test('does not silently redirect removed legacy start-work photo routes back into the editor flow', async () => {
  await seedRememberedSession()
  fetchMock.mockImplementation(async (input) => {
    const url = typeof input === 'string'
      ? input
      : input instanceof Request
        ? input.url
        : input.toString()

    if (url.endsWith('/api/auth/me')) {
      return createJsonResponse(200, {
        accountId: 'account-1',
        role: 'Contractor',
        accountKind: 'OrdersActor',
        ordersRole: 'Pracownik',
        tenantAccountId: 'tenant-1',
        companyName: 'Acme',
      })
    }

    if (url.endsWith('/api/pwa/foreman/tasks')) {
      return createTasksListResponse()
    }

    throw new Error(`Unexpected fetch in router test: ${url}`)
  })

  const router = await renderRoute('/tasks/order-1/workflow/start-work/photo/media-1')

  await waitFor(() => expect(router.state.location.pathname).toBe('/tasks'))
})

test('registers K2 routes for overview, object details and CRO flow', () => {
  const paths = collectPaths(routes)

  expect(paths).toEqual(expect.arrayContaining([
    '/tasks/:orderId/workflow/during',
    '/tasks/:orderId/workflow/during/object/:objectId',
    '/tasks/:orderId/workflow/during/cro',
  ]))
})
