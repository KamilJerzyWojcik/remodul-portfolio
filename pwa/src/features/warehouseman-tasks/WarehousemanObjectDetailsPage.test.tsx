import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { I18nProvider } from '../../i18n/I18nProvider'
import type { Language } from '../../i18n/messages'
import { ThemeProvider } from '../../theme/ThemeProvider'
import { WarehousemanObjectDetailsPage } from './WarehousemanObjectDetailsPage'
import type {
  WarehousemanObjectDetail,
  WarehousemanTaskDetails,
} from './warehousemanTaskTypes'

const mocks = vi.hoisted(() => ({
  logout: vi.fn(),
  refreshObjectDetail: vi.fn(),
  runtimeValue: null as unknown,
}))

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    session: {    },
    logout: mocks.logout,
  }),
}))

vi.mock('./WarehousemanTasksRuntimeContext', () => ({
  useWarehousemanTasksRuntime: () => mocks.runtimeValue,
}))

function createDetail(overrides: Partial<WarehousemanObjectDetail> = {}): WarehousemanObjectDetail {
  return {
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
      totalObjects: 2,
    },
    foremanDemolitionPhotos: ['front', 'left', 'right', 'back'].map((shotKey, index) => ({
      mediaId: `foreman-${index + 1}`,
      previewUrl: null,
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
    warehouseReceiptSlots: [
      { slotKey: 'front', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
      { slotKey: 'left', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
      { slotKey: 'right', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
      { slotKey: 'back', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
      { slotKey: 'nameplate', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
    ],
    ...overrides,
  }
}

function completeSlot(slotKey: string) {
  return {
    slotKey,
    mediaId: `receipt-${slotKey}`,
    previewUrl: null,
    status: 'complete',
    completedAt: '2026-04-10T13:00:00.000Z',
  }
}

function createOrderDetails(): WarehousemanTaskDetails {
  return {
    orderId: 'order-1',
    orderNumber: 'ORD-1',
    executionDate: '2026-04-10',
    location: 'Warszawa',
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
        warehouseReceiptGateStatus: 'ready',
      },
      {
        objectId: 'object-2',
        name: 'Szafa metalowa',
        tag: 'OBJ-002',
        status: 'active',
        receiptSeriesStatus: 'empty',
        warehouseReceiptGateStatus: 'ready',
      },
    ],
  }
}

function LocationProbe() {
  const location = useLocation()
  return (
    <output data-testid="route-location">
      {location.pathname}
      {'|'}
      {JSON.stringify(location.state ?? null)}
    </output>
  )
}

function renderPage({
  detail = createDetail(),
  orderDetails = createOrderDetails(),
  objectDetailStatus = 'loaded',
  initialLanguage = 'pl',
}: {
  detail?: WarehousemanObjectDetail | null
  orderDetails?: WarehousemanTaskDetails
  objectDetailStatus?: 'idle' | 'loading' | 'loaded' | 'not_found' | 'error'
  initialLanguage?: Language
} = {}) {
  mocks.runtimeValue = {
    isHydrated: true,
    hasOfflineSnapshot: true,
    canPersistOffline: true,
    tasks: [],
    detailsByOrderId: {
      'order-1': orderDetails,
    },
    objectDetailsByKey: detail ? {
      'order-1::object-1': detail,
    } : {},
    taskDetailStatusByOrderId: {
      'order-1': 'loaded',
    },
    objectDetailStatusByKey: {
      'order-1::object-1': objectDetailStatus,
    },
    syncState: 'synced',
    lastSuccessfulSyncAt: '2026-04-10T12:30:00.000Z',
    refreshTasks: vi.fn(),
    refreshTaskDetails: vi.fn(),
    refreshObjectDetail: mocks.refreshObjectDetail,
  }

  return render(
    <I18nProvider initialLanguage={initialLanguage}>
      <ThemeProvider>
        <MemoryRouter initialEntries={['/tasks/order-1/objects/object-1']}>
          <Routes>
            <Route
              path="/tasks/:orderId/objects/:objectId"
              element={(
                <>
                  <WarehousemanObjectDetailsPage />
                  <LocationProbe />
                </>
              )}
            />
            <Route path="/tasks/:orderId/objects/:objectId/receipt/:slotKey" element={<LocationProbe />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </I18nProvider>,
  )
}

describe('WarehousemanObjectDetailsPage', () => {
  beforeEach(() => {
    mocks.logout.mockReset()
    mocks.refreshObjectDetail.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('puts warehouse receipt photos before foreman reference and keeps reference collapsed in ready state', async () => {
    renderPage()

    await waitFor(() => expect(screen.getByTestId('pwa-warehouseman-object-cockpit')).toBeInTheDocument())

    const receiptGrid = screen.getByTestId('pwa-warehouseman-receipt-slots')
    const foremanReference = screen.getByTestId('pwa-warehouseman-foreman-reference')
    expect(receiptGrid.compareDocumentPosition(foremanReference) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    const referenceToggle = screen.getByTestId('pwa-warehouseman-foreman-reference-toggle')
    expect(referenceToggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByTestId('pwa-warehouseman-foreman-reference-photo')).not.toBeInTheDocument()
  })

  test('clicking the primary action opens the first missing receipt slot in guided camera mode', async () => {
    renderPage()

    fireEvent.click(await screen.findByTestId('pwa-warehouseman-object-primary-cta'))

    await waitFor(() => {
      expect(screen.getByTestId('route-location')).toHaveTextContent(
        '/tasks/order-1/objects/object-1/receipt/front|{"flowMode":"guided","workflowPhotoAutoOpenCamera":true}',
      )
    })
  })

  test('localizes backend client warehouse tag in Ukrainian object detail', async () => {
    renderPage({
      initialLanguage: 'uk',
      detail: createDetail({ tag: 'Magazyn klienta' }),
    })

    expect(await screen.findByTestId('pwa-warehouseman-object-cockpit')).toBeInTheDocument()
    expect(screen.getByText('Склад клієнта')).toBeInTheDocument()
    expect(screen.queryByText('Magazyn klienta')).not.toBeInTheDocument()
  })

  test('shows the real blocker instead of a capture step when the receipt gate is not ready', async () => {
    renderPage({
      detail: createDetail({
        foremanDemolitionPhotos: [],
        warehouseReceiptGate: {
          status: 'blocked',
          blockers: ['foreman_required_photos', 'k3_approval'],
          foremanRequiredPhotos: {
            completed: 0,
            total: 4,
            missingShotKeys: ['front', 'left', 'right', 'back'],
          },
          k3Approval: {
            status: 'not_submitted',
            confirmedAt: null,
            approvedByRole: null,
          },
        },
      }),
    })

    const cockpit = await screen.findByTestId('pwa-warehouseman-object-cockpit')
    expect(cockpit).toHaveTextContent('Zdjęcia magazyniera są jeszcze zablokowane')
    expect(cockpit).not.toHaveTextContent('Zrób 1/5')
    expect(screen.queryByTestId('pwa-warehouseman-object-primary-cta')).not.toBeInTheDocument()
    expect(screen.getByTestId('pwa-warehouseman-receipt-slot-front')).toBeDisabled()
  })

  test('keeps the object screen in loading state before the first detail response', async () => {
    renderPage({
      detail: null,
      objectDetailStatus: 'idle',
    })

    expect(await screen.findByTestId('pwa-warehouseman-object-loading')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-warehouseman-object-unavailable')).not.toBeInTheDocument()
  })

  test('shows unavailable only after the object detail returns not found', async () => {
    renderPage({
      detail: null,
      objectDetailStatus: 'not_found',
    })

    expect(await screen.findByTestId('pwa-warehouseman-object-unavailable')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-warehouseman-object-loading')).not.toBeInTheDocument()
  })

  test('shows retry when the object detail request fails without pretending the object disappeared', async () => {
    renderPage({
      detail: null,
      objectDetailStatus: 'error',
    })

    expect(await screen.findByTestId('pwa-warehouseman-object-error')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-warehouseman-object-unavailable')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-warehouseman-object-retry'))

    await waitFor(() => {
      expect(mocks.refreshObjectDetail).toHaveBeenCalledWith('order-1', 'object-1')
    })
  })

  test('clicking an empty slot opens that slot in manual capture mode', async () => {
    renderPage()

    fireEvent.click(await screen.findByTestId('pwa-warehouseman-receipt-slot-front'))

    await waitFor(() => {
      expect(screen.getByTestId('route-location')).toHaveTextContent(
        '/tasks/order-1/objects/object-1/receipt/front|{"flowMode":"manual","workflowPhotoAutoOpenCamera":true}',
      )
    })
  })

  test('clicking a completed slot opens preview and edit for that slot', async () => {
    renderPage({
      detail: createDetail({
        warehouseReceiptSeries: {
          status: 'in_progress',
          completedSlots: 1,
          totalSlots: 5,
        },
        warehouseReceiptSlots: [
          completeSlot('front'),
          { slotKey: 'left', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
          { slotKey: 'right', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
          { slotKey: 'back', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
          { slotKey: 'nameplate', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
        ],
      }),
    })

    fireEvent.click(await screen.findByTestId('pwa-warehouseman-receipt-slot-front'))

    await waitFor(() => {
      expect(screen.getByTestId('route-location')).toHaveTextContent(
        '/tasks/order-1/objects/object-1/receipt/front|{"flowMode":"manual"}',
      )
    })
  })

  test('shows warehouse receipt success and next object action after all slots are complete', async () => {
    renderPage({
      detail: createDetail({
        warehouseReceiptSeries: {
          status: 'complete',
          completedSlots: 5,
          totalSlots: 5,
        },
        warehouseReceiptSlots: ['front', 'left', 'right', 'back', 'nameplate'].map(completeSlot),
      }),
    })

    expect(await screen.findByTestId('pwa-warehouseman-receipt-success')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-warehouseman-next-object-cta'))

    await waitFor(() => {
      expect(screen.getByTestId('route-location')).toHaveTextContent(
        '/tasks/order-1/objects/object-2',
      )
    })
  })
})
