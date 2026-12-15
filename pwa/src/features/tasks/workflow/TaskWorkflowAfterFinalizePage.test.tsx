import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../../i18n/I18nProvider'
import { ThemeProvider } from '../../../theme/ThemeProvider'
import { AuthContext, type AuthContextValue } from '../../auth/AuthContext'
import { TaskWorkflowAfterFinalizePage } from './TaskWorkflowAfterFinalizePage'

const useAfterWorkflowMock = vi.fn()
const retainCompletedTaskDetailMock = vi.fn()

vi.mock('./useAfterWorkflow', () => ({
  useAfterWorkflow: () => useAfterWorkflowMock(),
}))

vi.mock('../PwaTasksRuntimeContext', () => ({
  usePwaTasksRuntime: () => ({
    retainCompletedTaskDetail: retainCompletedTaskDetailMock,
  }),
}))

function createAuthValue(): AuthContextValue {
  return {
    status: 'authenticated',
    sessionTrust: 'verified',
    session: {      accountId: 'worker-1',
      accountKind: 'OrdersActor',
      role: 'Contractor',
      ordersRole: 'Pracownik',
      tenantAccountId: 'tenant-1',
      companyName: 'Acme',
    },
    login: vi.fn(),
    logout: vi.fn(),
    retrySessionCheck: vi.fn(),
    handleConfirmedSessionLoss: vi.fn(),
  }
}

function createWorkflowValue(overrides: Record<string, unknown> = {}) {
  return {
    afterWork: {
      state: 'approved',
      guardState: 'ready',
      requiredCompleted: 2,
      requiredTotal: 2,
      canSubmit: false,
      canEdit: false,
      submitLabel: 'Wyślij do akceptacji',
      submitRetryLabel: null,
      photoSyncRetryLabel: null,
      submitErrorMessage: null,
      syncSummaryLabel: null,
      syncSummaryTone: null,
      submitPending: false,
      requiredSlots: [],
      extras: [],
      lastDecisionNote: null,
      nextRequiredSlotId: null,
      nextRequiredSlotLabel: null,
      nextRequiredSlotHelper: null,
      primaryAction: {
        kind: 'none',
        label: '',
        slotId: null,
        enabled: false,
      },
      extraCount: 0,
    },
    finalizeAfter: vi.fn().mockResolvedValue(undefined),
    refreshWorkflow: vi.fn(),
    queueSubmit: vi.fn(),
    retryFailedSubmit: vi.fn(),
    retryFailedPhotoSync: vi.fn(),
    saveAfterWorkEditorDraft: vi.fn(),
    retryEntry: vi.fn(),
    session: {
      version: 2,
      startIntent: null,
      submitIntent: null,
      entries: [],
      editor: null,
      sessionVersion: 0,
    },
    isSnapshotRestorePending: false,
    error: null,
    ...overrides,
  }
}

function renderWithProviders(node: ReactNode, initialEntry = '/tasks/order-1/workflow/after/finalize') {
  return render(
    <AuthContext.Provider value={createAuthValue()}>
      <I18nProvider initialLanguage="pl">
        <ThemeProvider initialTheme="light">
          <MemoryRouter initialEntries={[initialEntry]}>
            <Routes>
              <Route path="/tasks/:orderId/workflow/after/finalize" element={node} />
              <Route path="/tasks/:orderId/workflow/after/completed" element={<div data-testid="after-completed-route" />} />
              <Route path="/tasks/:orderId" element={<div data-testid="details-route" />} />
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </I18nProvider>
    </AuthContext.Provider>,
  )
}

describe('TaskWorkflowAfterFinalizePage', () => {
  afterEach(() => {
    useAfterWorkflowMock.mockReset()
    retainCompletedTaskDetailMock.mockReset()
  })

  test('finalizes the approved task once and redirects to the success screen', async () => {
    const finalizeAfterMock = vi.fn().mockResolvedValue(undefined)
    useAfterWorkflowMock.mockReturnValue(createWorkflowValue({
      finalizeAfter: finalizeAfterMock,
    }))

    renderWithProviders(<TaskWorkflowAfterFinalizePage />)

    expect(screen.getByTestId('pwa-after-work-finalize-page')).toBeInTheDocument()
    await waitFor(() => expect(retainCompletedTaskDetailMock).toHaveBeenCalledWith('order-1'))
    await waitFor(() => expect(finalizeAfterMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('after-completed-route')).toBeInTheDocument())
  })

  test('skips finalize when the workflow is already completed and goes straight to the success screen', async () => {
    const finalizeAfterMock = vi.fn().mockResolvedValue(undefined)
    useAfterWorkflowMock.mockReturnValue(createWorkflowValue({
      finalizeAfter: finalizeAfterMock,
      afterWork: {
        ...createWorkflowValue().afterWork,
        state: 'completed',
      },
    }))

    renderWithProviders(<TaskWorkflowAfterFinalizePage />)

    await waitFor(() => expect(screen.getByTestId('after-completed-route')).toBeInTheDocument())
    expect(retainCompletedTaskDetailMock).toHaveBeenCalledWith('order-1')
    expect(finalizeAfterMock).not.toHaveBeenCalled()
  })

  test('shows retry and back actions when finalize fails', async () => {
    const finalizeAfterMock = vi.fn().mockRejectedValue(new Error('boom'))
    useAfterWorkflowMock.mockReturnValue(createWorkflowValue({
      finalizeAfter: finalizeAfterMock,
    }))

    renderWithProviders(<TaskWorkflowAfterFinalizePage />)

    await waitFor(() => expect(screen.getByText('Nie udało się zakończyć zlecenia.')).toBeInTheDocument())

    fireEvent.click(screen.getByTestId('pwa-after-work-finalize-back'))
    expect(screen.getByTestId('details-route')).toBeInTheDocument()
  })
})
