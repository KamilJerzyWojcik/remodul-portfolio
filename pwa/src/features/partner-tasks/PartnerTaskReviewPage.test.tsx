import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../i18n/I18nProvider'
import { ThemeProvider, useTheme } from '../../theme/ThemeProvider'
import { AuthContext, type AuthContextValue } from '../auth/AuthContext'
import { PartnerTaskReviewPage } from './PartnerTaskReviewPage'

const usePartnerTasksRuntimeMock = vi.fn()

vi.mock('./PartnerTasksRuntimeContext', () => ({
  usePartnerTasksRuntime: () => usePartnerTasksRuntimeMock(),
}))

function createAuthValue(): AuthContextValue {
  return {
    status: 'authenticated',
    sessionTrust: 'verified',
    session: {      accountId: 'partner-1',
      accountKind: 'OrdersActor',
      role: 'Client',
      ordersRole: 'Partner',
      tenantAccountId: 'tenant-1',
      companyName: 'Acme',
    },
    login: vi.fn(),
    logout: vi.fn(),
    retrySessionCheck: vi.fn(),
    handleConfirmedSessionLoss: vi.fn(),
  }
}

function renderReview(node: ReactNode, initialPath = '/tasks/order-1/review/before') {
  return render(
    <AuthContext.Provider value={createAuthValue()}>
      <I18nProvider>
        <ThemeProvider>
          <ThemeTestControls />
          <MemoryRouter initialEntries={[initialPath]}>
            <Routes>
              <Route path="/tasks/:orderId/review/:flow" element={node} />
              <Route path="/tasks/:orderId" element={<LocationProbe />} />
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </I18nProvider>
    </AuthContext.Provider>,
  )
}

function LocationProbe() {
  const location = useLocation()

  return <div data-testid="review-return-location">{`${location.pathname}${location.search}`}</div>
}

function ThemeTestControls() {
  const { setTheme } = useTheme()

  return (
    <button type="button" data-testid="pwa-review-test-theme-dark" onClick={() => setTheme('dark')}>
      dark
    </button>
  )
}

function createPendingPartnerTaskDetails() {
  return {
    orderId: 'order-1',
    orderNumber: 'ZL/2026/0001',
    executionDate: '2026-04-10',
    location: 'Warszawa, ul. Prosta 10',
    businessStatus: 'WRealizacji',
    foremanWorkflowStatus: 'W_REALIZACJI',
    foremanContact: null,
    beforePartnerConfirmation: {
      status: 'pending',
      sentAt: '2026-04-10T10:00:00.000Z',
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
    beforeAttempts: [
      {
        attemptNumber: 1,
        status: 'pending',
        submittedAt: '2026-04-10T10:00:00.000Z',
        decidedAt: null,
        decidedByRole: null,
        decisionNote: null,
        photos: [
          {
            mediaId: 'media-1',
            previewUrl: 'data:image/png;base64,iVBORw0KGgo=',
            completedAt: '2026-04-10T09:59:00.000Z',
            primaryTag: 'Stan ogólny',
            additionalTags: [
              { kind: 'custom', value: 'tabliczka' },
              { kind: 'custom', value: 'zaplecze' },
            ],
          },
        ],
      },
    ],
    afterAttempts: [],
    availableActions: ['approve_before', 'reject_before'],
  }
}

function mockPartnerReviewRuntime(decidePartnerReview = vi.fn()) {
  usePartnerTasksRuntimeMock.mockReturnValue({
    isHydrated: true,
    hasOfflineSnapshot: true,
    canPersistOffline: true,
    taskBuckets: {
      active: [],
      completed: [],
    },
    detailsByOrderId: {
      'order-1': createPendingPartnerTaskDetails(),
    },
    syncState: 'synced',
    lastSuccessfulSyncAt: '2026-04-10T10:01:00.000Z',
    refreshTasks: vi.fn(),
    refreshTaskDetails: vi.fn(),
    decidePartnerReview,
  })

  return decidePartnerReview
}

describe('PartnerTaskReviewPage', () => {
  afterEach(() => {
    usePartnerTasksRuntimeMock.mockReset()
  })

  test('shows pending photos and requires rejection note', async () => {
    const decidePartnerReview = mockPartnerReviewRuntime()

    renderReview(<PartnerTaskReviewPage />)

    expect(screen.getByTestId('pwa-partner-review-page')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-partner-review-photo')).toBeInTheDocument()
    expect(screen.getByText('Stan ogólny')).toBeInTheDocument()
    expect(screen.getByText('tabliczka, zaplecze')).toBeInTheDocument()
    expect(screen.queryByText('[object Object], [object Object]')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-partner-review-reject'))
    expect(screen.queryByTestId('pwa-partner-review-approve')).not.toBeInTheDocument()
    expect(screen.getByTestId('pwa-partner-review-cancel-reject')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-partner-review-submit-reject')).toBeDisabled()
    await waitFor(() => expect(screen.getByTestId('pwa-partner-review-reject-note')).toHaveFocus())

    fireEvent.change(screen.getByTestId('pwa-partner-review-reject-note'), {
      target: { value: 'Zdjęcie jest nieczytelne' },
    })
    fireEvent.click(screen.getByTestId('pwa-partner-review-submit-reject'))

    expect(decidePartnerReview).toHaveBeenCalledWith('order-1', 'before', {
      decision: 'rejected',
      note: 'Zdjęcie jest nieczytelne',
    })
  })

  test('cancels rejection without sending a decision', () => {
    const decidePartnerReview = mockPartnerReviewRuntime()

    renderReview(<PartnerTaskReviewPage />)

    fireEvent.click(screen.getByTestId('pwa-partner-review-reject'))
    fireEvent.change(screen.getByTestId('pwa-partner-review-reject-note'), {
      target: { value: 'Zdjęcie jest nieczytelne' },
    })
    fireEvent.click(screen.getByTestId('pwa-partner-review-cancel-reject'))

    expect(decidePartnerReview).not.toHaveBeenCalled()
    expect(screen.queryByTestId('pwa-partner-review-reject-note')).not.toBeInTheDocument()
    expect(screen.queryByTestId('pwa-partner-review-submit-reject')).not.toBeInTheDocument()
    expect(screen.getByTestId('pwa-partner-review-approve')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-partner-review-reject')).toBeInTheDocument()
  })

  test('uses the fallback photo label when the partner photo has no tags', () => {
    usePartnerTasksRuntimeMock.mockReturnValue({
      isHydrated: true,
      hasOfflineSnapshot: true,
      canPersistOffline: true,
      taskBuckets: {
        active: [],
        completed: [],
      },
      detailsByOrderId: {
        'order-1': {
          ...createPendingPartnerTaskDetails(),
          beforeAttempts: [
            {
              attemptNumber: 1,
              status: 'pending',
              submittedAt: '2026-04-10T10:00:00.000Z',
              decidedAt: null,
              decidedByRole: null,
              decisionNote: null,
              photos: [
                {
                  mediaId: 'media-1',
                  previewUrl: 'data:image/png;base64,iVBORw0KGgo=',
                  completedAt: '2026-04-10T09:59:00.000Z',
                  primaryTag: null,
                },
              ],
            },
          ],
        },
      },
      syncState: 'synced',
      lastSuccessfulSyncAt: '2026-04-10T10:01:00.000Z',
      refreshTasks: vi.fn(),
      refreshTaskDetails: vi.fn(),
      decidePartnerReview: vi.fn(),
    })

    renderReview(<PartnerTaskReviewPage />)

    expect(screen.getByText('Zdjęcie')).toBeInTheDocument()
    expect(screen.queryByText('[object Object]')).not.toBeInTheDocument()
  })

  test('approves review immediately from the initial decision state', async () => {
    const decidePartnerReview = mockPartnerReviewRuntime()

    renderReview(<PartnerTaskReviewPage />)

    fireEvent.click(screen.getByTestId('pwa-partner-review-approve'))

    await waitFor(() => expect(decidePartnerReview).toHaveBeenCalledWith('order-1', 'before', {
      decision: 'approved',
      note: undefined,
    }))
    await waitFor(() => expect(screen.getByTestId('review-return-location')).toHaveTextContent('/tasks/order-1?fromTab=active'))
  })

  test('returns to active detail after approving after-work when backend still lists task as active', async () => {
    const decidePartnerReview = vi.fn().mockResolvedValue(undefined)
    usePartnerTasksRuntimeMock.mockReturnValue({
      isHydrated: true,
      hasOfflineSnapshot: true,
      canPersistOffline: true,
      taskBuckets: {
        active: [{ orderId: 'order-1', orderNumber: 'ZL/2026/0001', address: 'Warszawa', listStatus: 'active', completedAt: null }],
        completed: [],
      },
      detailsByOrderId: {
        'order-1': {
          ...createPendingPartnerTaskDetails(),
          beforePartnerConfirmation: {
            status: 'confirmed',
            sentAt: '2026-04-10T10:00:00.000Z',
            confirmedAt: '2026-04-10T10:15:00.000Z',
            approvedByRole: 'Partner',
            note: null,
          },
          afterPartnerConfirmation: {
            status: 'pending',
            sentAt: '2026-04-10T12:00:00.000Z',
            confirmedAt: null,
            approvedByRole: null,
            note: null,
          },
          beforeAttempts: [],
          afterAttempts: [
            {
              attemptNumber: 1,
              status: 'pending',
              submittedAt: '2026-04-10T12:00:00.000Z',
              decidedAt: null,
              decidedByRole: null,
              decisionNote: null,
              photos: [
                {
                  mediaId: 'after-media-1',
                  previewUrl: 'data:image/png;base64,iVBORw0KGgo=',
                  completedAt: '2026-04-10T11:59:00.000Z',
                  primaryTag: 'Stan po demontażu',
                  additionalTags: [],
                },
              ],
            },
          ],
          availableActions: ['approve_after', 'reject_after'],
        },
      },
      syncState: 'synced',
      lastSuccessfulSyncAt: '2026-04-10T12:16:00.000Z',
      refreshTasks: vi.fn(),
      refreshTaskDetails: vi.fn(),
      decidePartnerReview,
    })

    renderReview(<PartnerTaskReviewPage />, '/tasks/order-1/review/after?fromTab=active')

    fireEvent.click(screen.getByTestId('pwa-partner-review-approve'))

    await waitFor(() => expect(decidePartnerReview).toHaveBeenCalledWith('order-1', 'after', {
      decision: 'approved',
      note: undefined,
    }))
    await waitFor(() => expect(screen.getByTestId('review-return-location')).toHaveTextContent('/tasks/order-1?fromTab=active'))
  })

  test('keeps rejection reason flow stable after switching to dark theme', () => {
    mockPartnerReviewRuntime()

    renderReview(<PartnerTaskReviewPage />)

    fireEvent.click(screen.getByTestId('pwa-partner-review-reject'))
    fireEvent.click(screen.getByTestId('pwa-review-test-theme-dark'))

    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(screen.queryByTestId('pwa-partner-review-approve')).not.toBeInTheDocument()
    expect(screen.getByTestId('pwa-partner-review-cancel-reject')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-partner-review-submit-reject')).toBeDisabled()
  })

  test('shows approved Stan po demontażu photos as readonly evidence', () => {
    usePartnerTasksRuntimeMock.mockReturnValue({
      isHydrated: true,
      hasOfflineSnapshot: true,
      canPersistOffline: true,
      taskBuckets: {
        active: [],
        completed: [],
      },
      detailsByOrderId: {
        'order-1': {
          orderId: 'order-1',
          orderNumber: 'ZL/2026/0001',
          executionDate: '2026-04-10',
          location: 'Warszawa, ul. Prosta 10',
          businessStatus: 'WRealizacji',
          foremanWorkflowStatus: 'W_REALIZACJI',
          foremanContact: null,
          beforePartnerConfirmation: {
            status: 'confirmed',
            sentAt: '2026-04-10T10:00:00.000Z',
            confirmedAt: '2026-04-10T10:15:00.000Z',
            approvedByRole: 'Partner',
            note: null,
          },
          afterPartnerConfirmation: {
            status: 'confirmed',
            sentAt: '2026-04-10T12:00:00.000Z',
            confirmedAt: '2026-04-10T12:15:00.000Z',
            approvedByRole: 'Partner',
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
          afterAttempts: [
            {
              attemptNumber: 1,
              status: 'approved',
              submittedAt: '2026-04-10T12:00:00.000Z',
              decidedAt: '2026-04-10T12:15:00.000Z',
              decidedByRole: 'Partner',
              decisionNote: null,
              photos: [
                {
                  mediaId: 'after-media-1',
                  previewUrl: 'data:image/png;base64,iVBORw0KGgo=',
                  completedAt: '2026-04-10T11:59:00.000Z',
                  primaryTag: 'Stan po demontażu',
                  additionalTags: [],
                },
              ],
            },
          ],
          availableActions: [],
        },
      },
      syncState: 'synced',
      lastSuccessfulSyncAt: '2026-04-10T12:16:00.000Z',
      refreshTasks: vi.fn(),
      refreshTaskDetails: vi.fn(),
      decidePartnerReview: vi.fn(),
    })

    renderReview(<PartnerTaskReviewPage />, '/tasks/order-1/review/after')

    expect(screen.getByTestId('pwa-partner-review-page')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Stan po demontażu' })).toBeInTheDocument()
    expect(screen.getByTestId('pwa-partner-review-photo')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-partner-review-approve')).not.toBeInTheDocument()
    expect(screen.queryByTestId('pwa-partner-review-reject')).not.toBeInTheDocument()
  })
})
