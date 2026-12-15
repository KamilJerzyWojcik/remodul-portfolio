import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { ApiError } from '../../shared/api/apiClient'
import { clearWarehousemanReceiptStore } from './warehousemanReceiptStore'
import { useWarehousemanReceiptDraft } from './useWarehousemanReceiptDraft'

const uploadWarehousemanReceiptSlotMock = vi.fn()
const readSnapshotMock = vi.fn()
const writeSnapshotMock = vi.fn()
const deleteSnapshotMock = vi.fn()
const readBlobMock = vi.fn()
const writeBlobMock = vi.fn()
const deleteBlobMock = vi.fn()
const deleteScopeBlobsMock = vi.fn()

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    status: 'authenticated',
    session: {
      accountId: 'warehouseman-1',
      tenantAccountId: 'tenant-1',
      accountKind: 'OrdersActor',
      role: 'Contractor',
      ordersRole: 'Magazynier',
      companyName: 'Acme',
    },
  }),
}))

vi.mock('./warehousemanTasksApi', () => ({
  uploadWarehousemanReceiptSlot: (...args: unknown[]) => uploadWarehousemanReceiptSlotMock(...args),
}))

vi.mock('./warehousemanReceiptOfflineStore', async () => {
  const actual = await vi.importActual<typeof import('./warehousemanReceiptOfflineStore')>('./warehousemanReceiptOfflineStore')
  return {
    ...actual,
    warehousemanReceiptOfflineStore: {
      readSnapshot: (...args: unknown[]) => readSnapshotMock(...args),
      writeSnapshot: (...args: unknown[]) => writeSnapshotMock(...args),
      deleteSnapshot: (...args: unknown[]) => deleteSnapshotMock(...args),
      readBlob: (...args: unknown[]) => readBlobMock(...args),
      writeBlob: (...args: unknown[]) => writeBlobMock(...args),
      deleteBlob: (...args: unknown[]) => deleteBlobMock(...args),
      deleteScopeBlobs: (...args: unknown[]) => deleteScopeBlobsMock(...args),
    },
  }
})

function HookHarness() {
  const { draft, saveSlot } = useWarehousemanReceiptDraft('order-1')
  const front = draft.objects['object-1']?.slots.front
  const left = draft.objects['object-1']?.slots.left

  return (
    <>
      <div data-testid="front-sync">{front?.syncState ?? 'none'}</div>
      <div data-testid="left-sync">{left?.syncState ?? 'none'}</div>
      <button
        type="button"
        data-testid="save-front"
        onClick={() => void saveSlot('object-1', 'front', new File(['front'], 'front.jpg', { type: 'image/jpeg' })).catch(() => undefined)}
      >
        Save front
      </button>
    </>
  )
}

describe('useWarehousemanReceiptDraft', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:receipt-preview') })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
    readSnapshotMock.mockResolvedValue(null)
    writeSnapshotMock.mockResolvedValue(undefined)
    deleteSnapshotMock.mockResolvedValue(undefined)
    readBlobMock.mockResolvedValue(null)
    writeBlobMock.mockResolvedValue(undefined)
    deleteBlobMock.mockResolvedValue(undefined)
    deleteScopeBlobsMock.mockResolvedValue(undefined)
    uploadWarehousemanReceiptSlotMock.mockResolvedValue({ mediaId: 'media-1', slotKey: 'front', storedPath: '/x' })
  })

  afterEach(() => {
    clearWarehousemanReceiptStore('warehouseman-1::tenant-1::order-1')
    vi.clearAllMocks()
  })

  test('uploads a slot immediately while online', async () => {
    render(<HookHarness />)

    fireEvent.click(screen.getByTestId('save-front'))

    await waitFor(() => expect(uploadWarehousemanReceiptSlotMock).toHaveBeenCalledWith('order-1', 'object-1', 'front', expect.any(File)))
    await waitFor(() => expect(screen.getByTestId('front-sync')).toHaveTextContent('synced'))
  })

  test('queues a slot captured offline and re-uploads it on reconnect without touching other slots', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    uploadWarehousemanReceiptSlotMock.mockRejectedValue(new ApiError('Network error', 0, 'NETWORK_ERROR'))
    readBlobMock.mockResolvedValue(new Blob(['front'], { type: 'image/jpeg' }))

    render(<HookHarness />)

    fireEvent.click(screen.getByTestId('save-front'))

    // Offline: the front slot is parked as queued, the blob is buffered, other slots untouched.
    await waitFor(() => expect(screen.getByTestId('front-sync')).toHaveTextContent('queued'))
    expect(screen.getByTestId('left-sync')).toHaveTextContent('none')
    await waitFor(() => expect(writeBlobMock).toHaveBeenCalled())

    // Reconnect: the online event replays the buffered slot upload.
    uploadWarehousemanReceiptSlotMock.mockResolvedValue({ mediaId: 'media-1', slotKey: 'front', storedPath: '/x' })
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    act(() => {
      window.dispatchEvent(new Event('online'))
    })

    await waitFor(() => expect(screen.getByTestId('front-sync')).toHaveTextContent('synced'))
    expect(uploadWarehousemanReceiptSlotMock).toHaveBeenCalledTimes(2)
  })
})
