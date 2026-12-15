import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../../i18n/I18nProvider'
import { TaskWorkflowDuringNotePage } from './TaskWorkflowDuringNotePage'

const addNoteMock = vi.fn()

vi.mock('./useDuringWorkflow', () => ({
  useDuringWorkflow: () => ({
    workflow: { workflowProgress: { currentStep: 'during' } },
    guardState: 'ready',
    addNote: (...args: unknown[]) => addNoteMock(...args),
  }),
  isDuringWorkflowOpen: () => true,
}))

function renderPage() {
  return render(
    <I18nProvider initialLanguage="pl">
      <MemoryRouter initialEntries={['/tasks/order-1/workflow/during/notes/new']}>
        <Routes>
          <Route path="/tasks/:orderId/workflow/during/notes/new" element={<TaskWorkflowDuringNotePage />} />
          <Route path="/tasks/:orderId/workflow/during" element={<div data-testid="during-route" />} />
        </Routes>
      </MemoryRouter>
    </I18nProvider>,
  )
}

describe('TaskWorkflowDuringNotePage', () => {
  afterEach(() => {
    addNoteMock.mockReset()
  })

  test('validates trimmed required body and 300 character limit before saving', async () => {
    renderPage()

    fireEvent.click(screen.getByTestId('pwa-during-note-save'))
    expect(screen.getByTestId('pwa-during-note-error-summary')).toHaveTextContent('Wpisz treść notatki.')
    expect(addNoteMock).not.toHaveBeenCalled()

    fireEvent.change(screen.getByTestId('pwa-during-note-body'), {
      target: { value: 'x'.repeat(301) },
    })
    expect(screen.getByTestId('pwa-during-note-count')).toHaveTextContent('301/300')

    fireEvent.click(screen.getByTestId('pwa-during-note-save'))
    expect(screen.getByTestId('pwa-during-note-error-summary')).toHaveTextContent('Notatka może mieć maksymalnie 300 znaków.')
    expect(addNoteMock).not.toHaveBeenCalled()
  })

  test('saves a trimmed note and returns to K2 workflow', async () => {
    addNoteMock.mockResolvedValue(undefined)
    renderPage()

    fireEvent.change(screen.getByTestId('pwa-during-note-body'), {
      target: { value: '  Uwaga na sufit  ' },
    })
    expect(screen.getByTestId('pwa-during-note-count')).toHaveTextContent('14/300')

    fireEvent.click(screen.getByTestId('pwa-during-note-save'))

    await waitFor(() => expect(addNoteMock).toHaveBeenCalledWith('Uwaga na sufit'))
    await waitFor(() => expect(screen.getByTestId('during-route')).toBeInTheDocument())
  })
})
