import { describe, expect, test } from 'vitest'
import { createEmptyStartWorkSessionSnapshotV2 } from './startWorkSession'
import { buildAfterWorkWorkflowVm } from './afterWorkflowModel'
import { buildStartWorkWorkflowVm, createTaskWorkflowPresentation } from './workflowPresentation'

function createWorkflow() {
  return {
    orderId: 'order-1',
    foremanWorkflowStatus: 'PRZED_W_REALIZACJI',
    stepStatuses: {
      before: 'current',
      during: 'blocked',
      after: 'blocked',
    },
    workflowProgress: {
      version: 1,
      currentStep: 'before' as const,
      steps: [
        { stepId: 'before' as const, status: 'current', canOpen: true, availableActions: [] },
        { stepId: 'during' as const, status: 'blocked', canOpen: false, availableActions: [] },
        { stepId: 'after' as const, status: 'blocked', canOpen: false, availableActions: [] },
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
    beforeDraft: {
      attemptNumber: 1,
      status: 'initial_draft' as const,
      baseAttemptNumber: null,
      photos: [],
    },
  }
}

function createReadyWorkflow() {
  return {
    ...createWorkflow(),
    beforeDraft: {
      attemptNumber: 1,
      status: 'initial_draft' as const,
      baseAttemptNumber: null,
      photos: [
        {
          mediaId: 'media-1',
          clientMediaId: 'start-work-worksite-seeded',
          tagKind: 'preset',
          tagValue: 'stan-ogolny',
          additionalTags: [],
          contentType: 'image/png',
          previewUrl: null,
          completedAt: '2026-04-10T10:15:00.000Z',
        },
        {
          mediaId: 'media-2',
          clientMediaId: 'start-work-main-element-seeded',
          tagKind: 'preset',
          tagValue: 'punkt-demontazu',
          additionalTags: [],
          contentType: 'image/png',
          previewUrl: null,
          completedAt: '2026-04-10T10:16:00.000Z',
        },
        {
          mediaId: 'media-3',
          clientMediaId: 'start-work-surroundings-seeded',
          tagKind: 'preset',
          tagValue: 'otoczenie',
          additionalTags: [],
          contentType: 'image/png',
          previewUrl: null,
          completedAt: '2026-04-10T10:17:00.000Z',
        },
      ],
    },
  }
}

function createPendingWorkflow() {
  const readyWorkflow = createReadyWorkflow()

  return {
    ...readyWorkflow,
    beforeApproval: {
      state: 'pending' as const,
      submittedAt: '2026-04-10T10:20:00.000Z',
      approvedByRole: null,
      approvedAt: null,
    },
    latestBeforeAttempt: {
      attemptNumber: 1,
      status: 'pending' as const,
      submittedAt: '2026-04-10T10:20:00.000Z',
      decidedAt: null,
      decidedByRole: null,
      decisionNote: null,
      photos: readyWorkflow.beforeDraft.photos,
    },
    beforeDraft: null,
  }
}

function createWorkflowWithProgress(
  currentStep: 'before' | 'during' | 'after' | 'done',
  stepStatuses: {
    before: string
    during: string
    after: string
  },
) {
  const workflow = createReadyWorkflow()

  return {
    ...workflow,
    workflowProgress: {
      version: workflow.workflowProgress.version + 1,
      currentStep,
      steps: [
        {
          stepId: 'before' as const,
          status: stepStatuses.before,
          canOpen: true,
          availableActions: [],
        },
        {
          stepId: 'during' as const,
          status: stepStatuses.during,
          canOpen: stepStatuses.before === 'done' || stepStatuses.during === 'done',
          availableActions: [],
        },
        {
          stepId: 'after' as const,
          status: stepStatuses.after,
          canOpen: stepStatuses.during === 'done' || ['submitted', 'done', 'in_progress', 'confirmed'].includes(stepStatuses.after),
          availableActions: [],
        },
      ],
      availableActions: [],
    },
  }
}

function createAfterWorkflow(
  afterStatus: 'in_progress' | 'submitted' | 'confirmed' = 'in_progress',
) {
  return {
    ...createWorkflowWithProgress('after', {
      before: 'done',
      during: 'done',
      after: afterStatus,
    }),
    afterPartnerConfirmation: {
      status: afterStatus === 'submitted' ? 'pending' as const : afterStatus === 'confirmed' ? 'confirmed' as const : 'not_sent' as const,
      sentAt: afterStatus === 'submitted' ? '2026-04-10T11:00:00.000Z' : null,
      confirmedAt: afterStatus === 'confirmed' ? '2026-04-10T11:10:00.000Z' : null,
      decisionNote: null,
      approvedByRole: afterStatus === 'confirmed' ? 'Koordynator' : null,
    },
    latestAfterAttempt: afterStatus === 'submitted' || afterStatus === 'confirmed'
      ? {
          attemptNumber: 1,
          status: afterStatus === 'submitted' ? 'pending' as const : 'approved' as const,
          submittedAt: '2026-04-10T11:00:00.000Z',
          decidedAt: afterStatus === 'confirmed' ? '2026-04-10T11:10:00.000Z' : null,
          decidedByRole: afterStatus === 'confirmed' ? 'Koordynator' : null,
          decisionNote: null,
          photos: [
            {
              mediaId: 'after-1',
              clientMediaId: 'after-room-after-demolition-seeded',
              tagKind: 'preset',
              tagValue: 'Lokal po demontażu',
              additionalTags: [],
              contentType: 'image/png',
              previewUrl: null,
              completedAt: '2026-04-10T10:40:00.000Z',
            },
            {
              mediaId: 'after-2',
              clientMediaId: 'after-work-area-after-seeded',
              tagKind: 'preset',
              tagValue: 'Miejsce po pracach',
              additionalTags: [],
              contentType: 'image/png',
              previewUrl: null,
              completedAt: '2026-04-10T10:41:00.000Z',
            },
          ],
        }
      : null,
    afterDraft: afterStatus === 'in_progress'
      ? {
          status: 'initial_draft' as const,
          baseAttemptNumber: null,
          photos: [],
        }
      : null,
    afterPhotos: afterStatus === 'in_progress' ? [] : [
      {
        mediaId: 'after-1',
        clientMediaId: 'after-room-after-demolition-seeded',
        tagKind: 'preset',
        tagValue: 'Lokal po demontażu',
        additionalTags: [],
        contentType: 'image/png',
        previewUrl: null,
        completedAt: '2026-04-10T10:40:00.000Z',
      },
      {
        mediaId: 'after-2',
        clientMediaId: 'after-work-area-after-seeded',
        tagKind: 'preset',
        tagValue: 'Miejsce po pracach',
        additionalTags: [],
        contentType: 'image/png',
        previewUrl: null,
        completedAt: '2026-04-10T10:41:00.000Z',
      },
    ],
  }
}

function createCompletedAfterWorkflow() {
  const workflow = createAfterWorkflow('confirmed')

  return {
    ...workflow,
    nextAction: 'ReturnToList',
    foremanCompletionState: 'done',
    workflowProgress: {
      ...workflow.workflowProgress,
      currentStep: 'done' as const,
    },
  }
}

function createCorrectionWorkflow() {
  return {
    ...createWorkflow(),
    beforeApproval: {
      state: 'rejected' as const,
      submittedAt: '2026-04-10T09:50:00.000Z',
      approvedByRole: null,
      approvedAt: null,
    },
    latestBeforeAttempt: {
      attemptNumber: 1,
      status: 'rejected' as const,
      submittedAt: '2026-04-10T09:50:00.000Z',
      decidedAt: '2026-04-10T10:00:00.000Z',
      decidedByRole: 'Koordynator',
      decisionNote: 'Dodaj wyraźne ujęcie punktu demontażu.',
      photos: [
        {
          mediaId: 'media-1',
          clientMediaId: 'start-work-worksite-seeded',
          tagKind: 'preset',
          tagValue: 'stan-ogolny',
          additionalTags: [],
          contentType: 'image/png',
          previewUrl: null,
          completedAt: '2026-04-10T10:15:00.000Z',
        },
        {
          mediaId: 'media-2',
          clientMediaId: 'start-work-main-element-seeded',
          tagKind: 'preset',
          tagValue: 'punkt-demontazu',
          additionalTags: [],
          contentType: 'image/png',
          previewUrl: null,
          completedAt: '2026-04-10T10:15:00.000Z',
        },
        {
          mediaId: 'media-3',
          clientMediaId: 'start-work-surroundings-seeded',
          tagKind: 'preset',
          tagValue: 'otoczenie',
          additionalTags: [],
          contentType: 'image/png',
          previewUrl: null,
          completedAt: '2026-04-10T10:15:00.000Z',
        },
      ],
    },
    beforeDraft: {
      attemptNumber: 2,
      status: 'rejected_resubmission' as const,
      baseAttemptNumber: 1,
      photos: [],
    },
  }
}

function createDuringWorkflow() {
  const readyWorkflow = createReadyWorkflow()

  return {
    ...readyWorkflow,
    beforeApproval: {
      state: 'approved' as const,
      submittedAt: '2026-04-10T10:20:00.000Z',
      approvedByRole: 'Koordynator',
      approvedAt: '2026-04-10T10:25:00.000Z',
    },
    latestBeforeAttempt: {
      attemptNumber: 1,
      status: 'approved' as const,
      submittedAt: '2026-04-10T10:20:00.000Z',
      decidedAt: '2026-04-10T10:25:00.000Z',
      decidedByRole: 'Koordynator',
      decisionNote: null,
      photos: readyWorkflow.beforeDraft.photos,
    },
    beforeDraft: null,
    workflowProgress: {
      version: 3,
      currentStep: 'during' as const,
      steps: [
        { stepId: 'before' as const, status: 'done', canOpen: true, availableActions: [] },
        { stepId: 'during' as const, status: 'in_progress', canOpen: true, availableActions: [] },
        { stepId: 'after' as const, status: 'blocked', canOpen: false, availableActions: [] },
      ],
      availableActions: [],
    },
  }
}

describe('workflowPresentation', () => {
  test('ignores a legacy open editor when resolving the next required CTA', () => {
    const startWork = buildStartWorkWorkflowVm('order-1', createWorkflow(), {
      localSnapshot: {
        ...createEmptyStartWorkSessionSnapshotV2(),
        editor: {
          targetType: 'slot',
          targetId: 'worksite',
          phase: 'review',
        },
      },
    })

    expect(startWork.primaryAction).toEqual({
      kind: 'open-next-required',
      label: 'Zrób zdjęcie: Miejsce pracy',
      slotId: 'worksite',
      enabled: true,
    })
    expect(startWork.requiredSlots.map((slot) => slot.status)).toEqual(['current', 'pending', 'pending'])
  })

  test.each([
    [0, 'worksite', 'Zrób zdjęcie: Miejsce pracy'],
    [1, 'main-element', 'Dalej: Główny element'],
    [2, 'surroundings', 'Dalej: Otoczenie / dojście'],
  ])('maps %i/3 required photos into the next required CTA', (doneCount, slotId, label) => {
    const localSnapshot = {
      ...createEmptyStartWorkSessionSnapshotV2(),
      entries: [
        ...(doneCount >= 1
          ? [{
              entryId: 'slot:worksite',
              kind: 'required' as const,
              slotId: 'worksite' as const,
              clientMediaId: 'start-work-worksite-local-1',
              remoteMediaId: 'media-worksite-1',
              replaceTargetMediaId: null,
              blobKey: null,
              tags: {
                mainTag: { kind: 'preset', value: 'stan-ogolny' },
                additionalTags: [],
              },
              syncAction: null,
              syncState: 'synced' as const,
              entryRevision: 1,
              lastError: null,
            }]
          : []),
        ...(doneCount >= 2
          ? [{
              entryId: 'slot:main-element',
              kind: 'required' as const,
              slotId: 'main-element' as const,
              clientMediaId: 'start-work-main-element-local-1',
              remoteMediaId: 'media-main-element-1',
              replaceTargetMediaId: null,
              blobKey: null,
              tags: {
                mainTag: { kind: 'preset', value: 'punkt-demontazu' },
                additionalTags: [],
              },
              syncAction: null,
              syncState: 'synced' as const,
              entryRevision: 1,
              lastError: null,
            }]
          : []),
      ],
    }

    const startWork = buildStartWorkWorkflowVm('order-1', createWorkflow(), {
      localSnapshot,
    })

    expect(startWork.primaryAction).toEqual({
      kind: 'open-next-required',
      label,
      slotId,
      enabled: true,
    })
  })

  test('maps 3/3 into submit as the only primary action', () => {
    const startWork = buildStartWorkWorkflowVm('order-1', createReadyWorkflow(), {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })

    expect(startWork.primaryAction).toEqual({
      kind: 'submit',
      label: 'Wyślij do zatwierdzenia',
      slotId: null,
      enabled: true,
    })
  })

  test('does not show a server-synced badge for server-backed Start prac draft photos', () => {
    const startWork = buildStartWorkWorkflowVm('order-1', createReadyWorkflow(), {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })
    const presentation = createTaskWorkflowPresentation('order-1', createReadyWorkflow(), {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })

    expect(startWork.requiredCompleted).toBe(3)
    expect(startWork.syncSummaryLabel).toBeNull()
    expect(startWork.syncSummaryTone).toBeNull()
    expect(presentation.syncStatusLabel).toBeNull()
    expect(presentation.syncStatusTone).toBeNull()
  })

  test('does not show a server-synced badge for server-backed after-work draft photos', () => {
    const workflow = {
      ...createAfterWorkflow(),
      afterDraft: {
        status: 'initial_draft' as const,
        baseAttemptNumber: null,
        photos: [
          {
            mediaId: 'after-1',
            clientMediaId: 'after-room-after-demolition-seeded',
            tagKind: 'preset',
            tagValue: 'Lokal po demontażu',
            additionalTags: [],
            contentType: 'image/png',
            previewUrl: null,
            completedAt: '2026-04-10T10:40:00.000Z',
          },
          {
            mediaId: 'after-2',
            clientMediaId: 'after-work-area-after-seeded',
            tagKind: 'preset',
            tagValue: 'Miejsce po pracach',
            additionalTags: [],
            contentType: 'image/png',
            previewUrl: null,
            completedAt: '2026-04-10T10:41:00.000Z',
          },
        ],
      },
    }
    const afterWork = buildAfterWorkWorkflowVm('order-1', workflow, {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })
    const presentation = createTaskWorkflowPresentation('order-1', workflow, {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })

    expect(afterWork.requiredCompleted).toBe(2)
    expect(afterWork.syncSummaryLabel).toBeNull()
    expect(afterWork.syncSummaryTone).toBeNull()
    expect(presentation.syncStatusLabel).toBeNull()
    expect(presentation.syncStatusTone).toBeNull()
  })

  test('preserves correction semantics on the task detail card', () => {
    const presentation = createTaskWorkflowPresentation('order-1', createCorrectionWorkflow(), {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })

    expect(presentation.statusLabel).toBe('W trakcie pracy')
    expect(presentation.helperText).toBe('Zdjęcia odrzucone. Popraw paczkę i wyślij ją ponownie.')
    expect(presentation.ctaLabel).toBe('Popraw')
    expect(presentation.stepHref).toBe('/tasks/order-1/workflow/start-work')
    expect(presentation.ctaHref).toBe('/tasks/order-1/workflow/start-work')
    expect(presentation.decisionNote).toBe('Dodaj wyraźne ujęcie punktu demontażu.')
  })

  test('blocks reopening Start prac while step 1 waits for approval', () => {
    const presentation = createTaskWorkflowPresentation('order-1', createPendingWorkflow(), {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })

    expect(presentation.statusLabel).toBe('Oczekiwanie na akceptację')
    expect(presentation.ctaLabel).toBe('Oczekiwanie na akceptację')
    expect(presentation.ctaDisabled).toBe(true)
  })

  test('maps the workflow card from workflowProgress when step 2 is active', () => {
    const presentation = createTaskWorkflowPresentation(
      'order-1',
      createWorkflowWithProgress('during', {
        before: 'done',
        during: 'in_progress',
        after: 'blocked',
      }),
      {
        localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
      },
    )

    expect(presentation.steps).toEqual([
      { id: 'k1', label: 'Start prac', status: 'done' },
      { id: 'k2', label: 'Demontaż', status: 'current' },
      { id: 'k3', label: 'Stan po demontażu', status: 'locked' },
    ])
  })

  test('maps the workflow card from workflowProgress when step 3 waits for confirmation', () => {
    const presentation = createTaskWorkflowPresentation(
      'order-1',
      createWorkflowWithProgress('after', {
        before: 'done',
        during: 'done',
        after: 'submitted',
      }),
      {
        localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
      },
    )

    expect(presentation.steps).toEqual([
      { id: 'k1', label: 'Start prac', status: 'done' },
      { id: 'k2', label: 'Demontaż', status: 'done' },
      { id: 'k3', label: 'Stan po demontażu', status: 'waiting' },
    ])
  })

  test('opens Stan po demontażu instead of falling back to Start prac when step 3 is active', () => {
    const presentation = createTaskWorkflowPresentation('order-1', createAfterWorkflow(), {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })

    expect(presentation.statusLabel).toBe('W trakcie pracy')
    expect(presentation.helperText).toBe('Zrób 2 zdjęcia lokalu po demontażu i wyślij je do akceptacji.')
    expect(presentation.ctaLabel).toBe('Zacznij')
    expect(presentation.stepHref).toBe('/tasks/order-1/workflow/after')
    expect(presentation.ctaHref).toBe('/tasks/order-1/workflow/after')
  })

  test('shows step 3 waiting state while after photos await approval', () => {
    const presentation = createTaskWorkflowPresentation('order-1', createAfterWorkflow('submitted'), {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })

    expect(presentation.statusLabel).toBe('Oczekiwanie na akceptację')
    expect(presentation.helperText).toBe('Zdjęcia po demontażu są wysłane. Oczekujemy na akceptację.')
    expect(presentation.ctaLabel).toBe('Oczekiwanie na akceptację')
    expect(presentation.ctaDisabled).toBe(true)
    expect(presentation.waiting).toBe(true)
    expect(presentation.progressLabel).toBe('2/2 zdjęcia gotowe')
  })

  test('keeps approved K3 readonly and exposes finalize as the primary action', () => {
    const afterWork = buildAfterWorkWorkflowVm('order-1', createAfterWorkflow('confirmed'), {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })
    const presentation = createTaskWorkflowPresentation('order-1', createAfterWorkflow('confirmed'), {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })

    expect(afterWork.state).toBe('approved')
    expect(afterWork.primaryAction).toEqual({
      kind: 'finalize',
      label: 'Zakończ zlecenie',
      slotId: null,
      enabled: true,
    })
    expect(presentation.statusLabel).toBe('W trakcie pracy')
    expect(presentation.stepHref).toBe('/tasks/order-1/workflow/after')
    expect(presentation.ctaHref).toBe('/tasks/order-1/workflow/after/finalize')
    expect(presentation.ctaLabel).toBe('Zakończ zlecenie')
  })

  test('maps backend done workflow into completed after-work state', () => {
    const afterWork = buildAfterWorkWorkflowVm('order-1', createCompletedAfterWorkflow(), {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })

    expect(afterWork.state).toBe('completed')
    expect(afterWork.canEdit).toBe(false)
    expect(afterWork.primaryAction).toEqual({
      kind: 'none',
      label: '',
      slotId: null,
      enabled: false,
    })
  })

  test('routes a completed workflow back to the task list instead of reopening step 3', () => {
    const presentation = createTaskWorkflowPresentation('order-1', createCompletedAfterWorkflow(), {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })

    expect(presentation.statusLabel).toBe('Zlecenie zakończone')
    expect(presentation.statusTone).toBe('done')
    expect(presentation.ctaLabel).toBe('Wróć do listy zadań')
    expect(presentation.ctaDisabled).toBe(false)
    expect(presentation.stepHref).toBe('/tasks')
    expect(presentation.ctaHref).toBe('/tasks')
    expect(presentation.steps).toEqual([
      { id: 'k1', label: 'Start prac', status: 'done' },
      { id: 'k2', label: 'Demontaż', status: 'done' },
      { id: 'k3', label: 'Stan po demontażu', status: 'done' },
    ])
  })

  test('builds step 3 photo VM with two required slots and rejection note', () => {
    const rejectedAfterWorkflow = {
      ...createAfterWorkflow(),
      afterPartnerConfirmation: {
        status: 'rejected' as const,
        sentAt: '2026-04-10T11:00:00.000Z',
        confirmedAt: '2026-04-10T11:05:00.000Z',
        decisionNote: 'Pokaż całe pomieszczenie po wyniesieniu sprzętu.',
        approvedByRole: null,
      },
      latestAfterAttempt: {
        attemptNumber: 1,
        status: 'rejected' as const,
        submittedAt: '2026-04-10T11:00:00.000Z',
        decidedAt: '2026-04-10T11:05:00.000Z',
        decidedByRole: 'Koordynator',
        decisionNote: 'Pokaż całe pomieszczenie po wyniesieniu sprzętu.',
        photos: [],
      },
    }
    const afterWork = buildAfterWorkWorkflowVm('order-1', rejectedAfterWorkflow, {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })
    const presentation = createTaskWorkflowPresentation('order-1', rejectedAfterWorkflow, {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })

    expect(afterWork.requiredSlots.map((slot) => slot.label)).toEqual(['Lokal po demontażu', 'Miejsce po pracach'])
    expect(afterWork.requiredCompleted).toBe(0)
    expect(afterWork.canSubmit).toBe(false)
    expect(afterWork.state).toBe('correction')
    expect(afterWork.lastDecisionNote).toBe('Pokaż całe pomieszczenie po wyniesieniu sprzętu.')
    expect(presentation.ctaLabel).toBe('Popraw')
    expect(presentation.stepHref).toBe('/tasks/order-1/workflow/after')
    expect(presentation.ctaHref).toBe('/tasks/order-1/workflow/after')
    expect(presentation.ctaHref).not.toContain('/workflow/after/slot/')
    expect(presentation.statusLabel).toBe('W trakcie pracy')
  })

  test('opens Demontaż after Start prac is approved and step 2 becomes current', () => {
    const presentation = createTaskWorkflowPresentation('order-1', createDuringWorkflow(), {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })

    expect(presentation.statusLabel).toBe('W trakcie pracy')
    expect(presentation.ctaLabel).toBe('Kontynuuj')
    expect(presentation.ctaDisabled).toBe(false)
    expect(presentation.stepHref).toBe('/tasks/order-1/workflow/during')
    expect(presentation.ctaHref).toBe('/tasks/order-1/workflow/during')
  })

  test('does not expose Start prac thumbnails on task detail once step 2 is active', () => {
    const presentation = createTaskWorkflowPresentation('order-1', createDuringWorkflow(), {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })

    expect(presentation.activePhotos).toHaveLength(0)
  })

  test('marks required slots as done/current/pending in order', () => {
    const startWork = buildStartWorkWorkflowVm('order-1', createWorkflow(), {
      localSnapshot: {
        ...createEmptyStartWorkSessionSnapshotV2(),
        entries: [{
          entryId: 'slot:worksite',
          kind: 'required',
          slotId: 'worksite',
          clientMediaId: 'start-work-worksite-local-1',
          remoteMediaId: 'media-worksite-1',
          replaceTargetMediaId: null,
          blobKey: null,
          tags: {
            mainTag: { kind: 'preset', value: 'stan-ogolny' },
            additionalTags: [],
          },
          syncAction: null,
          syncState: 'synced',
          entryRevision: 1,
          lastError: null,
        }],
      },
    })

    expect(startWork.requiredSlots.map((slot) => slot.status)).toEqual(['done', 'current', 'pending'])
    expect(startWork.nextRequiredSlotId).toBe('main-element')
    expect(startWork.nextRequiredSlotLabel).toBe('Główny element')
  })

  test.each([
    ['queued', 'Wyślemy, gdy wróci internet', 'queued'],
    ['syncing', 'Przygotowujemy start', 'syncing'],
  ])('maps startIntent %s into the sync summary', (status, label, tone) => {
    const startWork = buildStartWorkWorkflowVm('order-1', createWorkflow(), {
      localSnapshot: {
        ...createEmptyStartWorkSessionSnapshotV2(),
        startIntent: {
          status: status as 'queued' | 'syncing',
          mutationId: `start-${status}`,
          lastError: null,
        },
      },
    })

    expect(startWork.syncSummaryLabel).toBe(label)
    expect(startWork.syncSummaryTone).toBe(tone)
    expect(startWork.photoSyncRetryLabel).toBeNull()
  })

  test.each([
    ['queued', true, 'Zdjęcia gotowe. Finalizujemy wysyłkę w tle', 'queued'],
    ['syncing', true, 'Zdjęcia gotowe. Finalizujemy wysyłkę w tle', 'syncing'],
    ['queued', false, 'Zdjęcia gotowe. Wyślemy, gdy wróci internet', 'queued'],
  ])('maps submitIntent %s with isOnline=%s into the sync summary', (status, isOnline, label, tone) => {
    const startWork = buildStartWorkWorkflowVm('order-1', createReadyWorkflow(), {
      isOnline,
      localSnapshot: {
        ...createEmptyStartWorkSessionSnapshotV2(),
        submitIntent: {
          status: status as 'queued' | 'syncing',
          mutationId: `submit-${status}`,
          lastError: null,
        },
      },
    })

    expect(startWork.state).toBe('waiting')
    expect(startWork.syncSummaryLabel).toBe(label)
    expect(startWork.syncSummaryTone).toBe(tone)
    expect(startWork.submitPending).toBe(true)
  })

  test('does not block canSubmit or change CTA when a legacy editor is open over a complete package', () => {
    const startWork = buildStartWorkWorkflowVm('order-1', createReadyWorkflow(), {
      localSnapshot: {
        ...createEmptyStartWorkSessionSnapshotV2(),
        editor: {
          targetType: 'slot',
          targetId: 'worksite',
          phase: 'review',
        },
      },
    })

    expect(startWork.canSubmit).toBe(true)
    expect(startWork.primaryAction).toEqual({
      kind: 'submit',
      label: 'Wyślij do zatwierdzenia',
      slotId: null,
      enabled: true,
    })
    expect(startWork.requiredSlots.map((slot) => slot.status)).toEqual(['done', 'done', 'done'])
  })

  test('blocks canSubmit when a sync error exists or required slots are still missing', () => {
    const readyWorkflow = createReadyWorkflow()

    const ready = buildStartWorkWorkflowVm('order-1', readyWorkflow, {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })
    const withEntryError = buildStartWorkWorkflowVm('order-1', readyWorkflow, {
      localSnapshot: {
        ...createEmptyStartWorkSessionSnapshotV2(),
        entries: [{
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
          syncState: 'error',
          entryRevision: 1,
          lastError: 'sync failed',
        }],
      },
    })
    const withMissingRequiredSlot = buildStartWorkWorkflowVm('order-1', createWorkflow(), {
      localSnapshot: createEmptyStartWorkSessionSnapshotV2(),
    })

    expect(ready.canSubmit).toBe(true)
    expect(withEntryError.canSubmit).toBe(false)
    expect(withEntryError.photoSyncRetryLabel).toBe('Spróbuj ponownie')
    expect(withMissingRequiredSlot.canSubmit).toBe(false)
  })
})
