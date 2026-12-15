import React from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { prunePhotoEvidenceRuntimeRegistry } from './photoEvidence/photoEvidenceRuntime'
import { useTaskWorkflow } from './useTaskWorkflow'
import type { OrdersRealtimeEvent } from '../ordersRealtime'
import type { StartWorkPhotoEntry, StartWorkSessionSnapshotV2 } from './workflowTypes'

const getForemanWorkflowMock = vi.fn()
const startBeforeWorkflowMock = vi.fn()
const initBeforeMediaMock = vi.fn()
const uploadForemanMediaContentMock = vi.fn()
const completeBeforeMediaMock = vi.fn()
const completeBeforeMediaReplacementMock = vi.fn()
const submitBeforeWorkflowMock = vi.fn()
const updateBeforeMediaTagsMock = vi.fn()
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

let persistedSnapshots = new Map<string, StartWorkSessionSnapshotV2>()
let persistedBlobs = new Map<string, Blob>()

function getSnapshotKey(scopeKey: string): string {
  return scopeKey
}

function getBlobKey(scopeKey: string, blobKey: string): string {
  return `${scopeKey}:${blobKey}`
}

function getBeforeScopeKey(orderId: string): string {
  return `worker-1::tenant-1::${encodeURIComponent(orderId)}`
}

function setPersistedSnapshot(snapshot: StartWorkSessionSnapshotV2 | null, orderId: string = 'order-1') {
  const key = getSnapshotKey(getBeforeScopeKey(orderId))
  if (snapshot) {
    persistedSnapshots.set(key, snapshot)
    return
  }

  persistedSnapshots.delete(key)
}

function setPersistedBlob(blobKey: string, blob: Blob, orderId: string = 'order-1') {
  persistedBlobs.set(getBlobKey(getBeforeScopeKey(orderId), blobKey), blob)
}

vi.mock('../../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    language: 'pl' as const,
    setLanguage: vi.fn(),
    t: (key: string) => ({
      'workflow.startWork.presentation.waiting.label': 'Oczekiwanie na akceptację',
      'workflow.startWork.presentation.waiting.helper': 'Zdjęcia wysłane. Damy znać, gdy będzie można iść dalej.',
      'workflow.startWork.presentation.sync.submitError': 'Nie udało się wysłać zdjęć',
    }[key] ?? key),
    tx: (key: string, params: Record<string, string | number>) => `${key}:${JSON.stringify(params)}`,
    formatDate: (value: Date | string | number) => String(value),
  }),
}))

vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    status: 'authenticated',
    sessionTrust: 'verified',
    session: {      accountId: 'worker-1',
      tenantAccountId: 'tenant-1',
      accountKind: 'OrdersActor',
      role: 'Contractor',
      ordersRole: 'Pracownik',
      companyName: 'Acme',
    },
    handleConfirmedSessionLoss: handleConfirmedSessionLossMock,
  }),
}))

vi.mock('../PwaTasksRuntimeContext', () => ({
  usePwaTasksRuntime: () => ({
    lastSuccessfulSyncAt: '2026-04-10T10:00:00.000Z',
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

vi.mock('./workflowApi', () => ({
  completeBeforeMedia: (...args: unknown[]) => completeBeforeMediaMock(...args),
  completeBeforeMediaReplacement: (...args: unknown[]) => completeBeforeMediaReplacementMock(...args),
  completeForemanMediaReplacement: (...args: unknown[]) => completeBeforeMediaReplacementMock(...args),
  completeForemanMediaUpload: (...args: unknown[]) => completeBeforeMediaMock(...args),
  getForemanWorkflow: (...args: unknown[]) => getForemanWorkflowMock(...args),
  initBeforeMedia: (...args: unknown[]) => initBeforeMediaMock(...args),
  initForemanMedia: (...args: unknown[]) => initBeforeMediaMock(...args),
  startBeforeWorkflow: (...args: unknown[]) => startBeforeWorkflowMock(...args),
  submitAfterWorkflow: vi.fn(),
  submitBeforeWorkflow: (...args: unknown[]) => submitBeforeWorkflowMock(...args),
  updateBeforeMediaTags: (...args: unknown[]) => updateBeforeMediaTagsMock(...args),
  updateForemanMediaTags: (...args: unknown[]) => updateBeforeMediaTagsMock(...args),
  uploadForemanMediaContent: (...args: unknown[]) => uploadForemanMediaContentMock(...args),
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

type WorkflowOptions = {
  orderId?: string
  started?: boolean
  remotePhotos?: Array<{
    mediaId: string
    clientMediaId: string
    tagKind?: string | null
    tagValue?: string | null
  }>
}

function createWorkflow(options: WorkflowOptions = {}) {
  const orderId = options.orderId ?? 'order-1'
  const remotePhotos = (options.remotePhotos ?? []).map((photo) => ({
    mediaId: photo.mediaId,
    clientMediaId: photo.clientMediaId,
    tagKind: photo.tagKind ?? 'preset',
    tagValue: photo.tagValue ?? 'stan-ogolny',
    additionalTags: [],
    previewUrl: null,
    contentType: 'image/jpeg',
    completedAt: '2026-04-10T10:00:00.000Z',
  }))

  return {
    orderId,
    foremanWorkflowStatus: 'PRZED_W_REALIZACJI',
    stepStatuses: {
      before: 'current',
      during: 'blocked',
      after: 'blocked',
    },
    workflowProgress: {
      version: 1,
      currentStep: 'before',
      steps: [
        { stepId: 'before', status: 'current', canOpen: true, availableActions: [] },
        { stepId: 'during', status: 'blocked', canOpen: false, availableActions: [] },
        { stepId: 'after', status: 'blocked', canOpen: false, availableActions: [] },
      ],
      availableActions: [],
    },
    beforeApproval: {
      state: 'not_requested' as const,
      submittedAt: null,
      approvedByRole: null,
      approvedAt: null,
    },
    latestBeforeAttempt: null,
    beforeDraft: options.started === false
      ? null
      : {
          attemptNumber: 1,
          status: 'initial_draft' as const,
          baseAttemptNumber: null,
          photos: remotePhotos,
        },
  }
}

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((nextResolve, nextReject) => {
    resolve = nextResolve
    reject = nextReject
  })

  return { promise, resolve, reject }
}

function createIntent(mutationId: string, status: 'queued' | 'syncing' | 'error' = 'queued') {
  return {
    status,
    mutationId,
    lastError: status === 'error' ? 'Błąd synchronizacji' : null,
  }
}

function createEntry(overrides: Partial<StartWorkPhotoEntry> = {}): StartWorkPhotoEntry {
  return {
    entryId: 'slot:worksite',
    kind: 'required',
    slotId: 'worksite',
    clientMediaId: 'start-work-worksite-local-1',
    remoteMediaId: null,
    replaceTargetMediaId: null,
    blobKey: 'blob-worksite-1',
    tags: {
      mainTag: { kind: 'preset', value: 'stan-ogolny' },
      additionalTags: [],
    },
    syncAction: 'create',
    syncState: 'local_ready',
    entryRevision: 1,
    lastError: null,
    ...overrides,
  }
}

function createSession(
  entries: StartWorkPhotoEntry[],
  overrides: Partial<StartWorkSessionSnapshotV2> = {},
): StartWorkSessionSnapshotV2 {
  return {
    version: 2,
    startIntent: null,
    submitIntent: null,
    entries,
    editor: null,
    sessionVersion: 0,
    ...overrides,
  }
}

function HookHarness({ orderId = 'order-1' }: { orderId?: string }) {
  const {
    session,
    startWork,
    isSnapshotRestorePending,
    saveStartWorkEditorDraft,
    queueSubmit,
    retryFailedSubmit,
    retryFailedPhotoSync,
    retryEntry,
  } = useTaskWorkflow(orderId)

  const worksiteEntry = session.entries.find((entry) => entry.entryId === 'slot:worksite') ?? null
  const worksitePhoto = startWork.requiredSlots.find((slot) => slot.slotId === 'worksite')?.photo ?? null

  return (
    <>
      <div data-testid="editor-target">{session.editor ? `${session.editor.targetType}:${session.editor.targetId}:${session.editor.phase}` : 'none'}</div>
      <div data-testid="restore-state">{isSnapshotRestorePending ? 'pending' : 'ready'}</div>
      <div data-testid="worksite-photo-media-id">{worksitePhoto?.mediaId ?? 'none'}</div>
      <div data-testid="slot-blob-key">{startWork.requiredSlots.find((slot) => slot.slotId === 'worksite')?.photo?.blobKey ?? 'none'}</div>
      <div data-testid="worksite-sync-state">{worksiteEntry?.syncState ?? 'none'}</div>
      <div data-testid="worksite-sync-action">{worksiteEntry?.syncAction ?? 'none'}</div>
      <div data-testid="worksite-client-media-id">{worksiteEntry?.clientMediaId ?? 'none'}</div>
      <div data-testid="start-intent-status">{session.startIntent?.status ?? 'none'}</div>
      <div data-testid="submit-intent-status">{session.submitIntent?.status ?? 'none'}</div>
      <div data-testid="can-submit">{startWork.canSubmit ? 'yes' : 'no'}</div>
      <button
        type="button"
        data-testid="save-first-file"
        onClick={() => void saveStartWorkEditorDraft({
          target: { targetType: 'slot', targetId: 'worksite' },
          file: new File(['first'], 'first.jpg', { type: 'image/jpeg' }),
          tags: {
            mainTag: { kind: 'preset', value: 'stan-ogolny' },
            additionalTags: [],
          },
        })}
      >
        Save first
      </button>
      <button
        type="button"
        data-testid="save-second-file"
        onClick={() => void saveStartWorkEditorDraft({
          target: { targetType: 'slot', targetId: 'worksite' },
          file: new File(['second'], 'second.jpg', { type: 'image/jpeg' }),
          tags: {
            mainTag: { kind: 'preset', value: 'stan-ogolny' },
            additionalTags: [],
          },
        })}
      >
        Save second
      </button>
      <button
        type="button"
        data-testid="save-tags"
        onClick={() => void saveStartWorkEditorDraft({
          target: { targetType: 'slot', targetId: 'worksite' },
          file: null,
          tags: {
          mainTag: { kind: 'preset', value: 'punkt-demontazu' },
          additionalTags: [{ kind: 'custom', value: 'ryzyko' }],
          },
        })}
      >
        Save tags
      </button>
      <button type="button" data-testid="queue-submit" onClick={() => void queueSubmit()}>
        Queue submit
      </button>
      <button type="button" data-testid="retry-photo-sync" onClick={() => void retryFailedPhotoSync()}>
        Retry photo
      </button>
      <button type="button" data-testid="retry-submit" onClick={() => void retryFailedSubmit()}>
        Retry submit
      </button>
      <button type="button" data-testid="retry-worksite-entry" onClick={() => void retryEntry('slot:worksite')}>
        Retry entry
      </button>
    </>
  )
}

function DualHookHarness({ orderId = 'order-1' }: { orderId?: string }) {
  return (
    <>
      <section data-testid="consumer-a">
        <HookHarness orderId={orderId} />
      </section>
      <section data-testid="consumer-b">
        <HookHarness orderId={orderId} />
      </section>
    </>
  )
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

describe('useTaskWorkflow', () => {
  beforeEach(() => {
    persistedSnapshots = new Map<string, StartWorkSessionSnapshotV2>()
    persistedBlobs = new Map<string, Blob>()
    orderRealtimeSubscribers.clear()
    realtimeStatus = 'connected'
    realtimeReconnectVersion = 0

    getForemanWorkflowMock.mockResolvedValue(createWorkflow())
    startBeforeWorkflowMock.mockResolvedValue(undefined)
    initBeforeMediaMock.mockResolvedValue({ mediaId: 'media-new-1' })
    uploadForemanMediaContentMock.mockResolvedValue(undefined)
    completeBeforeMediaMock.mockResolvedValue(undefined)
    completeBeforeMediaReplacementMock.mockResolvedValue(undefined)
    submitBeforeWorkflowMock.mockResolvedValue(undefined)
    updateBeforeMediaTagsMock.mockResolvedValue(undefined)
    readSnapshotMock.mockImplementation(async (scopeKey) => (
      persistedSnapshots.get(getSnapshotKey(scopeKey as string)) ?? null
    ))
    writeSnapshotMock.mockImplementation(async (scopeKey, snapshot) => {
      persistedSnapshots.set(getSnapshotKey(scopeKey as string), snapshot as StartWorkSessionSnapshotV2)
    })
    deleteSnapshotMock.mockImplementation(async (scopeKey) => {
      persistedSnapshots.delete(getSnapshotKey(scopeKey as string))
    })
    readBlobMock.mockImplementation(async (scopeKey, blobKey) => (
      persistedBlobs.get(getBlobKey(scopeKey as string, blobKey as string)) ?? null
    ))
    writeBlobMock.mockImplementation(async (scopeKey, blobKey, blob) => {
      persistedBlobs.set(getBlobKey(scopeKey as string, blobKey as string), blob as Blob)
    })
    deleteBlobMock.mockImplementation(async (scopeKey, blobKey) => {
      persistedBlobs.delete(getBlobKey(scopeKey as string, blobKey as string))
    })
    deleteScopeBlobsMock.mockResolvedValue(undefined)
  })

  afterEach(() => {
    prunePhotoEvidenceRuntimeRegistry(null)
    vi.clearAllMocks()
  })

  test('does not let a delayed snapshot restore overwrite a newer confirmed draft command', async () => {
    const deferredSnapshot = createDeferred<StartWorkSessionSnapshotV2 | null>()
    readSnapshotMock.mockReturnValueOnce(deferredSnapshot.promise)

    render(<HookHarness />)

    fireEvent.click(screen.getByTestId('save-first-file'))
    await waitFor(() => expect(screen.getByTestId('slot-blob-key')).not.toHaveTextContent('none'))

    deferredSnapshot.resolve(null)

    await waitFor(() => expect(screen.getByTestId('restore-state')).toHaveTextContent('ready'))
    expect(screen.getByTestId('slot-blob-key')).not.toHaveTextContent('none')
    expect(screen.getByTestId('editor-target')).toHaveTextContent('none')
  })

  test('does not let a delayed file write overwrite a newer file already attached to the same entry', async () => {
    const firstWrite = createDeferred<void>()
    writeBlobMock
      .mockReturnValueOnce(firstWrite.promise)
      .mockImplementationOnce(async (scopeKey, blobKey, blob) => {
        persistedBlobs.set(getBlobKey(scopeKey as string, blobKey as string), blob as Blob)
      })

    render(<HookHarness />)

    fireEvent.click(screen.getByTestId('save-first-file'))
    fireEvent.click(screen.getByTestId('save-second-file'))

    await waitFor(() => expect(screen.getByTestId('slot-blob-key')).not.toHaveTextContent('none'))
    const currentBlobKey = screen.getByTestId('slot-blob-key').textContent

    firstWrite.resolve()

    await waitFor(() => expect(screen.getByTestId('slot-blob-key').textContent).toBe(currentBlobKey))
  })

  test('restored legacy slot editor is cleared instead of resumed after route remount', async () => {
    setPersistedSnapshot(createSession([], {
      editor: {
        targetType: 'slot',
        targetId: 'worksite',
        phase: 'capture',
      },
    }))

    render(<HookHarness />)

    await waitFor(() => expect(screen.getByTestId('restore-state')).toHaveTextContent('ready'))
    expect(screen.getByTestId('editor-target')).toHaveTextContent('none')
    await waitFor(() => expect(persistedSnapshots.has(getSnapshotKey('order-1'))).toBe(false))
  })

  test('keeps local session rerenders alive in React StrictMode', async () => {
    render(
      <React.StrictMode>
        <HookHarness />
      </React.StrictMode>,
    )

    fireEvent.click(screen.getByTestId('save-first-file'))

    await waitFor(() => expect(screen.getByTestId('slot-blob-key')).not.toHaveTextContent('none'))
  })

  test('refreshes the active workflow directly when an order realtime workflow event arrives', async () => {
    realtimeStatus = 'connecting'
    render(<HookHarness />)

    await waitFor(() => expect(getForemanWorkflowMock).toHaveBeenCalledTimes(1))

    await emitWorkflowRealtimeEvent('order-1')

    await waitFor(() => expect(getForemanWorkflowMock).toHaveBeenCalledTimes(2))
    expect(getForemanWorkflowMock.mock.calls[1][0]).toBe('order-1')
  })

  test('refreshes the active workflow when realtime reconnects while the screen stays open', async () => {
    realtimeStatus = 'connecting'
    const view = render(<HookHarness />)

    await waitFor(() => expect(getForemanWorkflowMock).toHaveBeenCalledTimes(1))

    realtimeStatus = 'connected'
    realtimeReconnectVersion = 1
    view.rerender(<HookHarness />)

    await waitFor(() => expect(getForemanWorkflowMock).toHaveBeenCalledTimes(2))
    expect(getForemanWorkflowMock.mock.calls[1][0]).toBe('order-1')
  })

  test('refreshes the active workflow when realtime enters error while the screen stays open', async () => {
    realtimeStatus = 'connecting'
    const view = render(<HookHarness />)

    await waitFor(() => expect(getForemanWorkflowMock).toHaveBeenCalledTimes(1))

    realtimeStatus = 'error'
    realtimeReconnectVersion = 1
    view.rerender(<HookHarness />)

    await waitFor(() => expect(getForemanWorkflowMock).toHaveBeenCalledTimes(2))
    expect(getForemanWorkflowMock.mock.calls[1][0]).toBe('order-1')
  })

  test('syncs start intent before photo queue and submits only after all required slots are synced', async () => {
    setPersistedSnapshot(createSession(
      [
        createEntry({
          entryId: 'slot:worksite',
          slotId: 'worksite',
          clientMediaId: 'start-work-worksite-local-1',
          blobKey: 'blob-worksite-1',
        }),
        createEntry({
          entryId: 'slot:main-element',
          slotId: 'main-element',
          clientMediaId: 'start-work-main-element-local-1',
          blobKey: 'blob-main-element-1',
        }),
        createEntry({
          entryId: 'slot:surroundings',
          slotId: 'surroundings',
          clientMediaId: 'start-work-surroundings-local-1',
          blobKey: 'blob-surroundings-1',
        }),
      ],
      {
        startIntent: createIntent('before-start-seq'),
        submitIntent: createIntent('before-submit-seq'),
      },
    ))
    setPersistedBlob('blob-worksite-1', new Blob(['worksite'], { type: 'image/jpeg' }))
    setPersistedBlob('blob-main-element-1', new Blob(['main'], { type: 'image/jpeg' }))
    setPersistedBlob('blob-surroundings-1', new Blob(['surroundings'], { type: 'image/jpeg' }))
    getForemanWorkflowMock.mockResolvedValue(createWorkflow({ started: false }))
    initBeforeMediaMock
      .mockResolvedValueOnce({ mediaId: 'media-new-1' })
      .mockResolvedValueOnce({ mediaId: 'media-new-2' })
      .mockResolvedValueOnce({ mediaId: 'media-new-3' })

    render(<HookHarness />)

    await waitFor(() => expect(startBeforeWorkflowMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(completeBeforeMediaMock).toHaveBeenCalledTimes(3))
    await waitFor(() => expect(submitBeforeWorkflowMock).toHaveBeenCalledTimes(1))

    expect(startBeforeWorkflowMock.mock.invocationCallOrder[0]).toBeLessThan(initBeforeMediaMock.mock.invocationCallOrder[0])
    expect(submitBeforeWorkflowMock.mock.invocationCallOrder[0]).toBeGreaterThan(
      completeBeforeMediaMock.mock.invocationCallOrder[completeBeforeMediaMock.mock.invocationCallOrder.length - 1],
    )
  })

  test('replaces a synced required photo through complete-replacement without falling back to normal complete', async () => {
    getForemanWorkflowMock.mockResolvedValue(createWorkflow({
      started: true,
      remotePhotos: [{
        mediaId: 'media-old-1',
        clientMediaId: 'start-work-worksite-seeded',
      }],
    }))
    initBeforeMediaMock.mockResolvedValue({ mediaId: 'media-new-1' })

    render(<HookHarness />)

    await waitFor(() => expect(screen.getByTestId('worksite-photo-media-id')).not.toHaveTextContent('none'))
    fireEvent.click(screen.getByTestId('save-first-file'))
    await waitFor(() => expect(screen.getByTestId('slot-blob-key')).not.toHaveTextContent('none'))

    await waitFor(() => expect(completeBeforeMediaReplacementMock).toHaveBeenCalledTimes(1))
    expect(completeBeforeMediaMock).not.toHaveBeenCalled()
    expect(screen.getByTestId('worksite-sync-state')).toHaveTextContent('synced')
  })

  test('keeps one replacement sync worker per scope when the hook remounts during an in-flight replace', async () => {
    const deferredReplacement = createDeferred<void>()
    getForemanWorkflowMock.mockResolvedValue(createWorkflow({
      started: true,
      remotePhotos: [{
        mediaId: 'media-old-1',
        clientMediaId: 'start-work-worksite-seeded',
      }],
    }))
    initBeforeMediaMock.mockResolvedValue({ mediaId: 'media-new-1' })
    completeBeforeMediaReplacementMock
      .mockReturnValueOnce(deferredReplacement.promise)
      .mockResolvedValueOnce(undefined)

    const firstRender = render(<HookHarness />)

    await waitFor(() => expect(screen.getByTestId('worksite-photo-media-id')).not.toHaveTextContent('none'))
    fireEvent.click(screen.getByTestId('save-first-file'))
    await waitFor(() => expect(screen.getByTestId('slot-blob-key')).not.toHaveTextContent('none'))

    await waitFor(() => expect(completeBeforeMediaReplacementMock).toHaveBeenCalledTimes(1))

    firstRender.unmount()

    render(<DualHookHarness />)

    const consumerA = within(screen.getByTestId('consumer-a'))
    const consumerB = within(screen.getByTestId('consumer-b'))

    await waitFor(() => expect(consumerA.getByTestId('restore-state')).toHaveTextContent('ready'))
    await waitFor(() => expect(consumerB.getByTestId('restore-state')).toHaveTextContent('ready'))

    deferredReplacement.resolve()

    await waitFor(() => expect(consumerA.getByTestId('worksite-sync-state')).toHaveTextContent('synced'))
    await waitFor(() => expect(consumerB.getByTestId('worksite-sync-state')).toHaveTextContent('synced'))
    expect(completeBeforeMediaReplacementMock).toHaveBeenCalledTimes(1)
    expect(completeBeforeMediaMock).not.toHaveBeenCalled()
  })

  test('retags a synced required photo through update-tags only', async () => {
    getForemanWorkflowMock.mockResolvedValue(createWorkflow({
      started: true,
      remotePhotos: [{
        mediaId: 'media-old-1',
        clientMediaId: 'start-work-worksite-seeded',
      }],
    }))

    render(<HookHarness />)

    await waitFor(() => expect(screen.getByTestId('worksite-photo-media-id')).not.toHaveTextContent('none'))
    fireEvent.click(screen.getByTestId('save-tags'))

    await waitFor(() => expect(updateBeforeMediaTagsMock).toHaveBeenCalledTimes(1))
    expect(initBeforeMediaMock).not.toHaveBeenCalled()
    expect(uploadForemanMediaContentMock).not.toHaveBeenCalled()
    expect(completeBeforeMediaMock).not.toHaveBeenCalled()
    expect(completeBeforeMediaReplacementMock).not.toHaveBeenCalled()
  })

  test('does not let a stale replacement completion for revision N overwrite revision N+1', async () => {
    const firstReplacement = createDeferred<void>()
    getForemanWorkflowMock.mockResolvedValue(createWorkflow({
      started: true,
      remotePhotos: [{
        mediaId: 'media-old-1',
        clientMediaId: 'start-work-worksite-seeded',
      }],
    }))
    initBeforeMediaMock
      .mockResolvedValueOnce({ mediaId: 'media-new-1' })
      .mockResolvedValueOnce({ mediaId: 'media-new-2' })
    completeBeforeMediaReplacementMock
      .mockReturnValueOnce(firstReplacement.promise)
      .mockResolvedValueOnce(undefined)

    render(<HookHarness />)

    await waitFor(() => expect(screen.getByTestId('worksite-photo-media-id')).not.toHaveTextContent('none'))
    fireEvent.click(screen.getByTestId('save-first-file'))
    await waitFor(() => expect(screen.getByTestId('slot-blob-key')).not.toHaveTextContent('none'))

    await waitFor(() => expect(completeBeforeMediaReplacementMock).toHaveBeenCalledTimes(1))

    const previousBlobKey = screen.getByTestId('slot-blob-key').textContent
    fireEvent.click(screen.getByTestId('save-second-file'))
    await waitFor(() => expect(screen.getByTestId('slot-blob-key').textContent).not.toBe(previousBlobKey))

    const latestClientMediaId = screen.getByTestId('worksite-client-media-id').textContent

    firstReplacement.resolve()

    await waitFor(() => expect(completeBeforeMediaReplacementMock).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.getByTestId('worksite-sync-state')).toHaveTextContent('synced'))
    expect(screen.getByTestId('worksite-client-media-id').textContent).toBe(latestClientMediaId)
    expect(completeBeforeMediaMock).not.toHaveBeenCalled()
  })

  test('discard stale sync results when the hook scope changes to another order', async () => {
    const deferredReplacement = createDeferred<void>()
    getForemanWorkflowMock.mockImplementation(async (orderId: string) => (
      orderId === 'order-1'
        ? createWorkflow({
            orderId,
            started: true,
            remotePhotos: [{ mediaId: 'media-old-1', clientMediaId: 'start-work-worksite-seeded' }],
          })
        : createWorkflow({ orderId, started: true, remotePhotos: [] })
    ))
    completeBeforeMediaReplacementMock.mockReturnValueOnce(deferredReplacement.promise)

    const view = render(<HookHarness orderId="order-1" />)

    await waitFor(() => expect(screen.getByTestId('worksite-photo-media-id')).not.toHaveTextContent('none'))
    fireEvent.click(screen.getByTestId('save-first-file'))
    await waitFor(() => expect(screen.getByTestId('slot-blob-key')).not.toHaveTextContent('none'))

    await waitFor(() => expect(completeBeforeMediaReplacementMock).toHaveBeenCalledTimes(1))

    view.rerender(<HookHarness orderId="order-2" />)
    await waitFor(() => expect(screen.getByTestId('slot-blob-key')).toHaveTextContent('none'))

    deferredReplacement.resolve()

    await waitFor(() => expect(screen.getByTestId('slot-blob-key')).toHaveTextContent('none'))
    expect(screen.getByTestId('worksite-sync-state')).toHaveTextContent('none')
  })

  test('retries photo sync errors and requeues failed entries', async () => {
    setPersistedSnapshot(createSession([
      createEntry({
        syncState: 'error',
        syncAction: 'create',
        blobKey: 'blob-worksite-1',
        lastError: 'Nie udało się wysłać zdjęcia. Spróbuj ponownie.',
      }),
    ]))
    setPersistedBlob('blob-worksite-1', new Blob(['worksite'], { type: 'image/jpeg' }))

    render(<HookHarness />)

    fireEvent.click(screen.getByTestId('retry-photo-sync'))

    await waitFor(() => expect(completeBeforeMediaMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('worksite-sync-state')).toHaveTextContent('synced'))
  })

  test('retries submit errors after all required entries are already synced', async () => {
    setPersistedSnapshot(createSession(
      [
        createEntry({
          entryId: 'slot:worksite',
          slotId: 'worksite',
          remoteMediaId: 'media-1',
          replaceTargetMediaId: null,
          blobKey: null,
          syncAction: null,
          syncState: 'synced',
        }),
        createEntry({
          entryId: 'slot:main-element',
          slotId: 'main-element',
          clientMediaId: 'start-work-main-element-local-1',
          remoteMediaId: 'media-2',
          replaceTargetMediaId: null,
          blobKey: null,
          syncAction: null,
          syncState: 'synced',
        }),
        createEntry({
          entryId: 'slot:surroundings',
          slotId: 'surroundings',
          clientMediaId: 'start-work-surroundings-local-1',
          remoteMediaId: 'media-3',
          replaceTargetMediaId: null,
          blobKey: null,
          syncAction: null,
          syncState: 'synced',
        }),
      ],
      {
        submitIntent: createIntent('before-submit-retry', 'error'),
      },
    ))

    render(<HookHarness />)

    fireEvent.click(screen.getByTestId('retry-submit'))

    await waitFor(() => expect(submitBeforeWorkflowMock).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByTestId('submit-intent-status')).toHaveTextContent('none'))
  })

  test('moves a missing local blob to error state and keeps submit blocked', async () => {
    setPersistedSnapshot(createSession(
      [
        createEntry({
          entryId: 'slot:worksite',
          slotId: 'worksite',
          clientMediaId: 'start-work-worksite-local-1',
          blobKey: 'blob-missing-1',
        }),
        createEntry({
          entryId: 'slot:main-element',
          slotId: 'main-element',
          clientMediaId: 'start-work-main-element-local-1',
          blobKey: 'blob-main-element-1',
        }),
        createEntry({
          entryId: 'slot:surroundings',
          slotId: 'surroundings',
          clientMediaId: 'start-work-surroundings-local-1',
          blobKey: 'blob-surroundings-1',
        }),
      ],
      {
        submitIntent: createIntent('before-submit-missing-blob'),
      },
    ))
    setPersistedBlob('blob-main-element-1', new Blob(['main'], { type: 'image/jpeg' }))
    setPersistedBlob('blob-surroundings-1', new Blob(['surroundings'], { type: 'image/jpeg' }))

    render(<HookHarness />)

    await waitFor(() => expect(screen.getByTestId('worksite-sync-state')).toHaveTextContent('error'))
    expect(screen.getByTestId('can-submit')).toHaveTextContent('no')
    expect(submitBeforeWorkflowMock).not.toHaveBeenCalled()
  })
})
