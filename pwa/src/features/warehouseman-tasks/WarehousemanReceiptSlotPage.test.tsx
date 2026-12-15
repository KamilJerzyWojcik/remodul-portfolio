import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { I18nProvider } from '../../i18n/I18nProvider'
import { ThemeProvider } from '../../theme/ThemeProvider'
import { WarehousemanReceiptSlotPage } from './WarehousemanReceiptSlotPage'
import type { WarehousemanObjectDetail, WarehousemanTaskDetails } from './warehousemanTaskTypes'

const mocks = vi.hoisted(() => ({
  logout: vi.fn(),
  refreshObjectDetail: vi.fn(),
  uploadWarehousemanReceiptSlot: vi.fn(),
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

vi.mock('./warehousemanTasksApi', () => ({
  uploadWarehousemanReceiptSlot: (...args: unknown[]) => mocks.uploadWarehousemanReceiptSlot(...args),
}))

function emptySlot(slotKey: string) {
  return { slotKey, mediaId: null, previewUrl: null, status: 'empty', completedAt: null }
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
      totalObjects: 1,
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
    warehouseReceiptSlots: ['front', 'left', 'right', 'back', 'nameplate'].map(emptySlot),
    ...overrides,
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
      totalObjects: 1,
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
    ],
  }
}

function setMediaDevices(value: { getUserMedia: ReturnType<typeof vi.fn> } | undefined) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value,
  })
}

function mockCameraStream() {
  const stream = {
    getTracks: () => [{ stop: vi.fn() }],
  } as unknown as MediaStream
  setMediaDevices({ getUserMedia: vi.fn().mockResolvedValue(stream) })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
}

function LocationProbe() {
  const location = useLocation()
  return <output data-testid="route-location">{location.pathname}</output>
}

function renderSlotPage({
  slotKey = 'front',
  detail = createDetail(),
  routeState = { flowMode: 'manual' },
}: {
  slotKey?: string
  detail?: WarehousemanObjectDetail
  routeState?: unknown
} = {}) {
  mocks.runtimeValue = {
    isHydrated: true,
    hasOfflineSnapshot: true,
    canPersistOffline: true,
    tasks: [],
    detailsByOrderId: {
      'order-1': createOrderDetails(),
    },
    objectDetailsByKey: {
      'order-1::object-1': detail,
    },
    taskDetailStatusByOrderId: {
      'order-1': 'loaded',
    },
    objectDetailStatusByKey: {
      'order-1::object-1': 'loaded',
    },
    syncState: 'synced',
    lastSuccessfulSyncAt: '2026-04-10T12:30:00.000Z',
    refreshTasks: vi.fn(),
    refreshTaskDetails: vi.fn(),
    refreshObjectDetail: mocks.refreshObjectDetail,
  }

  return render(
    <I18nProvider initialLanguage="pl">
      <ThemeProvider>
        <MemoryRouter
          initialEntries={[{
            pathname: `/tasks/order-1/objects/object-1/receipt/${slotKey}`,
            state: routeState,
          }]}
        >
          <Routes>
            <Route
              path="/tasks/:orderId/objects/:objectId/receipt/:slotKey"
              element={(
                <>
                  <WarehousemanReceiptSlotPage />
                  <LocationProbe />
                </>
              )}
            />
            <Route path="/tasks/:orderId/objects/:objectId" element={<LocationProbe />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </I18nProvider>,
  )
}

describe('WarehousemanReceiptSlotPage', () => {
  beforeEach(() => {
    mocks.logout.mockReset()
    mocks.refreshObjectDetail.mockReset()
    mocks.uploadWarehousemanReceiptSlot.mockReset()
    mocks.uploadWarehousemanReceiptSlot.mockResolvedValue({
      mediaId: 'receipt-front-1',
      slotKey: 'front',
      storedPath: 'warehouseman-receipts/order-1/object-1/front.jpg',
    })
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:warehouseman-slot')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    setMediaDevices(undefined)
  })

  test('guided save uploads the current slot and moves to the next missing slot', async () => {
    renderSlotPage({ routeState: { flowMode: 'guided' } })

    const file = new File(['front'], 'front.jpg', { type: 'image/jpeg' })
    fireEvent.change(await screen.findByTestId('pwa-warehouseman-receipt-slot-file-input'), {
      target: { files: [file] },
    })

    await waitFor(() => expect(screen.getByTestId('pwa-warehouseman-receipt-slot-review-page')).toBeInTheDocument())

    fireEvent.click(screen.getByTestId('pwa-warehouseman-receipt-slot-confirm'))

    await waitFor(() => expect(mocks.uploadWarehousemanReceiptSlot).toHaveBeenCalledTimes(1))
    expect(mocks.uploadWarehousemanReceiptSlot).toHaveBeenCalledWith(
      'order-1',
      'object-1',
      'front',
      file,
    )
    await waitFor(() => {
      expect(screen.getByTestId('route-location')).toHaveTextContent('/tasks/order-1/objects/object-1/receipt/left')
    })
  })

  test('returns to the warehouseman object when an auto-opened receipt camera is cancelled', async () => {
    mockCameraStream()
    renderSlotPage({
      routeState: {
        flowMode: 'guided',
        workflowPhotoAutoOpenCamera: true,
      },
    })

    expect(await screen.findByTestId('pwa-workflow-camera-capture')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-workflow-camera-cancel'))

    await waitFor(() => {
      expect(screen.getByTestId('route-location')).toHaveTextContent('/tasks/order-1/objects/object-1')
    })
    expect(screen.queryByTestId('pwa-warehouseman-receipt-slot-capture-card')).not.toBeInTheDocument()
  })

  test('guided save on the last missing slot returns to the object summary', async () => {
    renderSlotPage({
      slotKey: 'nameplate',
      routeState: { flowMode: 'guided' },
      detail: createDetail({
        warehouseReceiptSeries: {
          status: 'in_progress',
          completedSlots: 4,
          totalSlots: 5,
        },
        warehouseReceiptSlots: [
          completeSlot('front'),
          completeSlot('left'),
          completeSlot('right'),
          completeSlot('back'),
          emptySlot('nameplate'),
        ],
      }),
    })

    fireEvent.change(await screen.findByTestId('pwa-warehouseman-receipt-slot-file-input'), {
      target: { files: [new File(['nameplate'], 'nameplate.jpg', { type: 'image/jpeg' })] },
    })
    fireEvent.click(await screen.findByTestId('pwa-warehouseman-receipt-slot-confirm'))

    await waitFor(() => {
      expect(screen.getByTestId('route-location')).toHaveTextContent('/tasks/order-1/objects/object-1')
    })
  })

  test('completed slot opens saved preview and replacement saves the change', async () => {
    renderSlotPage({
      detail: createDetail({
        warehouseReceiptSeries: {
          status: 'in_progress',
          completedSlots: 1,
          totalSlots: 5,
        },
        warehouseReceiptSlots: [
          completeSlot('front'),
          emptySlot('left'),
          emptySlot('right'),
          emptySlot('back'),
          emptySlot('nameplate'),
        ],
      }),
    })

    expect(await screen.findByTestId('pwa-warehouseman-receipt-slot-preview-page')).toBeInTheDocument()

    const replacement = new File(['front-new'], 'front-new.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByTestId('pwa-warehouseman-receipt-slot-file-input'), {
      target: { files: [replacement] },
    })
    fireEvent.click(await screen.findByTestId('pwa-warehouseman-receipt-slot-confirm'))

    await waitFor(() => expect(mocks.uploadWarehousemanReceiptSlot).toHaveBeenCalledWith(
      'order-1',
      'object-1',
      'front',
      replacement,
    ))
    await waitFor(() => {
      expect(screen.getByTestId('route-location')).toHaveTextContent('/tasks/order-1/objects/object-1')
    })
  })

  test('completed slot preview relies on shell back instead of a duplicate local back button', async () => {
    renderSlotPage({
      detail: createDetail({
        warehouseReceiptSeries: {
          status: 'in_progress',
          completedSlots: 1,
          totalSlots: 5,
        },
        warehouseReceiptSlots: [
          completeSlot('front'),
          emptySlot('left'),
          emptySlot('right'),
          emptySlot('back'),
          emptySlot('nameplate'),
        ],
      }),
    })

    expect(await screen.findByTestId('pwa-warehouseman-receipt-slot-preview-page')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Wróć do obiektu' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Zmień zdjęcie' })).toBeInTheDocument()
  })

  test('completed slot stays in preview and replace opens the camera without returning to the capture card', async () => {
    renderSlotPage({
      detail: createDetail({
        warehouseReceiptSeries: {
          status: 'in_progress',
          completedSlots: 1,
          totalSlots: 5,
        },
        warehouseReceiptSlots: [
          completeSlot('front'),
          emptySlot('left'),
          emptySlot('right'),
          emptySlot('back'),
          emptySlot('nameplate'),
        ],
      }),
    })
    mockCameraStream()

    expect(await screen.findByTestId('pwa-warehouseman-receipt-slot-preview-page')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-warehouseman-receipt-slot-capture-card')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-warehouseman-receipt-slot-replace'))

    const camera = await screen.findByTestId('pwa-workflow-camera-capture')
    expect(within(camera).getByTestId('pwa-workflow-camera-prompt')).toHaveTextContent('Przód')
    expect(screen.queryByTestId('pwa-warehouseman-receipt-slot-capture-card')).not.toBeInTheDocument()
  })

  test('upload failure keeps the selected draft available for retry', async () => {
    mocks.uploadWarehousemanReceiptSlot.mockRejectedValueOnce(new Error('network'))
    renderSlotPage()

    fireEvent.change(await screen.findByTestId('pwa-warehouseman-receipt-slot-file-input'), {
      target: { files: [new File(['front'], 'front.jpg', { type: 'image/jpeg' })] },
    })
    fireEvent.click(await screen.findByTestId('pwa-warehouseman-receipt-slot-confirm'))

    expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się zapisać zdjęcia')
    expect(screen.getByTestId('pwa-warehouseman-receipt-slot-review-page')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-warehouseman-receipt-slot-review-preview')).toHaveAttribute(
      'src',
      'blob:warehouseman-slot',
    )
  })
})
