import { describe, expect, test } from 'vitest'
import { buildAfterWorkWorkflowVm } from './afterWorkflowModel'
import type { PwaTaskWorkflow } from './workflowTypes'

function createWorkflow(overrides: Partial<PwaTaskWorkflow> = {}): PwaTaskWorkflow {
  return {
    orderId: 'order-1',
    foremanWorkflowStatus: 'W_REALIZACJI',
    nextAction: 'FinalizeAfter',
    foremanCompletionState: 'in_progress',
    stepStatuses: {
      before: 'done',
      during: 'done',
      after: 'done',
    },
    workflowProgress: {
      version: 1,
      currentStep: 'after',
      steps: [],
      availableActions: ['FinalizeAfter'],
    },
    beforeApproval: {
      state: 'approved',
      submittedAt: '2026-04-10T10:20:00.000Z',
      approvedByRole: 'Koordynator',
      approvedAt: '2026-04-10T10:25:00.000Z',
    },
    latestBeforeAttempt: null,
    beforeDraft: null,
    afterPartnerConfirmation: {
      status: 'confirmed',
      sentAt: '2026-04-10T12:00:00.000Z',
      confirmedAt: '2026-04-10T12:10:00.000Z',
      decisionNote: null,
      approvedByRole: 'Partner',
    },
    latestAfterAttempt: {
      attemptNumber: 1,
      status: 'approved',
      submittedAt: '2026-04-10T12:00:00.000Z',
      decidedAt: '2026-04-10T12:10:00.000Z',
      decidedByRole: 'Partner',
      decisionNote: null,
      photos: [],
    },
    afterDraft: null,
    afterPhotos: [],
    ...overrides,
  }
}

describe('afterWorkflowModel', () => {
  test('maps confirmed K3 to approved state with a finalize primary action', () => {
    const vm = buildAfterWorkWorkflowVm('order-1', createWorkflow())

    expect(vm.state).toBe('approved')
    expect(vm.primaryAction).toEqual({
      kind: 'finalize',
      label: 'Zakończ zlecenie',
      slotId: null,
      enabled: true,
    })
  })
})
