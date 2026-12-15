import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../../i18n/I18nProvider'
import { ThemeProvider } from '../../../theme/ThemeProvider'
import { usePwaTasksRuntime, type PwaTasksRuntimeValue } from '../PwaTasksRuntimeContext'
import { TaskWorkflowAfterCompletedPage } from './TaskWorkflowAfterCompletedPage'

vi.mock('../PwaTasksRuntimeContext', () => ({
  usePwaTasksRuntime: vi.fn(),
}))

const usePwaTasksRuntimeMock = vi.mocked(usePwaTasksRuntime)

function createRuntimeValue(overrides: Partial<PwaTasksRuntimeValue> = {}): PwaTasksRuntimeValue {
  return {
    isHydrated: true,
    hasOfflineSnapshot: true,
    canPersistOffline: true,
    tasks: [],
    details: {
      'order-1': {
        orderId: 'order-1',
        orderNumber: 'ZL/2026/0001',
        orderType: 'Demontaz',
        executionDate: '2026-04-09',
        location: 'Warszawa, ul. Prosta 1',
        partnerName: 'Anna Partner',
        partnerPhone: '+48 700 123 456',
      },
    },
    syncState: 'synced',
    lastSuccessfulSyncAt: '2026-04-10T12:32:00.000Z',
    refreshTasks: vi.fn().mockResolvedValue(undefined),
    refreshTaskDetails: vi.fn().mockResolvedValue(undefined),
    retainCompletedTaskDetail: vi.fn(),
    ...overrides,
  }
}

function renderWithProviders(node: ReactNode, initialEntry = '/tasks/order-1/workflow/after/completed') {
  return render(
    <I18nProvider initialLanguage="pl">
      <ThemeProvider initialTheme="light">
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/tasks/:orderId/workflow/after/completed" element={node} />
            <Route path="/tasks" element={<div data-testid="tasks-list-route" />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </I18nProvider>,
  )
}

describe('TaskWorkflowAfterCompletedPage', () => {
  afterEach(() => {
    usePwaTasksRuntimeMock.mockReset()
  })

  test('renders a calm success screen and returns to the tasks list from the primary button', async () => {
    const refreshTasksMock = vi.fn().mockResolvedValue(undefined)
    usePwaTasksRuntimeMock.mockReturnValue(createRuntimeValue({
      refreshTasks: refreshTasksMock,
    }))

    renderWithProviders(<TaskWorkflowAfterCompletedPage />)

    expect(screen.getByTestId('pwa-after-work-completed-page')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-after-work-completed-title')).toHaveTextContent('Gratulacje, zlecenie zakończone')
    expect(screen.getByText('Wszystko zapisane. Możesz spokojnie przejść do kolejnego zadania.')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-after-work-completed-action')).toHaveTextContent('Wróć do listy zadań')
    expect(refreshTasksMock).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('pwa-after-work-completed-action'))

    await waitFor(() => expect(refreshTasksMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('tasks-list-route')).toBeInTheDocument())
  })
})
