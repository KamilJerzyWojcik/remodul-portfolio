import { act, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { prunePhotoEvidenceRuntimeRegistry } from './photoEvidence/photoEvidenceRuntime'
import { useAfterWorkflow } from './useAfterWorkflow'
import type { OrdersRealtimeEvent } from '../ordersRealtime'

const getForemanWorkflowMock = vi.fn()
const readSnapshotMock = vi.fn()
const writeSnapshotMock = vi.fn()
const deleteSnapshotMock = vi.fn()
const readBlobMock = vi.fn()
const writeBlobMock = vi.fn()
const deleteBlobMock = vi.fn()
const deleteScopeBlobsMock = vi.fn()
const handleConfirmedSessionLossMock = vi.fn()
const orderRealtimeSubscribers = new Set<(event: OrdersRealtimeEvent) => void>()
let realtimeStatus: 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error' = 'connected'
let realtimeReconnectVersion = 0

vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    status: 'authenticated',
    sessionTrust: 'verified',
    session: {
      accountId: 'worker-1',
      tenantAccountId: 'tenant-1',
      accountKind: 'OrdersActor',
      role: 'Contractor',
      ordersRole: 'Pracownik',
      companyName: 'Acme',
    },
    handleConfirmedSessionLoss: handleConfirmedSessionLossMock,
  }),
}))

vi.mock('../OrdersRealtimeProvider', () => ({
  useOrdersRealtime: () => ({
    reconnectVersion: realtimeReconnectVersion,
    status: realtimeStatus,
    subscribe: vi.fn(),
    subscribeToOrder: (orderId: string, handler: (event: OrdersRealtimeEvent) => void) => {
      const wrapped = (event: OrdersRealtimeEvent) => {
        if (event.orderId === orderId) {
          handler(event)
        }
      }
      orderRealtimeSubscribers.add(wrapped)
      return () => {
        orderRealtimeSubscribers.delete(wrapped)
      }
    },
  }),
}))

vi.mock('../../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    language: 'pl' as const,
    setLanguage: vi.fn(),
    t: (key: string) => key,
    tx: (key: string, params: Record<string, string | number>) => `${key}:${JSON.stringify(params)}`,
    formatDate: (value: Date | string | number) => String(value),
  }),
}))

vi.mock('./workflowApi', () => ({
  completeForemanMediaReplacement: vi.fn(),
  completeForemanMediaUpload: vi.fn(),
  finalizeAfterWorkflow: vi.fn(),
  getForemanWorkflow: (...args: unknown[]) => getForemanWorkflowMock(...args),
  initForemanMedia: vi.fn(),
  startBeforeWorkflow: vi.fn(),
  submitBeforeWorkflow: vi.fn(),
  submitAfterWorkflow: vi.fn(),
  updateForemanMediaTags: vi.fn(),
  uploadForemanMediaContent: vi.fn(),
}))

vi.mock('./workflowOfflineStore', () => ({
  startWorkOfflineStore: {
    readSnapshot: (...args: unknown[]) => readSnapshotMock(...args),
    writeSnapshot: (...args: unknown[]) => writeSnapshotMock(...args),
    deleteSnapshot: (...args: unknown[]) => deleteSnapshotMock(...args),
    readBlob: (...args: unknown[]) => readBlobMock(...args),
    writeBlob: (...args: unknown[]) => writeBlobMock(...args),
    deleteBlob: (...args: unknown[]) => deleteBlobMock(...args),
    deleteScopeBlobs: (...args: unknown[]) => deleteScopeBlobsMock(...args),
  },
}))

function createWorkflow(orderId: string = 'order-1') {
  return {
    orderId,
    foremanWorkflowStatus: 'W_REALIZACJI',
    stepStatuses: {
      before: 'done',
      during: 'done',
      after: 'in_progress',
    },
    workflowProgress: {
      version: 1,
      currentStep: 'after' as const,
      steps: [
        { stepId: 'before' as const, status: 'done', canOpen: true, availableActions: [] },
        { stepId: 'during' as const, status: 'done', canOpen: true, availableActions: [] },
        { stepId: 'after' as const, status: 'in_progress', canOpen: true, availableActions: [] },
      ],
      availableActions: [],
    },
    beforeApproval: {
      state: 'approved' as const,
      submittedAt: '2026-04-10T10:00:00.000Z',
      approvedByRole: 'Koordynator',
      approvedAt: '2026-04-10T10:05:00.000Z',
    },
    latestBeforeAttempt: null,
    beforeDraft: null,
    afterPartnerConfirmation: {
      status: 'not_sent' as const,
      sentAt: null,
      confirmedAt: null,
      decisionNote: null,
      approvedByRole: null,
    },
    latestAfterAttempt: null,
    afterDraft: {
      status: 'initial_draft' as const,
      baseAttemptNumber: null,
      photos: [],
    },
    afterPhotos: [],
  }
}

function HookHarness({ orderId = 'order-1' }: { orderId?: string }) {
  const { afterWork } = useAfterWorkflow(orderId)

  return <div data-testid="after-work-state">{afterWork.state}</div>
}

async function emitWorkflowRealtimeEvent(orderId: string, eventId = 101) {
  await act(async () => {
    for (const subscriber of orderRealtimeSubscribers) {
      subscriber({
        eventId,
        orderId,
        changeKind: 'workflow',
        workflowVersion: eventId,
        workDocumentationFingerprint: null,
        occurredAtUtc: '2026-04-10T12:00:00.000Z',
      })
    }
    await Promise.resolve()
    await Promise.resolve()
  })
}

describe('useAfterWorkflow', () => {
  beforeEach(() => {
    orderRealtimeSubscribers.clear()
    realtimeStatus = 'connected'
    realtimeReconnectVersion = 0
    getForemanWorkflowMock.mockResolvedValue(createWorkflow())
    readSnapshotMock.mockResolvedValue(null)
    writeSnapshotMock.mockResolvedValue(undefined)
    deleteSnapshotMock.mockResolvedValue(undefined)
    readBlobMock.mockResolvedValue(null)
    writeBlobMock.mockResolvedValue(undefined)
    deleteBlobMock.mockResolvedValue(undefined)
    deleteScopeBlobsMock.mockResolvedValue(undefined)
  })

  afterEach(() => {
    prunePhotoEvidenceRuntimeRegistry(null)
    vi.clearAllMocks()
  })

  test('refreshes the active after workflow when an order realtime workflow event arrives', async () => {
    realtimeStatus = 'connecting'
    render(<HookHarness />)

    await waitFor(() => expect(getForemanWorkflowMock).toHaveBeenCalledTimes(1))

    await emitWorkflowRealtimeEvent('order-1')

    await waitFor(() => expect(getForemanWorkflowMock).toHaveBeenCalledTimes(2))
    expect(getForemanWorkflowMock.mock.calls[1][0]).toBe('order-1')
  })

  test('refreshes the active after workflow when realtime reconnects while the screen stays open', async () => {
    realtimeStatus = 'connecting'
    const view = render(<HookHarness />)

    await waitFor(() => expect(getForemanWorkflowMock).toHaveBeenCalledTimes(1))

    realtimeStatus = 'connected'
    realtimeReconnectVersion = 1
    view.rerender(<HookHarness />)

    await waitFor(() => expect(getForemanWorkflowMock).toHaveBeenCalledTimes(2))
    expect(getForemanWorkflowMock.mock.calls[1][0]).toBe('order-1')
  })

  test('refreshes the active after workflow when realtime enters error while the screen stays open', async () => {
    realtimeStatus = 'connecting'
    const view = render(<HookHarness />)

    await waitFor(() => expect(getForemanWorkflowMock).toHaveBeenCalledTimes(1))

    realtimeStatus = 'error'
    realtimeReconnectVersion = 1
    view.rerender(<HookHarness />)

    await waitFor(() => expect(getForemanWorkflowMock).toHaveBeenCalledTimes(2))
    expect(getForemanWorkflowMock.mock.calls[1][0]).toBe('order-1')
  })
})
