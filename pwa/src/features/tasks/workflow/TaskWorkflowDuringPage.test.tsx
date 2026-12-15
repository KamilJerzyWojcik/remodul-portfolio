import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../../i18n/I18nProvider'
import { TaskWorkflowDuringPage } from './TaskWorkflowDuringPage'

const useDuringWorkflowMock = vi.fn()

vi.mock('./useDuringWorkflow', () => ({
  useDuringWorkflow: (...args: unknown[]) => useDuringWorkflowMock(...args),
  isDuringWorkflowOpen: () => true,
}))

function renderWithProviders(node: ReactNode) {
  return render(
    <I18nProvider initialLanguage="pl">
      <MemoryRouter initialEntries={['/tasks/order-1/workflow/during']}>
        <Routes>
          <Route path="/tasks/:orderId/workflow/during" element={node} />
          <Route path="/tasks/:orderId/workflow/during/notes/new" element={<div data-testid="during-note-route" />} />
          <Route path="/tasks/:orderId/workflow/during/object/:objectId" element={<div data-testid="during-object-route" />} />
          <Route path="/tasks/:orderId/workflow/during/cro" element={<div data-testid="during-cro-route" />} />
          <Route path="/tasks/:orderId" element={<div data-testid="task-details-route" />} />
        </Routes>
      </MemoryRouter>
    </I18nProvider>,
  )
}

describe('TaskWorkflowDuringPage', () => {
  afterEach(() => {
    useDuringWorkflowMock.mockReset()
  })

  test('shows simple K2 rows without per-card status badges', () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      overview: {
        todoItems: [
          { objectId: 'object-1', name: 'Agregat 1', badge: null, done: false, isLocalOnly: false },
        ],
        doneItems: [
          { objectId: 'object-2', name: 'Skraplacz 2', badge: 'Magazyn klienta', done: true, isLocalOnly: false },
        ],
        croRow: {
          label: 'CRO',
          badge: 'CRO',
          done: false,
        },
        canComplete: false,
      },
      notes: [],
      addObject: vi.fn(),
      retryNote: vi.fn(),
      refreshWorkflow: vi.fn(),
      completeStep: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringPage />)

    expect(screen.getByText('Agregat 1')).toBeInTheDocument()
    expect(screen.getByText('Skraplacz 2')).toBeInTheDocument()
    expect(screen.getByText('Magazyn klienta')).toBeInTheDocument()
    expect(screen.getAllByText('CRO')).toHaveLength(2)
    expect(screen.getAllByText('Do uzupełnienia')).toHaveLength(1)
    expect(screen.getAllByText('Gotowe')).toHaveLength(1)
  })

  test('opens a mini form when adding an object instead of jumping straight into the full editor', async () => {
    const addObject = vi.fn(() => 'local-new-1')
    const updateObjectIdentity = vi.fn().mockResolvedValue(undefined)
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      overview: { todoItems: [], doneItems: [], croRow: null, canComplete: true },
      notes: [],
      addObject,
      updateObjectIdentity,
      discardObjectDraft: vi.fn(),
      retryNote: vi.fn(),
      refreshWorkflow: vi.fn(),
      completeStep: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringPage />)

    fireEvent.click(screen.getByTestId('pwa-during-add-object'))

    expect(screen.getByTestId('pwa-during-add-object-sheet')).toBeInTheDocument()
    expect(screen.queryByTestId('during-object-route')).not.toBeInTheDocument()
    expect(addObject).not.toHaveBeenCalled()
    expect(updateObjectIdentity).not.toHaveBeenCalled()
  })

  test('cancelling the add-object sheet does not create a backend object', () => {
    const addObject = vi.fn(() => 'local-new-1')
    const updateObjectIdentity = vi.fn().mockResolvedValue(undefined)
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      overview: { todoItems: [], doneItems: [], croRow: null, canComplete: true },
      notes: [],
      addObject,
      updateObjectIdentity,
      discardObjectDraft: vi.fn(),
      retryNote: vi.fn(),
      refreshWorkflow: vi.fn(),
      completeStep: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringPage />)

    fireEvent.click(screen.getByTestId('pwa-during-add-object'))
    fireEvent.click(screen.getByTestId('pwa-during-add-object-cancel'))

    expect(screen.queryByTestId('pwa-during-add-object-sheet')).not.toBeInTheDocument()
    expect(addObject).not.toHaveBeenCalled()
    expect(updateObjectIdentity).not.toHaveBeenCalled()
  })

  test('blocks submit until the foreman provides a non-empty object name', () => {
    const addObject = vi.fn(() => 'local-new-1')
    const updateObjectIdentity = vi.fn().mockResolvedValue(undefined)
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      overview: { todoItems: [], doneItems: [], croRow: null, canComplete: true },
      notes: [],
      addObject,
      updateObjectIdentity,
      discardObjectDraft: vi.fn(),
      retryNote: vi.fn(),
      refreshWorkflow: vi.fn(),
      completeStep: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringPage />)
    fireEvent.click(screen.getByTestId('pwa-during-add-object'))

    expect(screen.getByTestId('pwa-during-add-object-confirm')).toBeDisabled()
  })

  test('on submit creates the object with the entered name then opens the object editor', async () => {
    const addObject = vi.fn(() => 'local-new-1')
    const updateObjectIdentity = vi.fn().mockResolvedValue(undefined)
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      overview: { todoItems: [], doneItems: [], croRow: null, canComplete: true },
      notes: [],
      addObject,
      updateObjectIdentity,
      discardObjectDraft: vi.fn(),
      retryNote: vi.fn(),
      refreshWorkflow: vi.fn(),
      completeStep: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringPage />)
    fireEvent.click(screen.getByTestId('pwa-during-add-object'))

    fireEvent.change(screen.getByLabelText('Nazwa obiektu'), { target: { value: 'Klimatyzacja' } })

    const confirm = screen.getByTestId('pwa-during-add-object-confirm')
    expect(confirm).not.toBeDisabled()
    fireEvent.click(confirm)

    await waitFor(() => expect(addObject).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(updateObjectIdentity).toHaveBeenCalledWith('local-new-1', {
      name: 'Klimatyzacja',
      isClientWarehouse: false,
      isMissingOnStore: false,
    }))
    await waitFor(() => expect(screen.getByTestId('during-object-route')).toBeInTheDocument())
  })

  test('explains why K2 cannot be finished and names missing coordinator objects and CRO', () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      overview: {
        todoItems: [
          { objectId: 'object-1', name: 'Agregat 1 / Magazyn klienta', badge: null, done: false, isLocalOnly: false },
        ],
        doneItems: [],
        croRow: {
          label: 'CRO',
          badge: 'CRO',
          done: false,
        },
        canComplete: false,
      },
      notes: [],
      addObject: vi.fn(),
      retryNote: vi.fn(),
      refreshWorkflow: vi.fn(),
      completeStep: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringPage />)

    const blocker = screen.getByTestId('pwa-during-completion-blocker')
    expect(blocker).toHaveTextContent('Uzupełnij zdjęcia i dane dla obiektu: Agregat 1 / Magazyn klienta.')
    expect(blocker).toHaveTextContent('Uzupełnij CRO, żeby zakończyć demontaż.')
    expect(screen.getByTestId('pwa-during-complete')).toBeDisabled()

    fireEvent.click(screen.getByTestId('pwa-during-cro-blocker-action'))
    expect(screen.getByTestId('during-cro-route')).toBeInTheDocument()
  })

  test('shows a readable blocker when backend rejects finishing K2', async () => {
    const completeStep = vi.fn().mockRejectedValue(new Error('Uzupełnij brakujące zdjęcia obiektu.'))
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      overview: {
        todoItems: [],
        doneItems: [],
        croRow: {
          label: 'CRO',
          badge: 'CRO',
          done: true,
        },
        canComplete: true,
      },
      notes: [],
      addObject: vi.fn(),
      retryNote: vi.fn(),
      refreshWorkflow: vi.fn(),
      completeStep,
    })

    renderWithProviders(<TaskWorkflowDuringPage />)

    fireEvent.click(screen.getByTestId('pwa-during-complete'))

    await waitFor(() => expect(completeStep).toHaveBeenCalledTimes(1))
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Uzupełnij brakujące zdjęcia obiektu.'),
    )
  })

  test('opens the note screen and lists additional notes as plain text with sync state', async () => {
    const retryNote = vi.fn()
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      overview: {
        todoItems: [],
        doneItems: [],
        croRow: null,
        canComplete: true,
      },
      notes: [
        {
          noteId: 'note-1',
          body: '<img onerror=alert(1)>\nDrugi wiersz',
          createdAt: '2026-04-14T09:00:00.000Z',
          addedByRole: 'Pracownik',
          syncState: 'synced',
          syncError: null,
          mutationId: 'note-1',
        },
        {
          noteId: 'note-2',
          body: 'Do ponowienia',
          createdAt: '2026-04-14T09:01:00.000Z',
          addedByRole: null,
          syncState: 'error',
          syncError: 'Brak sieci',
          mutationId: 'note-2',
        },
      ],
      addObject: vi.fn(),
      retryNote,
      refreshWorkflow: vi.fn(),
      completeStep: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringPage />)

    const notesSection = screen.getByTestId('pwa-during-notes-section')
    expect(notesSection).toHaveTextContent('<img onerror=alert(1)>')
    expect(notesSection.querySelector('img')).toBeNull()
    expect(notesSection).toHaveTextContent('Zapisana')
    expect(notesSection).toHaveTextContent('Błąd synchronizacji')
    expect(notesSection).toHaveTextContent('Brak sieci')

    fireEvent.click(screen.getByTestId('pwa-during-note-retry-note-2'))
    await waitFor(() => expect(retryNote).toHaveBeenCalledWith('note-2'))

    fireEvent.click(screen.getByTestId('pwa-during-add-note'))
    await waitFor(() => expect(screen.getByTestId('during-note-route')).toBeInTheDocument())
  })
})
