import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../../i18n/I18nProvider'
import { ThemeProvider } from '../../../theme/ThemeProvider'
import { TaskWorkflowDuringObjectPage } from './TaskWorkflowDuringObjectPage'

const useDuringWorkflowMock = vi.fn()

vi.mock('./useDuringWorkflow', () => ({
  useDuringWorkflow: (...args: unknown[]) => useDuringWorkflowMock(...args),
  isDuringWorkflowOpen: () => true,
}))

function DuringShotRouteProbe() {
  const location = useLocation()

  return (
    <div
      data-testid="during-shot-route"
      data-route-state={JSON.stringify(location.state ?? null)}
    />
  )
}

function renderWithProviders(node: ReactNode, theme: 'light' | 'dark' = 'light') {
  return render(
    <I18nProvider initialLanguage="pl">
      <ThemeProvider initialTheme={theme}>
        <MemoryRouter initialEntries={['/tasks/order-1/workflow/during/object/local-object-1']}>
          <Routes>
            <Route path="/tasks/:orderId/workflow/during/object/:objectId" element={node} />
            <Route path="/tasks/:orderId/workflow/during/object/:objectId/shot/:shotKey" element={<DuringShotRouteProbe />} />
            <Route path="/tasks/:orderId/workflow/during" element={<div data-testid="during-route" />} />
            <Route path="/tasks/:orderId" element={<div data-testid="task-details-route" />} />
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    </I18nProvider>,
  )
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

describe('TaskWorkflowDuringObjectPage', () => {
  afterEach(() => {
    useDuringWorkflowMock.mockReset()
    vi.restoreAllMocks()
    setMediaDevices(undefined)
  })

  test('shows a single warehouse checkbox and keeps the guided CTA disabled until the object gets a real name', () => {
    const setObjectIdentityDraft = vi.fn()
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: '',
        isClientWarehouse: false,
        isMissingOnStore: false,
        badge: null,
        isLocalOnly: true,
        nextRequiredShotKey: null,
        requiredProgressLabel: '0/4',
        primaryAction: {
          kind: 'start-required',
          enabled: false,
          shotKey: 'front',
        },
        requiredShots: [
          { key: 'front', label: 'Przód', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'right', label: 'Prawy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'left', label: 'Lewy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'back', label: 'Tył', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
        ],
        extraPhotos: [],
        canAddExtraPhotos: false,
        canCaptureRequiredShots: false,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft,
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    expect(screen.getByLabelText('Nazwa obiektu')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Zwykły obiekt' })).not.toBeInTheDocument()
    expect(screen.getByTestId('pwa-during-object-client-warehouse')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Zacznij zdjęcia' })).toBeDisabled()
    expect(screen.getByText('Krok 1')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-during-object-shot-front').tagName).toBe('DIV')

    fireEvent.change(screen.getByLabelText('Nazwa obiektu'), {
      target: { value: 'Skraplacz 4' },
    })

    expect(setObjectIdentityDraft).toHaveBeenCalledWith('local-object-1', {
      name: 'Skraplacz 4',
      isClientWarehouse: false,
      isMissingOnStore: false,
    })
  })

  test('shows missing-on-store exception status and hides photo actions', () => {
    const updateObjectIdentity = vi.fn()
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Agregat z planu',
        isClientWarehouse: true,
        isMissingOnStore: true,
        badge: 'Zaliczone wyjątkiem',
        isLocalOnly: false,
        nextRequiredShotKey: null,
        requiredCompleted: 4,
        requiredProgressLabel: '4/4',
        primaryAction: {
          kind: 'add-extra-photo',
          enabled: false,
          shotKey: null,
        },
        requiredShots: [],
        extraPhotos: [],
        canAddExtraPhotos: false,
        canCaptureRequiredShots: false,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity,
      discardObjectDraft: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    const missingCheckbox = within(screen.getByTestId('pwa-during-object-missing-on-store')).getByRole('checkbox')
    expect(missingCheckbox).toBeChecked()
    expect(screen.getByText('Zaznacz, gdy obiektu fizycznie nie ma w lokalu. Obiekt zostanie zaliczony bez zdjęć; odznaczenie przywróci wymagane ujęcia.')).toBeInTheDocument()
    expect(screen.getByTestId('pwa-during-object-missing-on-store-status')).toHaveTextContent('Zaliczone wyjątkiem')
    expect(screen.getByTestId('pwa-during-object-missing-on-store-status')).toHaveTextContent('Obiektu nie ma na sklepie')
    expect(screen.queryByText('Zdjęcia obowiązkowe')).not.toBeInTheDocument()
    expect(screen.queryByTestId('pwa-during-object-primary-action')).not.toBeInTheDocument()

    fireEvent.click(missingCheckbox)

    expect(updateObjectIdentity).toHaveBeenCalledWith('local-object-1', {
      name: 'Agregat z planu',
      isClientWarehouse: true,
      isMissingOnStore: false,
    })
  })

  test('hides the editable form fields on the missing-on-store screen so the foreman cannot stray into edits', () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Agregat z planu',
        isClientWarehouse: false,
        isMissingOnStore: true,
        isCancelledWithReason: false,
        badge: 'Zaliczone wyjątkiem',
        isLocalOnly: false,
        nextRequiredShotKey: null,
        requiredCompleted: 4,
        requiredProgressLabel: '4/4',
        primaryAction: { kind: 'add-extra-photo', enabled: false, shotKey: null },
        requiredShots: [],
        extraPhotos: [],
        canAddExtraPhotos: false,
        canCaptureRequiredShots: false,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    expect(screen.queryByLabelText('Nazwa obiektu')).not.toBeInTheDocument()
    expect(screen.queryByTestId('pwa-during-object-client-warehouse')).not.toBeInTheDocument()
    expect(screen.queryByTestId('pwa-during-object-cancel')).not.toBeInTheDocument()
    expect(screen.queryByTestId('pwa-during-object-primary-action')).not.toBeInTheDocument()
    expect(screen.getByTestId('pwa-during-object-missing-on-store')).toBeInTheDocument()
  })

  test('hides the editable form fields on the cancelled-with-reason screen', () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Agregat z planu',
        isClientWarehouse: false,
        isMissingOnStore: false,
        isCancelledWithReason: true,
        cancellationReason: 'Klient nie udostepnil obiektu.',
        cancelledAt: '2026-04-14T09:10:00.000Z',
        cancelledByRole: 'podwykonawca',
        badge: 'Zaliczone bez zdjęć',
        isLocalOnly: false,
        nextRequiredShotKey: null,
        requiredCompleted: 4,
        requiredProgressLabel: '4/4',
        primaryAction: { kind: 'add-extra-photo', enabled: false, shotKey: null },
        requiredShots: [],
        extraPhotos: [],
        canAddExtraPhotos: false,
        canCaptureRequiredShots: false,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
      cancelObjectWithReason: vi.fn(),
      restoreCancelledObject: vi.fn().mockResolvedValue(undefined),
    })

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    expect(screen.queryByLabelText('Nazwa obiektu')).not.toBeInTheDocument()
    expect(screen.queryByTestId('pwa-during-object-client-warehouse')).not.toBeInTheDocument()
    expect(screen.queryByTestId('pwa-during-object-missing-on-store')).not.toBeInTheDocument()
    expect(screen.queryByTestId('pwa-during-object-cancel')).not.toBeInTheDocument()
    expect(screen.queryByTestId('pwa-during-object-primary-action')).not.toBeInTheDocument()
    expect(screen.getByTestId('pwa-during-object-cancellation-status')).toBeInTheDocument()
  })

  test('shows a delete button only when the object was added by the foreman', () => {
    function mockWith(canDelete: boolean) {
      useDuringWorkflowMock.mockReturnValue({
        workflow: { workflowProgress: { currentStep: 'during' } },
        guardState: 'ready',
        objectDetail: () => ({
          objectId: 'local-object-1',
          name: 'Skraplacz 4',
          isClientWarehouse: false,
          isMissingOnStore: false,
          badge: null,
          isLocalOnly: canDelete,
          nextRequiredShotKey: 'front',
          requiredCompleted: 0,
          requiredProgressLabel: '0/4',
          primaryAction: { kind: 'start-required', enabled: true, shotKey: 'front' },
          requiredShots: [
            { key: 'front', label: 'Przód', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'next' },
            { key: 'right', label: 'Prawy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
            { key: 'left', label: 'Lewy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
            { key: 'back', label: 'Tył', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          ],
          extraPhotos: [],
          canAddExtraPhotos: false,
          canCaptureRequiredShots: true,
          canDelete,
        }),
        refreshWorkflow: vi.fn(),
        saveObjectShot: vi.fn(),
        saveObjectExtraPhoto: vi.fn(),
        setObjectIdentityDraft: vi.fn(),
        updateObjectIdentity: vi.fn(),
        discardObjectDraft: vi.fn(),
        deleteObject: vi.fn(),
      })
    }

    mockWith(false)
    const { unmount } = renderWithProviders(<TaskWorkflowDuringObjectPage />)
    expect(screen.queryByTestId('pwa-during-object-delete')).not.toBeInTheDocument()
    unmount()

    mockWith(true)
    renderWithProviders(<TaskWorkflowDuringObjectPage />)
    expect(screen.getByTestId('pwa-during-object-delete')).toBeInTheDocument()
  })

  test('keeps delete hidden after toggling object flags when the object was not added by the foreman', () => {
    const updateObjectIdentity = vi.fn()
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Lodówka podblatowa',
        isClientWarehouse: false,
        isMissingOnStore: false,
        isCancelledWithReason: false,
        cancellationReason: null,
        cancelledAt: null,
        cancelledByRole: null,
        badge: null,
        syncError: null,
        isLocalOnly: false,
        nextRequiredShotKey: 'front',
        requiredCompleted: 0,
        requiredProgressLabel: '0/4',
        primaryAction: { kind: 'start-required', enabled: true, shotKey: 'front' },
        requiredShots: [
          { key: 'front', label: 'Przód', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'next' },
          { key: 'right', label: 'Prawy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'left', label: 'Lewy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'back', label: 'Tył', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
        ],
        extraPhotos: [],
        canAddExtraPhotos: false,
        canCaptureRequiredShots: true,
        canDelete: false,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity,
      discardObjectDraft: vi.fn(),
      deleteObject: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    expect(screen.queryByTestId('pwa-during-object-delete')).not.toBeInTheDocument()

    fireEvent.click(within(screen.getByTestId('pwa-during-object-client-warehouse')).getByRole('checkbox'))
    expect(screen.queryByTestId('pwa-during-object-delete')).not.toBeInTheDocument()

    fireEvent.click(within(screen.getByTestId('pwa-during-object-missing-on-store')).getByRole('checkbox'))
    expect(screen.queryByTestId('pwa-during-object-delete')).not.toBeInTheDocument()
    expect(updateObjectIdentity).toHaveBeenCalledTimes(2)
  })

  test('opens a confirm dialog, calls delete and navigates back to the object list', async () => {
    const deleteObject = vi.fn().mockResolvedValue(undefined)
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Foreman added',
        isClientWarehouse: false,
        isMissingOnStore: false,
        badge: null,
        isLocalOnly: false,
        nextRequiredShotKey: 'front',
        requiredCompleted: 0,
        requiredProgressLabel: '0/4',
        primaryAction: { kind: 'start-required', enabled: true, shotKey: 'front' },
        requiredShots: [
          { key: 'front', label: 'Przód', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'next' },
          { key: 'right', label: 'Prawy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'left', label: 'Lewy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'back', label: 'Tył', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
        ],
        extraPhotos: [],
        canAddExtraPhotos: false,
        canCaptureRequiredShots: true,
        canDelete: true,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
      deleteObject,
    })

    renderWithProviders(<TaskWorkflowDuringObjectPage />)
    fireEvent.click(screen.getByTestId('pwa-during-object-delete'))
    expect(screen.getByTestId('pwa-during-object-delete-dialog')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-during-object-delete-confirm'))

    await waitFor(() => expect(deleteObject).toHaveBeenCalledWith('local-object-1'))
    await waitFor(() => expect(screen.getByTestId('during-route')).toBeInTheDocument())
  })

  test('exposes a back-to-list action on the missing-on-store terminal screen', async () => {
    const discardObjectDraft = vi.fn().mockResolvedValue(undefined)
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Agregat z planu',
        isClientWarehouse: false,
        isMissingOnStore: true,
        isCancelledWithReason: false,
        badge: 'Zaliczone wyjątkiem',
        isLocalOnly: false,
        nextRequiredShotKey: null,
        requiredCompleted: 4,
        requiredProgressLabel: '4/4',
        primaryAction: { kind: 'add-extra-photo', enabled: false, shotKey: null },
        requiredShots: [],
        extraPhotos: [],
        canAddExtraPhotos: false,
        canCaptureRequiredShots: false,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft,
    })

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    const backBtn = screen.getByTestId('pwa-during-object-back-to-list')
    expect(backBtn).toBeInTheDocument()

    fireEvent.click(backBtn)

    await waitFor(() => expect(discardObjectDraft).toHaveBeenCalledWith('local-object-1'))
    await waitFor(() => expect(screen.getByTestId('during-route')).toBeInTheDocument())
  })

  test('exposes a back-to-list action on the cancelled-with-reason terminal screen', async () => {
    const discardObjectDraft = vi.fn().mockResolvedValue(undefined)
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Agregat z planu',
        isClientWarehouse: false,
        isMissingOnStore: false,
        isCancelledWithReason: true,
        cancellationReason: 'Klient nie udostepnil obiektu.',
        cancelledAt: '2026-04-14T09:10:00.000Z',
        cancelledByRole: 'podwykonawca',
        badge: 'Zaliczone bez zdjęć',
        isLocalOnly: false,
        nextRequiredShotKey: null,
        requiredCompleted: 4,
        requiredProgressLabel: '4/4',
        primaryAction: { kind: 'add-extra-photo', enabled: false, shotKey: null },
        requiredShots: [],
        extraPhotos: [],
        canAddExtraPhotos: false,
        canCaptureRequiredShots: false,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft,
      cancelObjectWithReason: vi.fn(),
      restoreCancelledObject: vi.fn().mockResolvedValue(undefined),
    })

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    const backBtn = screen.getByTestId('pwa-during-object-back-to-list')
    expect(backBtn).toBeInTheDocument()

    fireEvent.click(backBtn)

    await waitFor(() => expect(discardObjectDraft).toHaveBeenCalledWith('local-object-1'))
    await waitFor(() => expect(screen.getByTestId('during-route')).toBeInTheDocument())
  })

  test('does not bounce the cleared name back to the remote value while the foreman is editing', async () => {
    const detailRef = { name: 'Skraplacz 4' }
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: detailRef.name,
        isClientWarehouse: false,
        isMissingOnStore: false,
        badge: null,
        isLocalOnly: false,
        nextRequiredShotKey: 'front',
        requiredCompleted: 0,
        requiredProgressLabel: '0/4',
        primaryAction: { kind: 'start-required', enabled: true, shotKey: 'front' },
        requiredShots: [
          { key: 'front', label: 'Przód', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'next' },
          { key: 'right', label: 'Prawy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'left', label: 'Lewy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'back', label: 'Tył', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
        ],
        extraPhotos: [],
        canAddExtraPhotos: false,
        canCaptureRequiredShots: true,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
    })

    const { rerender } = renderWithProviders(<TaskWorkflowDuringObjectPage />)
    const input = screen.getByLabelText('Nazwa obiektu') as HTMLInputElement
    expect(input.value).toBe('Skraplacz 4')

    input.focus()
    fireEvent.change(input, { target: { value: '' } })
    expect(input.value).toBe('')

    rerender(
      <I18nProvider initialLanguage="pl">
        <ThemeProvider initialTheme="light">
          <MemoryRouter initialEntries={['/tasks/order-1/workflow/during/object/local-object-1']}>
            <Routes>
              <Route path="/tasks/:orderId/workflow/during/object/:objectId" element={<TaskWorkflowDuringObjectPage />} />
              <Route path="/tasks/:orderId/workflow/during" element={<div data-testid="during-route" />} />
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </I18nProvider>,
    )

    expect((screen.getByLabelText('Nazwa obiektu') as HTMLInputElement).value).toBe('')
  })

  test('opens cancellation dialog and submits required reason without optimistic photo hiding', async () => {
    const cancelObjectWithReason = vi.fn().mockResolvedValue(undefined)
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Agregat z planu',
        isClientWarehouse: false,
        isMissingOnStore: false,
        isCancelledWithReason: false,
        badge: null,
        isLocalOnly: false,
        nextRequiredShotKey: 'front',
        requiredCompleted: 0,
        requiredProgressLabel: '0/4',
        primaryAction: {
          kind: 'start-required',
          enabled: true,
          shotKey: 'front',
        },
        requiredShots: [
          { key: 'front', label: 'Przód', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'next' },
          { key: 'right', label: 'Prawy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'left', label: 'Lewy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'back', label: 'Tył', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
        ],
        extraPhotos: [],
        canAddExtraPhotos: false,
        canCaptureRequiredShots: true,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
      cancelObjectWithReason,
      restoreCancelledObject: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Nie wykonam tego obiektu' }))

    expect(screen.getByRole('dialog')).toHaveTextContent('Dlaczego obiekt nie będzie wykonany?')

    fireEvent.click(screen.getByRole('button', { name: 'Zalicz bez zdjęć' }))
    expect(cancelObjectWithReason).not.toHaveBeenCalled()
    expect(screen.getByText('Podaj powód, minimum 10 znaków.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Powód'), {
      target: { value: 'Klient nie udostepnil obiektu do demontazu.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Zalicz bez zdjęć' }))

    await waitFor(() => expect(cancelObjectWithReason).toHaveBeenCalledWith(
      'local-object-1',
      'Klient nie udostepnil obiektu do demontazu.',
    ))
    expect(screen.getByText('Zdjęcia obowiązkowe')).toBeInTheDocument()
  })

  test('shows cancellation reason panel instead of object photos and allows restore', async () => {
    const restoreCancelledObject = vi.fn().mockResolvedValue(undefined)
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Agregat z planu',
        isClientWarehouse: false,
        isMissingOnStore: false,
        isCancelledWithReason: true,
        cancellationReason: 'Klient nie udostepnil obiektu do demontazu.',
        cancelledAt: '2026-04-14T09:10:00.000Z',
        cancelledByRole: 'podwykonawca',
        badge: 'Zaliczone bez zdjęć',
        isLocalOnly: false,
        nextRequiredShotKey: null,
        requiredCompleted: 4,
        requiredProgressLabel: '4/4',
        primaryAction: {
          kind: 'add-extra-photo',
          enabled: false,
          shotKey: null,
        },
        requiredShots: [],
        extraPhotos: [],
        canAddExtraPhotos: false,
        canCaptureRequiredShots: false,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
      cancelObjectWithReason: vi.fn(),
      restoreCancelledObject,
    })

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    const panel = screen.getByTestId('pwa-during-object-cancellation-status')
    expect(panel).toHaveTextContent('Zaliczone bez zdjęć')
    expect(panel).toHaveTextContent('Klient nie udostepnil obiektu do demontazu.')
    expect(panel).toHaveTextContent('podwykonawca')
    expect(panel).not.toHaveTextContent('2026-04-14T09:10:00.000Z')
    expect(screen.queryByText('Zdjęcia obowiązkowe')).not.toBeInTheDocument()
    expect(screen.queryByTestId('pwa-during-object-primary-action')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Cofnij decyzję' }))

    await waitFor(() => expect(restoreCancelledObject).toHaveBeenCalledWith('local-object-1'))
  })

  test('keeps the during object screen readable in light and dark theme', () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Skraplacz 4',
        isClientWarehouse: false,
        badge: null,
        isLocalOnly: true,
        nextRequiredShotKey: 'front',
        requiredCompleted: 0,
        requiredProgressLabel: '0/4',
        primaryAction: {
          kind: 'start-required',
          enabled: true,
          shotKey: 'front',
        },
        requiredShots: [
          { key: 'front', label: 'Przód', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'next' },
          { key: 'right', label: 'Prawy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'left', label: 'Lewy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'back', label: 'Tył', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
        ],
        extraPhotos: [],
        canAddExtraPhotos: false,
        canCaptureRequiredShots: true,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
    })

    const { unmount } = renderWithProviders(<TaskWorkflowDuringObjectPage />, 'light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(screen.getByTestId('pwa-during-object-primary-action')).toBeInTheDocument()

    unmount()

    renderWithProviders(<TaskWorkflowDuringObjectPage />, 'dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(screen.getByTestId('pwa-during-object-primary-action')).toBeInTheDocument()
  })

  test('opens an existing required shot on the dedicated preview route instead of the add-photo flow', () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Skraplacz 4',
        isClientWarehouse: true,
        badge: 'Magazyn klienta',
        isLocalOnly: true,
        nextRequiredShotKey: 'right',
        requiredProgressLabel: '1/4',
        primaryAction: {
          kind: 'continue-required',
          enabled: true,
          shotKey: 'right',
        },
        requiredShots: [
          { key: 'front', label: 'Przód', done: true, status: 'confirmed', previewUrl: 'blob:front', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'right', label: 'Prawy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'next' },
          { key: 'left', label: 'Lewy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'back', label: 'Tył', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
        ],
        extraPhotos: [],
        canAddExtraPhotos: false,
        canCaptureRequiredShots: true,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    expect(screen.getByRole('button', { name: 'Kontynuuj zdjęcia' })).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-during-object-shot-front'))

    expect(screen.getByTestId('during-shot-route')).toBeInTheDocument()
  })

  test('opens a manually clicked missing required shot with manual camera auto-open state', async () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Skraplacz 4',
        isClientWarehouse: true,
        badge: 'Magazyn klienta',
        isLocalOnly: true,
        nextRequiredShotKey: 'front',
        requiredProgressLabel: '0/4',
        primaryAction: {
          kind: 'start-required',
          enabled: true,
          shotKey: 'front',
        },
        requiredShots: [
          { key: 'front', label: 'Przód', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'next' },
          { key: 'right', label: 'Prawy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'left', label: 'Lewy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'back', label: 'Tył', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
        ],
        extraPhotos: [],
        canAddExtraPhotos: false,
        canCaptureRequiredShots: true,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    fireEvent.click(screen.getByTestId('pwa-during-object-shot-front'))

    await waitFor(() => expect(screen.getByTestId('during-shot-route')).toBeInTheDocument())
    expect(JSON.parse(screen.getByTestId('during-shot-route').getAttribute('data-route-state') ?? 'null')).toEqual({
      flowMode: 'manual',
      initialStage: 'capture',
      workflowPhotoAutoOpenCamera: true,
    })
  })

  test('opens the primary required-shot action with guided camera auto-open state', async () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Skraplacz 4',
        isClientWarehouse: true,
        badge: 'Magazyn klienta',
        isLocalOnly: true,
        nextRequiredShotKey: 'front',
        requiredProgressLabel: '0/4',
        primaryAction: {
          kind: 'start-required',
          enabled: true,
          shotKey: 'front',
        },
        requiredShots: [
          { key: 'front', label: 'Przód', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'next' },
          { key: 'right', label: 'Prawy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'left', label: 'Lewy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'back', label: 'Tył', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
        ],
        extraPhotos: [],
        canAddExtraPhotos: false,
        canCaptureRequiredShots: true,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    fireEvent.click(screen.getByTestId('pwa-during-object-primary-action'))

    await waitFor(() => expect(screen.getByTestId('during-shot-route')).toBeInTheDocument())
    expect(JSON.parse(screen.getByTestId('during-shot-route').getAttribute('data-route-state') ?? 'null')).toEqual({
      flowMode: 'guided',
      initialStage: 'capture',
      workflowPhotoAutoOpenCamera: true,
    })
  })

  test('shows an inline object identity sync error when the checkbox save fails', () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Skraplacz 4',
        isClientWarehouse: false,
        badge: null,
        syncError: 'Nie udało się zapisać obiektu. Spróbuj ponownie.',
        isLocalOnly: false,
        nextRequiredShotKey: 'front',
        requiredProgressLabel: '0/4',
        requiredCompleted: 0,
        primaryAction: {
          kind: 'start-required',
          enabled: true,
          shotKey: 'front',
        },
        requiredShots: [
          { key: 'front', label: 'Przód', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'next' },
          { key: 'right', label: 'Prawy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'left', label: 'Lewy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'back', label: 'Tył', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
        ],
        extraPhotos: [],
        canAddExtraPhotos: false,
        canCaptureRequiredShots: true,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się zapisać obiektu. Spróbuj ponownie.')
  })

  test('shows a pending required shot as still in progress instead of ready', () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Skraplacz 4',
        isClientWarehouse: false,
        badge: null,
        isLocalOnly: true,
        nextRequiredShotKey: 'front',
        requiredCompleted: 0,
        requiredProgressLabel: '0/4',
        primaryAction: {
          kind: 'start-required',
          enabled: true,
          shotKey: 'front',
        },
        requiredShots: [
          { key: 'front', label: 'Przód', done: false, status: 'pending', previewUrl: 'blob:front', syncState: 'syncing', syncError: null, interactionKind: 'next' },
          { key: 'right', label: 'Prawy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'left', label: 'Lewy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'back', label: 'Tył', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
        ],
        extraPhotos: [],
        canAddExtraPhotos: false,
        canCaptureRequiredShots: true,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    expect(screen.getByTestId('pwa-during-object-shot-front')).toHaveTextContent('Wysyła się')
    expect(screen.getByTestId('pwa-during-object-shot-front')).not.toHaveTextContent('Podejrzyj')
    expect(screen.getByRole('button', { name: 'Zacznij zdjęcia' })).toBeEnabled()
  })

  test('shows an errored required shot as unsaved instead of ready', () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Skraplacz 4',
        isClientWarehouse: false,
        badge: null,
        isLocalOnly: true,
        nextRequiredShotKey: 'front',
        requiredCompleted: 0,
        requiredProgressLabel: '0/4',
        primaryAction: {
          kind: 'start-required',
          enabled: true,
          shotKey: 'front',
        },
        requiredShots: [
          { key: 'front', label: 'Przód', done: false, status: 'error', previewUrl: 'blob:front', syncState: 'error', syncError: 'upload failed', interactionKind: 'next' },
          { key: 'right', label: 'Prawy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'left', label: 'Lewy bok', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
          { key: 'back', label: 'Tył', done: false, status: 'missing', previewUrl: null, syncState: 'missing', syncError: null, interactionKind: 'locked' },
        ],
        extraPhotos: [],
        canAddExtraPhotos: false,
        canCaptureRequiredShots: true,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    expect(screen.getByTestId('pwa-during-object-shot-front')).toHaveTextContent('Błąd zapisu')
    expect(screen.getByRole('button', { name: 'Zacznij zdjęcia' })).toBeEnabled()
  })

  test('opens an existing extra photo preview and replaces it instead of adding a new extra entry', async () => {
    const saveObjectExtraPhoto = vi.fn().mockResolvedValue(undefined)
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Skraplacz 4',
        isClientWarehouse: false,
        badge: null,
        isLocalOnly: true,
        nextRequiredShotKey: null,
        requiredCompleted: 4,
        requiredProgressLabel: '4/4',
        primaryAction: {
          kind: 'add-extra-photo',
          enabled: true,
          shotKey: null,
        },
        requiredShots: [
          { key: 'front', label: 'Przód', done: true, status: 'confirmed', previewUrl: 'blob:front', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'right', label: 'Prawy bok', done: true, status: 'confirmed', previewUrl: 'blob:right', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'left', label: 'Lewy bok', done: true, status: 'confirmed', previewUrl: 'blob:left', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'back', label: 'Tył', done: true, status: 'confirmed', previewUrl: 'blob:back', syncState: 'done', syncError: null, interactionKind: 'preview' },
        ],
        extraPhotos: [
          {
            id: 'extra-local-1',
            label: 'Dodatkowe zdjęcie 1',
            previewUrl: 'blob:extra-1',
            source: 'local',
            canReplace: true,
          },
        ],
        canAddExtraPhotos: true,
        canCaptureRequiredShots: true,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto,
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
    })

    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:extra-replace')

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    fireEvent.click(screen.getByTestId('pwa-during-object-extra-photo-extra-local-1'))

    expect(screen.getByTestId('pwa-during-object-extra-preview-page')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-during-object-extra-replace'))
    fireEvent.change(screen.getByTestId('pwa-during-object-extra-file-input'), {
      target: {
        files: [new File(['extra'], 'extra-replace.png', { type: 'image/png' })],
      },
    })
    fireEvent.click(screen.getByTestId('pwa-during-object-extra-confirm'))

    await waitFor(() => expect(saveObjectExtraPhoto).toHaveBeenCalledWith(
      'local-object-1',
      expect.any(File),
      'extra-local-1',
    ))
  })

  test('shows a completed object action that returns to the object list', async () => {
    const discardObjectDraft = vi.fn().mockResolvedValue(undefined)
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Skraplacz 4',
        isClientWarehouse: false,
        badge: null,
        isLocalOnly: true,
        nextRequiredShotKey: null,
        requiredCompleted: 4,
        requiredProgressLabel: '4/4',
        primaryAction: {
          kind: 'add-extra-photo',
          enabled: true,
          shotKey: null,
        },
        requiredShots: [
          { key: 'front', label: 'Przód', done: true, status: 'confirmed', previewUrl: 'blob:front', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'right', label: 'Prawy bok', done: true, status: 'confirmed', previewUrl: 'blob:right', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'left', label: 'Lewy bok', done: true, status: 'confirmed', previewUrl: 'blob:left', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'back', label: 'Tył', done: true, status: 'confirmed', previewUrl: 'blob:back', syncState: 'done', syncError: null, interactionKind: 'preview' },
        ],
        extraPhotos: [],
        canAddExtraPhotos: true,
        canCaptureRequiredShots: true,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft,
    })

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    expect(screen.getByTestId('pwa-during-object-completion-card')).toHaveTextContent('4/4 zdjęcia obiektu gotowe')
    expect(screen.getByText('Możesz dodać dodatkowe zdjęcia albo wrócić do listy obiektów.')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-during-object-back-to-list'))

    await waitFor(() => expect(discardObjectDraft).toHaveBeenCalledWith('local-object-1'))
    await waitFor(() => expect(screen.getByTestId('during-route')).toBeInTheDocument())
  })

  test('passes the next extra photo number to the field camera prompt', async () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Skraplacz 4',
        isClientWarehouse: false,
        badge: null,
        isLocalOnly: true,
        nextRequiredShotKey: null,
        requiredCompleted: 4,
        requiredProgressLabel: '4/4',
        primaryAction: {
          kind: 'add-extra-photo',
          enabled: true,
          shotKey: null,
        },
        requiredShots: [
          { key: 'front', label: 'Przód', done: true, status: 'confirmed', previewUrl: 'blob:front', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'right', label: 'Prawy bok', done: true, status: 'confirmed', previewUrl: 'blob:right', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'left', label: 'Lewy bok', done: true, status: 'confirmed', previewUrl: 'blob:left', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'back', label: 'Tył', done: true, status: 'confirmed', previewUrl: 'blob:back', syncState: 'done', syncError: null, interactionKind: 'preview' },
        ],
        extraPhotos: [
          {
            id: 'extra-local-1',
            label: 'Dodatkowe zdjęcie 1',
            previewUrl: 'blob:extra-1',
            source: 'local',
            canReplace: true,
          },
        ],
        canAddExtraPhotos: true,
        canCaptureRequiredShots: true,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
    })
    mockCameraStream()

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    fireEvent.click(screen.getByTestId('pwa-during-object-add-extra'))

    const camera = await screen.findByTestId('pwa-workflow-camera-capture')
    const prompt = within(camera).getByTestId('pwa-workflow-camera-prompt')
    expect(prompt).toHaveTextContent('Dodatkowe zdjęcie 2')
  })

  test('shows one explicit return action on extra photo preview instead of a generic back duplicate', async () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Skraplacz 4',
        isClientWarehouse: false,
        badge: null,
        isLocalOnly: true,
        nextRequiredShotKey: null,
        requiredCompleted: 4,
        requiredProgressLabel: '4/4',
        primaryAction: {
          kind: 'add-extra-photo',
          enabled: true,
          shotKey: null,
        },
        requiredShots: [
          { key: 'front', label: 'Przód', done: true, status: 'confirmed', previewUrl: 'blob:front', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'right', label: 'Prawy bok', done: true, status: 'confirmed', previewUrl: 'blob:right', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'left', label: 'Lewy bok', done: true, status: 'confirmed', previewUrl: 'blob:left', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'back', label: 'Tył', done: true, status: 'confirmed', previewUrl: 'blob:back', syncState: 'done', syncError: null, interactionKind: 'preview' },
        ],
        extraPhotos: [
          {
            id: 'extra-local-1',
            label: 'Dodatkowe zdjęcie 1',
            previewUrl: 'blob:extra-1',
            source: 'local',
            canReplace: true,
          },
        ],
        canAddExtraPhotos: true,
        canCaptureRequiredShots: true,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
    })

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    fireEvent.click(screen.getByTestId('pwa-during-object-extra-photo-extra-local-1'))

    expect(screen.getByTestId('pwa-during-object-extra-preview-page')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Wróć' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Wróć do obiektu' })).toHaveLength(1)
  })

  test('opens the extra camera immediately from the primary add-extra action', async () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Skraplacz 4',
        isClientWarehouse: false,
        badge: null,
        isLocalOnly: true,
        nextRequiredShotKey: null,
        requiredCompleted: 4,
        requiredProgressLabel: '4/4',
        primaryAction: {
          kind: 'add-extra-photo',
          enabled: true,
          shotKey: null,
        },
        requiredShots: [
          { key: 'front', label: 'Przód', done: true, status: 'confirmed', previewUrl: 'blob:front', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'right', label: 'Prawy bok', done: true, status: 'confirmed', previewUrl: 'blob:right', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'left', label: 'Lewy bok', done: true, status: 'confirmed', previewUrl: 'blob:left', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'back', label: 'Tył', done: true, status: 'confirmed', previewUrl: 'blob:back', syncState: 'done', syncError: null, interactionKind: 'preview' },
        ],
        extraPhotos: [],
        canAddExtraPhotos: true,
        canCaptureRequiredShots: true,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
    })
    mockCameraStream()

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    fireEvent.click(screen.getByTestId('pwa-during-object-primary-action'))

    expect(await screen.findByTestId('pwa-workflow-camera-capture')).toBeInTheDocument()
  })

  test('returns to the object screen when an auto-opened extra photo camera is cancelled', async () => {
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Skraplacz 4',
        isClientWarehouse: false,
        badge: null,
        isLocalOnly: true,
        nextRequiredShotKey: null,
        requiredCompleted: 4,
        requiredProgressLabel: '4/4',
        primaryAction: {
          kind: 'add-extra-photo',
          enabled: true,
          shotKey: null,
        },
        requiredShots: [
          { key: 'front', label: 'Przód', done: true, status: 'confirmed', previewUrl: 'blob:front', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'right', label: 'Prawy bok', done: true, status: 'confirmed', previewUrl: 'blob:right', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'left', label: 'Lewy bok', done: true, status: 'confirmed', previewUrl: 'blob:left', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'back', label: 'Tył', done: true, status: 'confirmed', previewUrl: 'blob:back', syncState: 'done', syncError: null, interactionKind: 'preview' },
        ],
        extraPhotos: [],
        canAddExtraPhotos: true,
        canCaptureRequiredShots: true,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto: vi.fn(),
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
    })
    mockCameraStream()

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    fireEvent.click(screen.getByTestId('pwa-during-object-primary-action'))
    expect(await screen.findByTestId('pwa-workflow-camera-capture')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('pwa-workflow-camera-cancel'))

    await waitFor(() => expect(screen.queryByTestId('pwa-workflow-camera-capture')).not.toBeInTheDocument())
    expect(screen.getByTestId('pwa-during-object-completion-card')).toBeInTheDocument()
    expect(screen.queryByTestId('pwa-during-object-extra-capture-card')).not.toBeInTheDocument()
  })

  test('stays on extra photo review and shows a friendly error when saving fails', async () => {
    const saveObjectExtraPhoto = vi.fn().mockRejectedValue(new Error('Network error'))
    useDuringWorkflowMock.mockReturnValue({
      workflow: { workflowProgress: { currentStep: 'during' } },
      guardState: 'ready',
      objectDetail: () => ({
        objectId: 'local-object-1',
        name: 'Skraplacz 4',
        isClientWarehouse: false,
        badge: null,
        isLocalOnly: true,
        nextRequiredShotKey: null,
        requiredCompleted: 4,
        requiredProgressLabel: '4/4',
        primaryAction: {
          kind: 'add-extra-photo',
          enabled: true,
          shotKey: null,
        },
        requiredShots: [
          { key: 'front', label: 'Przód', done: true, status: 'confirmed', previewUrl: 'blob:front', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'right', label: 'Prawy bok', done: true, status: 'confirmed', previewUrl: 'blob:right', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'left', label: 'Lewy bok', done: true, status: 'confirmed', previewUrl: 'blob:left', syncState: 'done', syncError: null, interactionKind: 'preview' },
          { key: 'back', label: 'Tył', done: true, status: 'confirmed', previewUrl: 'blob:back', syncState: 'done', syncError: null, interactionKind: 'preview' },
        ],
        extraPhotos: [],
        canAddExtraPhotos: true,
        canCaptureRequiredShots: true,
      }),
      refreshWorkflow: vi.fn(),
      saveObjectShot: vi.fn(),
      saveObjectExtraPhoto,
      setObjectIdentityDraft: vi.fn(),
      updateObjectIdentity: vi.fn(),
      discardObjectDraft: vi.fn(),
    })

    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:extra-error')

    renderWithProviders(<TaskWorkflowDuringObjectPage />)

    fireEvent.click(screen.getByTestId('pwa-during-object-primary-action'))
    fireEvent.change(screen.getByTestId('pwa-during-object-extra-file-input'), {
      target: {
        files: [new File(['extra'], 'extra-error.png', { type: 'image/png' })],
      },
    })
    fireEvent.click(screen.getByTestId('pwa-during-object-extra-confirm'))

    await waitFor(() => expect(saveObjectExtraPhoto).toHaveBeenCalled())
    expect(screen.getByTestId('pwa-during-object-extra-review-page')).toBeInTheDocument()
    expect(screen.getByText('Nie udało się zapisać zdjęcia. Spróbuj ponownie.')).toBeInTheDocument()
  })
})
