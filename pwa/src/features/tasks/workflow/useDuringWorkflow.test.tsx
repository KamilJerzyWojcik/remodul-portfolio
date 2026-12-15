import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { I18nProvider } from '../../../i18n/I18nProvider'
import { ApiError } from '../../../shared/api/apiClient'
import { clearDuringWorkflowStore } from './duringWorkflowStore'
import { useDuringWorkflow } from './useDuringWorkflow'
import type { DuringWorkflowSnapshotV1 } from './duringWorkflowTypes'

const addForemanAdditionalNoteMock = vi.fn()
const buildWorkflowMutationIdMock = vi.fn((prefix: string) => `${prefix}-mock`)
const cancelDuringObjectMock = vi.fn()
const restoreDuringObjectMock = vi.fn()
const clearDuringCroGasMock = vi.fn()
const completeDuringWorkflowMock = vi.fn()
const completeForemanMediaUploadMock = vi.fn()
const initForemanMediaMock = vi.fn()
const saveDuringCroGasMock = vi.fn()
const uploadForemanMediaContentMock = vi.fn()
const upsertDuringObjectMock = vi.fn()
const upsertDuringShotMock = vi.fn()
const readDuringSnapshotMock = vi.fn()
const writeDuringSnapshotMock = vi.fn()
const deleteDuringSnapshotMock = vi.fn()
const readDuringBlobMock = vi.fn()
const writeDuringBlobMock = vi.fn()
const deleteDuringBlobMock = vi.fn()
const deleteDuringScopeBlobsMock = vi.fn()
const deleteDuringObjectMock = vi.fn()
const refreshWorkflowMock = vi.fn()

vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    status: 'authenticated',
    session: {      accountId: 'worker-1',
      tenantAccountId: 'tenant-1',
      accountKind: 'OrdersActor',
      role: 'Contractor',
      ordersRole: 'Pracownik',
      companyName: 'Acme',
    },
  }),
}))

vi.mock('./workflowApi', () => ({
  addForemanAdditionalNote: (...args: unknown[]) => addForemanAdditionalNoteMock(...args),
  buildWorkflowMutationId: (prefix: string) => buildWorkflowMutationIdMock(prefix),
  cancelDuringObject: (...args: unknown[]) => cancelDuringObjectMock(...args),
  restoreDuringObject: (...args: unknown[]) => restoreDuringObjectMock(...args),
  clearDuringCroGas: (...args: unknown[]) => clearDuringCroGasMock(...args),
  completeDuringWorkflow: (...args: unknown[]) => completeDuringWorkflowMock(...args),
  completeForemanMediaUpload: (...args: unknown[]) => completeForemanMediaUploadMock(...args),
  deleteDuringObject: (...args: unknown[]) => deleteDuringObjectMock(...args),
  initForemanMedia: (...args: unknown[]) => initForemanMediaMock(...args),
  saveDuringCroGas: (...args: unknown[]) => saveDuringCroGasMock(...args),
  uploadForemanMediaContent: (...args: unknown[]) => uploadForemanMediaContentMock(...args),
  upsertDuringObject: (...args: unknown[]) => upsertDuringObjectMock(...args),
  upsertDuringShot: (...args: unknown[]) => upsertDuringShotMock(...args),
}))

const useTaskWorkflowMock = vi.fn()

vi.mock('./useTaskWorkflow', () => ({
  useTaskWorkflow: (...args: unknown[]) => useTaskWorkflowMock(...args),
}))

vi.mock('./workflowOfflineStore', async () => {
  const actual = await vi.importActual<typeof import('./workflowOfflineStore')>('./workflowOfflineStore')
  return {
    ...actual,
    duringOfflineStore: {
      readSnapshot: (...args: unknown[]) => readDuringSnapshotMock(...args),
      writeSnapshot: (...args: unknown[]) => writeDuringSnapshotMock(...args),
      deleteSnapshot: (...args: unknown[]) => deleteDuringSnapshotMock(...args),
      readBlob: (...args: unknown[]) => readDuringBlobMock(...args),
      writeBlob: (...args: unknown[]) => writeDuringBlobMock(...args),
      deleteBlob: (...args: unknown[]) => deleteDuringBlobMock(...args),
      deleteScopeBlobs: (...args: unknown[]) => deleteDuringScopeBlobsMock(...args),
    },
  }
})

function createWorkflow(overrides: Record<string, unknown> = {}) {
  return {
    orderId: 'order-1',
    foremanWorkflowStatus: 'W_REALIZACJI',
    stepStatuses: {
      before: 'done',
      during: 'current',
      after: 'blocked',
    },
    workflowProgress: {
      version: 3,
      currentStep: 'during',
      steps: [
        { stepId: 'before', status: 'done', canOpen: true, availableActions: [] },
        { stepId: 'during', status: 'in_progress', canOpen: true, availableActions: [] },
        { stepId: 'after', status: 'blocked', canOpen: false, availableActions: [] },
      ],
      availableActions: [],
    },
    beforeApproval: {
      state: 'approved',
      submittedAt: '2026-04-10T10:20:00.000Z',
      approvedByRole: 'Koordynator',
      approvedAt: '2026-04-10T10:25:00.000Z',
    },
    latestBeforeAttempt: null,
    beforeDraft: null,
    duringObjects: [
      {
        objectId: 'object-predefined-1',
        name: 'Agregat 1',
        isClientWarehouse: false,
        createdByRole: 'specialist',
        shots: {
          front: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null, contentType: null },
          left: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null, contentType: null },
          right: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null, contentType: null },
          back: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null, contentType: null },
        },
        extraPhotos: [],
      },
    ],
    croGas: {
      required: true,
      status: 'pending_measurement',
      quantityKg: null,
      isBlockingDuringCompletion: true,
      blockingReason: 'Gaz do CRO wymaga uzupelnienia.',
      photos: {
        nameplate: null,
        scaleWithCylinder: null,
      },
    },
    additionalNotes: [],
    ...overrides,
  }
}

function createPersistedDuringSnapshot(): DuringWorkflowSnapshotV1 {
  return {
    version: 1,
    objects: {
      'local-object-1': {
        objectId: 'local-object-1',
        name: 'Skraplacz 4',
        isClientWarehouse: true,
        isMissingOnStore: false,
        completionMode: 'photos',
        cancellationReason: null,
        cancelledAt: null,
        cancelledByRole: null,
        isLocalOnly: true,
        syncState: 'local',
        syncError: null,
        shots: {
          front: {
            clientPhotoId: 'front-1',
            blobKey: 'blob-front-1',
            mediaId: null,
            contentType: 'image/jpeg',
            syncState: 'local',
            syncError: null,
            completedAt: '2026-04-14T09:00:00.000Z',
          },
        },
        extraPhotos: [],
      },
    },
    cro: {
      status: 'pending_measurement',
      quantityKg: '14.2',
      photos: {},
      syncState: 'idle',
      syncError: null,
    },
  }
}

function createPersistedStaleRemoteObjectSnapshot(): DuringWorkflowSnapshotV1 {
  const base = createPersistedDuringSnapshot()
  const localObject = base.objects['local-object-1']
  return {
    ...base,
    objects: {
      'object-predefined-1': {
        ...localObject,
        objectId: 'object-predefined-1',
        name: 'Agregat 1',
        isClientWarehouse: true,
        isMissingOnStore: true,
        isLocalOnly: true,
      },
    },
  }
}

function HookHarness() {
  const {
    overview,
    objectDetail,
    croDetail,
    notes,
    addObject,
    addNote,
    retryNote,
    completeStep,
    setObjectIdentityDraft,
    updateObjectIdentity,
    discardObjectDraft,
    deleteObject,
    cancelObjectWithReason,
    delegateCroToCoordinator,
    saveCroPhoto,
    saveObjectShot,
    saveObjectExtraPhoto,
    setCroQuantity,
  } = useDuringWorkflow('order-1')
  const [currentObjectId, setCurrentObjectId] = React.useState<string | null>(null)
  const detail = currentObjectId ? objectDetail(currentObjectId) : null

  return (
    <>
      <div data-testid="todo-labels">{overview.todoItems.map((item) => item.name).join('|') || 'none'}</div>
      <div data-testid="todo-badges">{overview.todoItems.map((item) => item.badge ?? 'none').join('|') || 'none'}</div>
      <div data-testid="cro-quantity">{croDetail.quantityKg || 'none'}</div>
      <div data-testid="cro-status">{croDetail.status}</div>
      <div data-testid="cro-has-data">{croDetail.hasAnyData ? 'yes' : 'no'}</div>
      <div data-testid="notes">{notes.map((note) => `${note.body}:${note.syncState}`).join('|') || 'none'}</div>
      <div data-testid="detail-name">{detail?.name ?? 'none'}</div>
      <div data-testid="detail-badge">{detail?.badge ?? 'none'}</div>
      <div data-testid="detail-sync-error">{detail?.syncError ?? 'none'}</div>
      <div data-testid="detail-can-capture">{detail?.canCaptureRequiredShots ? 'yes' : 'no'}</div>
      <div data-testid="detail-can-delete">{detail?.canDelete ? 'yes' : 'no'}</div>
      <div data-testid="detail-next-shot">{detail?.nextRequiredShotKey ?? 'none'}</div>
      <div data-testid="detail-front-sync">{detail?.requiredShots.find((shot) => shot.key === 'front')?.syncState ?? 'none'}</div>
      <div data-testid="detail-extra-sources">{detail?.extraPhotos.map((photo) => photo.source).join('|') || 'none'}</div>
      <button type="button" data-testid="select-remote-object" onClick={() => setCurrentObjectId('object-predefined-1')}>
        Select remote
      </button>
      <button
        type="button"
        data-testid="add-object"
        onClick={() => {
          const objectId = addObject()
          setCurrentObjectId(objectId)
        }}
      >
        Add
      </button>
      <button
        type="button"
        data-testid="set-draft-identity"
        onClick={() => {
          if (!currentObjectId) {
            return
          }

          setObjectIdentityDraft(currentObjectId, {
            name: 'Skraplacz 4',
            isClientWarehouse: true,
          })
        }}
      >
        Draft identity
      </button>
      <button
        type="button"
        data-testid="set-identity"
        onClick={() => {
          if (!currentObjectId) {
            return
          }

          void updateObjectIdentity(currentObjectId, {
            name: 'Skraplacz 4',
            isClientWarehouse: true,
          })
        }}
      >
        Identity
      </button>
      <button
        type="button"
        data-testid="discard-object"
        onClick={() => {
          if (!currentObjectId) {
            return
          }

          void discardObjectDraft(currentObjectId)
          setCurrentObjectId(null)
        }}
      >
        Discard
      </button>
      <button type="button" data-testid="delete-object" onClick={() => currentObjectId && void deleteObject(currentObjectId).catch(() => undefined)}>
        Delete
      </button>
      <button type="button" data-testid="cancel-object" onClick={() => currentObjectId && void cancelObjectWithReason(currentObjectId, 'Uszkodzony').catch(() => undefined)}>
        Cancel
      </button>
      <button type="button" data-testid="delegate-cro" onClick={() => void delegateCroToCoordinator().catch(() => undefined)}>
        Delegate
      </button>
      <button type="button" data-testid="set-cro-quantity" onClick={() => void setCroQuantity('7.5').catch(() => undefined)}>
        Set CRO quantity
      </button>
      <button type="button" data-testid="add-note" onClick={() => void addNote('Uwaga z placu').catch(() => undefined)}>
        Add note
      </button>
      <button type="button" data-testid="retry-note" onClick={() => void retryNote('foreman-note-mock').catch(() => undefined)}>
        Retry note
      </button>
      <button
        type="button"
        data-testid="save-cro-nameplate"
        onClick={() => void saveCroPhoto('nameplate', new File(['nameplate'], 'nameplate.jpg', { type: 'image/jpeg' })).catch(() => undefined)}
      >
        Save CRO nameplate
      </button>
      <button
        type="button"
        data-testid="save-object-shot"
        onClick={() => currentObjectId && void saveObjectShot(currentObjectId, 'front', new File(['front'], 'front.jpg', { type: 'image/jpeg' })).catch(() => undefined)}
      >
        Save object shot
      </button>
      <button
        type="button"
        data-testid="save-object-extra"
        onClick={() => currentObjectId && void saveObjectExtraPhoto(currentObjectId, new File(['extra'], 'extra.jpg', { type: 'image/jpeg' })).catch(() => undefined)}
      >
        Save object extra
      </button>
      <button type="button" data-testid="complete-step" onClick={() => void completeStep().catch(() => undefined)}>
        Complete
      </button>
    </>
  )
}

function renderHookHarness() {
  return render(
    <I18nProvider initialLanguage="pl">
      <HookHarness />
    </I18nProvider>,
  )
}

describe('useDuringWorkflow', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: true,
    })
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:cro-preview'),
    })
    useTaskWorkflowMock.mockReturnValue({
      workflow: createWorkflow(),
      refreshWorkflow: refreshWorkflowMock,
      startWork: {
        guardState: 'ready',
      },
    })
    readDuringSnapshotMock.mockResolvedValue(null)
    writeDuringSnapshotMock.mockResolvedValue(undefined)
    deleteDuringSnapshotMock.mockResolvedValue(undefined)
    readDuringBlobMock.mockResolvedValue(null)
    writeDuringBlobMock.mockResolvedValue(undefined)
    deleteDuringBlobMock.mockResolvedValue(undefined)
    deleteDuringScopeBlobsMock.mockResolvedValue(undefined)
    addForemanAdditionalNoteMock.mockResolvedValue(undefined)
    clearDuringCroGasMock.mockResolvedValue(undefined)
    initForemanMediaMock.mockResolvedValue({ mediaId: 'media-cro-nameplate-1' })
    uploadForemanMediaContentMock.mockResolvedValue(undefined)
    completeForemanMediaUploadMock.mockResolvedValue(undefined)
    saveDuringCroGasMock.mockResolvedValue(undefined)
    deleteDuringObjectMock.mockResolvedValue(undefined)
    cancelDuringObjectMock.mockResolvedValue(undefined)
    restoreDuringObjectMock.mockResolvedValue(undefined)
    refreshWorkflowMock.mockResolvedValue(undefined)
  })

  afterEach(() => {
    clearDuringWorkflowStore('worker-1::tenant-1::order-1')
    vi.clearAllMocks()
  })

  test('restores persisted K2 draft with object name, warehouse badge, and CRO quantity after reload', async () => {
    readDuringSnapshotMock.mockResolvedValue(createPersistedDuringSnapshot())
    readDuringBlobMock.mockResolvedValue(new Blob(['front'], { type: 'image/jpeg' }))

    renderHookHarness()

    await waitFor(() => expect(screen.getByTestId('todo-labels')).toHaveTextContent('Agregat 1|Skraplacz 4'))
    expect(screen.getByTestId('todo-badges')).toHaveTextContent('none|Magazyn klienta')
    expect(screen.getByTestId('cro-quantity')).toHaveTextContent('14.2')
  })

  test('requires a real object name before required shots can be captured', async () => {
    renderHookHarness()

    fireEvent.click(screen.getByTestId('add-object'))

    expect(screen.getByTestId('detail-name')).toBeEmptyDOMElement()
    expect(screen.getByTestId('detail-can-capture')).toHaveTextContent('no')

    fireEvent.click(screen.getByTestId('set-draft-identity'))

    await waitFor(() => expect(screen.getByTestId('detail-name')).toHaveTextContent('Skraplacz 4'))
    expect(screen.getByTestId('detail-badge')).toHaveTextContent('Magazyn klienta')
    expect(screen.getByTestId('detail-can-capture')).toHaveTextContent('yes')
    expect(upsertDuringObjectMock).not.toHaveBeenCalled()
  })

  test('removes an empty local object draft when the foreman backs out before adding any data', async () => {
    renderHookHarness()

    fireEvent.click(screen.getByTestId('add-object'))
    expect(screen.getByTestId('todo-labels')).toHaveTextContent('Agregat 1|')

    fireEvent.click(screen.getByTestId('discard-object'))

    await waitFor(() => expect(screen.getByTestId('detail-name')).toHaveTextContent('none'))
    expect(screen.getByTestId('todo-labels')).toHaveTextContent('Agregat 1')
  })

  test('keeps CRO data in place when delegation fails on backend confirmation', async () => {
    useTaskWorkflowMock.mockReturnValue({
      workflow: createWorkflow({
        croGas: {
          required: true,
          status: 'pending_measurement',
          quantityKg: '14.2',
          isBlockingDuringCompletion: true,
          blockingReason: 'Gaz do CRO wymaga uzupelnienia.',
          photos: {
            nameplate: {
              mediaId: 'media-nameplate-1',
              clientMediaId: 'cro-nameplate-1',
              previewUrl: '/preview/nameplate',
              storedPath: null,
              contentType: 'image/jpeg',
              completedAt: '2026-04-14T09:00:00.000Z',
            },
            scaleWithCylinder: {
              mediaId: 'media-scale-1',
              clientMediaId: 'cro-scale-1',
              previewUrl: '/preview/scale',
              storedPath: null,
              contentType: 'image/jpeg',
              completedAt: '2026-04-14T09:02:00.000Z',
            },
          },
        },
      }),
      refreshWorkflow: refreshWorkflowMock,
      startWork: {
        guardState: 'ready',
      },
    })
    clearDuringCroGasMock.mockRejectedValue(new Error('clear failed'))

    renderHookHarness()

    expect(screen.getByTestId('cro-quantity')).toHaveTextContent('14.2')
    expect(screen.getByTestId('cro-has-data')).toHaveTextContent('yes')

    fireEvent.click(screen.getByTestId('delegate-cro'))

    await waitFor(() => expect(clearDuringCroGasMock).toHaveBeenCalledTimes(1))
    expect(screen.getByTestId('cro-status')).toHaveTextContent('pending_measurement')
    expect(screen.getByTestId('cro-quantity')).toHaveTextContent('14.2')
    expect(screen.getByTestId('cro-has-data')).toHaveTextContent('yes')
  })

  test('saves a partial CRO snapshot and refreshes workflow after one CRO photo upload', async () => {
    renderHookHarness()

    fireEvent.click(screen.getByTestId('save-cro-nameplate'))

    await waitFor(() => expect(writeDuringBlobMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(initForemanMediaMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(uploadForemanMediaContentMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(completeForemanMediaUploadMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(saveDuringCroGasMock).toHaveBeenCalledTimes(1))
    expect(saveDuringCroGasMock).toHaveBeenCalledWith(
      'order-1',
      expect.objectContaining({
        mode: 'measured',
        quantityKg: null,
        nameplate: expect.objectContaining({
          mediaId: 'media-cro-nameplate-1',
        }),
        scaleWithCylinder: null,
      }),
      expect.any(String),
    )
    expect(refreshWorkflowMock).toHaveBeenCalledWith({ force: true })
  })

  test('forces a fresh workflow refresh after saving a required object shot', async () => {
    renderHookHarness()

    fireEvent.click(screen.getByTestId('add-object'))
    fireEvent.click(screen.getByTestId('set-draft-identity'))
    await waitFor(() => expect(screen.getByTestId('detail-can-capture')).toHaveTextContent('yes'))

    fireEvent.click(screen.getByTestId('save-object-shot'))

    await waitFor(() => expect(upsertDuringShotMock).toHaveBeenCalled())
    await waitFor(() => expect(refreshWorkflowMock).toHaveBeenCalledWith({ force: true }))
  })

  test('queues a required shot captured offline and re-syncs it once connectivity returns', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    upsertDuringObjectMock.mockRejectedValue(new ApiError('Network error', 0, 'NETWORK_ERROR'))
    writeDuringBlobMock.mockResolvedValue(undefined)
    readDuringBlobMock.mockResolvedValue(new Blob(['front'], { type: 'image/jpeg' }))

    renderHookHarness()

    fireEvent.click(screen.getByTestId('add-object'))
    fireEvent.click(screen.getByTestId('set-draft-identity'))
    await waitFor(() => expect(screen.getByTestId('detail-can-capture')).toHaveTextContent('yes'))

    fireEvent.click(screen.getByTestId('save-object-shot'))

    // Offline: the shot is parked as queued (not errored) and the series cursor still advances.
    await waitFor(() => expect(screen.getByTestId('detail-front-sync')).toHaveTextContent('queued'))
    expect(screen.getByTestId('detail-next-shot')).toHaveTextContent('right')
    expect(upsertDuringShotMock).not.toHaveBeenCalled()

    // Reconnect: the online event drives a background retry that completes the upload.
    upsertDuringObjectMock.mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    act(() => {
      window.dispatchEvent(new Event('online'))
    })

    await waitFor(() => expect(upsertDuringShotMock).toHaveBeenCalledWith(
      'order-1',
      expect.any(String),
      'front',
      expect.anything(),
    ))
    await waitFor(() => expect(screen.getByTestId('detail-front-sync')).toHaveTextContent('synced'))
  })

  test('queues an object identity edit captured offline and re-syncs it with the same mutationId once connectivity returns', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    upsertDuringObjectMock.mockRejectedValue(new ApiError('Network error', 0, 'NETWORK_ERROR'))

    renderHookHarness()

    fireEvent.click(screen.getByTestId('add-object'))
    fireEvent.click(screen.getByTestId('set-identity'))

    // Offline: the identity edit is parked (queued, not errored) with a stable mutationId.
    await waitFor(() => expect(upsertDuringObjectMock).toHaveBeenCalledTimes(1))
    expect(screen.getByTestId('detail-sync-error')).toHaveTextContent('none')
    const parkedMutationId = upsertDuringObjectMock.mock.calls[0][2]
    expect(parkedMutationId).toEqual(expect.any(String))
    expect(buildWorkflowMutationIdMock.mock.calls.filter((call) => call[0] === 'during-object')).toHaveLength(1)

    // Reconnect: the online event replays the same mutationId so the backend de-duplicates.
    upsertDuringObjectMock.mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    act(() => {
      window.dispatchEvent(new Event('online'))
    })

    await waitFor(() => expect(upsertDuringObjectMock).toHaveBeenCalledTimes(2))
    expect(upsertDuringObjectMock.mock.calls[1][2]).toBe(parkedMutationId)
    expect(buildWorkflowMutationIdMock.mock.calls.filter((call) => call[0] === 'during-object')).toHaveLength(1)
  })

  test('queues an additional object photo captured offline and uploads it once connectivity returns', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    upsertDuringObjectMock.mockRejectedValue(new ApiError('Network error', 0, 'NETWORK_ERROR'))
    readDuringBlobMock.mockResolvedValue(new Blob(['extra'], { type: 'image/jpeg' }))

    renderHookHarness()

    fireEvent.click(screen.getByTestId('add-object'))
    fireEvent.click(screen.getByTestId('set-draft-identity'))
    await waitFor(() => expect(screen.getByTestId('detail-can-capture')).toHaveTextContent('yes'))

    fireEvent.click(screen.getByTestId('save-object-extra'))

    // Offline: the extra photo stays locally and is not uploaded yet (no error surfaced).
    await waitFor(() => expect(screen.getByTestId('detail-extra-sources')).toHaveTextContent('local'))
    await waitFor(() => expect(writeDuringBlobMock).toHaveBeenCalled())
    expect(uploadForemanMediaContentMock).not.toHaveBeenCalled()
    expect(screen.getByTestId('detail-sync-error')).toHaveTextContent('none')

    // Reconnect: the online event replays the buffered upload.
    upsertDuringObjectMock.mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    act(() => {
      window.dispatchEvent(new Event('online'))
    })

    await waitFor(() => expect(uploadForemanMediaContentMock).toHaveBeenCalled())
  })

  test('prefers a queued offline identity edit over the stale remote object so it is not clobbered', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    upsertDuringObjectMock.mockRejectedValue(new ApiError('Network error', 0, 'NETWORK_ERROR'))

    renderHookHarness()

    fireEvent.click(screen.getByTestId('select-remote-object'))
    expect(screen.getByTestId('detail-badge')).toHaveTextContent('none')

    fireEvent.click(screen.getByTestId('set-identity'))

    await waitFor(() => expect(upsertDuringObjectMock).toHaveBeenCalled())
    // The queued client-warehouse edit wins over the remote object that still reads non-warehouse.
    await waitFor(() => expect(screen.getByTestId('detail-badge')).toHaveTextContent('Magazyn klienta'))
    expect(screen.getByTestId('detail-sync-error')).toHaveTextContent('none')
  })

  test('saves a partial CRO snapshot with quantity and no photos', async () => {
    renderHookHarness()

    fireEvent.click(screen.getByTestId('set-cro-quantity'))

    await waitFor(() => expect(saveDuringCroGasMock).toHaveBeenCalledTimes(1))
    expect(saveDuringCroGasMock).toHaveBeenCalledWith(
      'order-1',
      {
        mode: 'measured',
        quantityKg: '7.5',
        nameplate: null,
        scaleWithCylinder: null,
      },
      expect.any(String),
    )
    expect(refreshWorkflowMock).toHaveBeenCalledWith({ force: true })
  })

  test('queues a CRO quantity captured offline and replays it with the same mutationId on reconnect', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    saveDuringCroGasMock.mockRejectedValue(new ApiError('Network error', 0, 'NETWORK_ERROR'))

    renderHookHarness()

    fireEvent.click(screen.getByTestId('set-cro-quantity'))

    // Offline: the measurement is parked as queued (not errored) with a stable mutationId.
    await waitFor(() => expect(saveDuringCroGasMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('cro-status')).toHaveTextContent('pending_measurement'))
    const parkedMutationId = saveDuringCroGasMock.mock.calls[0][2]
    expect(parkedMutationId).toEqual(expect.any(String))

    // Reconnect: replay the same mutationId so the backend de-duplicates.
    saveDuringCroGasMock.mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    act(() => {
      window.dispatchEvent(new Event('online'))
    })

    await waitFor(() => expect(saveDuringCroGasMock).toHaveBeenCalledTimes(2))
    expect(saveDuringCroGasMock.mock.calls[1][2]).toBe(parkedMutationId)
  })

  test('queues additional note locally when backend sync is unavailable', async () => {
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: false,
    })
    addForemanAdditionalNoteMock.mockRejectedValue(new ApiError('Network error', 0, 'NETWORK_ERROR'))

    renderHookHarness()

    fireEvent.click(screen.getByTestId('add-note'))

    await waitFor(() => expect(screen.getByTestId('notes')).toHaveTextContent('Uwaga z placu:queued'))
    expect(addForemanAdditionalNoteMock).toHaveBeenCalledWith(
      'order-1',
      {
        body: 'Uwaga z placu',
        mutationId: 'foreman-note-mock',
      },
    )
    expect(writeDuringSnapshotMock).toHaveBeenCalled()
  })

  test('retries a queued additional note and marks it synced', async () => {
    readDuringSnapshotMock.mockResolvedValue({
      ...createPersistedDuringSnapshot(),
      version: 2,
      notes: [
        {
          clientNoteId: 'foreman-note-mock',
          body: 'Do ponowienia',
          createdAt: '2026-04-14T09:00:00.000Z',
          mutationId: 'foreman-note-mock',
          syncState: 'error',
          syncError: 'Network error',
        },
      ],
    })

    renderHookHarness()

    await waitFor(() => expect(screen.getByTestId('notes')).toHaveTextContent('Do ponowienia:error'))

    fireEvent.click(screen.getByTestId('retry-note'))

    await waitFor(() => expect(addForemanAdditionalNoteMock).toHaveBeenCalledWith(
      'order-1',
      {
        body: 'Do ponowienia',
        mutationId: 'foreman-note-mock',
      },
    ))
    await waitFor(() => expect(screen.getByTestId('notes')).toHaveTextContent('Do ponowienia:synced'))
  })

  test('queues a remote object deletion offline as a hidden tombstone and replays it on reconnect', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    deleteDuringObjectMock.mockRejectedValue(new ApiError('Network error', 0, 'NETWORK_ERROR'))

    renderHookHarness()

    await waitFor(() => expect(screen.getByTestId('todo-labels')).toHaveTextContent('Agregat 1'))
    fireEvent.click(screen.getByTestId('select-remote-object'))
    fireEvent.click(screen.getByTestId('delete-object'))

    // Offline: the object is hidden (tombstone) and the delete is parked, no error surfaced.
    await waitFor(() => expect(deleteDuringObjectMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('todo-labels')).toHaveTextContent('none'))
    const parkedMutationId = deleteDuringObjectMock.mock.calls[0][2]
    expect(parkedMutationId).toEqual(expect.any(String))

    // Reconnect: replay the same mutationId so the backend de-duplicates.
    deleteDuringObjectMock.mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    act(() => {
      window.dispatchEvent(new Event('online'))
    })

    await waitFor(() => expect(deleteDuringObjectMock).toHaveBeenCalledTimes(2))
    expect(deleteDuringObjectMock.mock.calls[1][2]).toBe(parkedMutationId)
  })

  test('queues a remote object cancellation offline and replays it with the same mutationId on reconnect', async () => {
    cancelDuringObjectMock.mockRejectedValue(new ApiError('Network error', 0, 'NETWORK_ERROR'))
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })

    renderHookHarness()

    fireEvent.click(screen.getByTestId('select-remote-object'))
    fireEvent.click(screen.getByTestId('cancel-object'))

    await waitFor(() => expect(cancelDuringObjectMock).toHaveBeenCalledTimes(1))
    expect(screen.getByTestId('detail-sync-error')).toHaveTextContent('none')
    const parkedMutationId = cancelDuringObjectMock.mock.calls[0][3]
    expect(parkedMutationId).toEqual(expect.any(String))

    cancelDuringObjectMock.mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    act(() => {
      window.dispatchEvent(new Event('online'))
    })

    await waitFor(() => expect(cancelDuringObjectMock).toHaveBeenCalledTimes(2))
    expect(cancelDuringObjectMock.mock.calls[1][3]).toBe(parkedMutationId)
  })

  test('completes K2 with the payload built from merged remote and local data', async () => {
    renderHookHarness()

    fireEvent.click(screen.getByTestId('complete-step'))

    await waitFor(() => expect(completeDuringWorkflowMock).toHaveBeenCalledTimes(1))
    expect(completeDuringWorkflowMock).toHaveBeenCalledWith(
      'order-1',
      {
        objects: [
          {
            objectId: 'object-predefined-1',
            front: { clientPhotoId: null, mediaId: null },
            left: { clientPhotoId: null, mediaId: null },
            right: { clientPhotoId: null, mediaId: null },
            back: { clientPhotoId: null, mediaId: null },
            extraPhotos: [],
            isMissingOnStore: false,
          },
        ],
        croGas: {
          mode: 'measured',
          quantityKg: '',
          nameplate: null,
          scaleWithCylinder: null,
        },
      },
    )
  })

  test('blocks finishing the dismantling while offline instead of queuing the final submit', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })

    renderHookHarness()

    fireEvent.click(screen.getByTestId('complete-step'))

    // Finalisation must not be queued offline — no backend call is made.
    await waitFor(() => expect(screen.getByTestId('complete-step')).toBeInTheDocument())
    expect(completeDuringWorkflowMock).not.toHaveBeenCalled()
  })

  test('reverts a remote object identity to backend state when client warehouse save fails with 4xx', async () => {
    upsertDuringObjectMock.mockRejectedValueOnce(
      new ApiError('Required GUID for client warehouse object.', 400, 'VALIDATION_REQUIRED_FIELD'),
    )

    renderHookHarness()

    fireEvent.click(screen.getByTestId('select-remote-object'))
    expect(screen.getByTestId('detail-badge')).toHaveTextContent('none')

    fireEvent.click(screen.getByTestId('set-identity'))

    await waitFor(() => expect(upsertDuringObjectMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('detail-badge')).toHaveTextContent('none'))
    expect(screen.getByTestId('detail-sync-error')).toHaveTextContent('Required GUID for client warehouse object.')
  })

  test('keeps a remote specialist-created object not deletable after local identity edits', async () => {
    renderHookHarness()

    fireEvent.click(screen.getByTestId('select-remote-object'))
    expect(screen.getByTestId('detail-can-delete')).toHaveTextContent('no')

    fireEvent.click(screen.getByTestId('set-draft-identity'))

    await waitFor(() => expect(screen.getByTestId('detail-badge')).toHaveTextContent('Magazyn klienta'))
    expect(screen.getByTestId('detail-can-delete')).toHaveTextContent('no')
    expect(upsertDuringObjectMock).not.toHaveBeenCalled()
  })

  test('sends remote object deletion through backend even when a stale draft is marked local-only', async () => {
    readDuringSnapshotMock.mockResolvedValue(createPersistedStaleRemoteObjectSnapshot())
    deleteDuringObjectMock.mockRejectedValueOnce(new ApiError('Only foreman-created objects can be deleted.', 409, 'OBJECT_NOT_DELETABLE'))

    renderHookHarness()

    fireEvent.click(screen.getByTestId('select-remote-object'))
    await waitFor(() => expect(screen.getByTestId('detail-can-capture')).toHaveTextContent('no'))

    fireEvent.click(screen.getByTestId('delete-object'))

    await waitFor(() => expect(deleteDuringObjectMock).toHaveBeenCalledWith('order-1', 'object-predefined-1', expect.any(String)))
    expect(screen.getByTestId('detail-name')).toHaveTextContent('Agregat 1')
  })
})
