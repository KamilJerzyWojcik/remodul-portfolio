import { describe, expect, test } from 'vitest'
import { buildPartnerTaskDetailsVm } from './partnerTaskDetailsVm'
import type { PartnerTaskDetails } from './partnerTaskTypes'

function createDetails(overrides: Partial<PartnerTaskDetails> = {}): PartnerTaskDetails {
  return {
    orderId: 'order-1',
    orderNumber: 'ZL/2026/0001',
    executionDate: '2026-04-10',
    location: 'Warszawa, ul. Prosta 10',
    businessStatus: 'WRealizacji',
    foremanWorkflowStatus: 'W_REALIZACJI',
    foremanContact: {
      fullName: 'Jan Brygadzista',
      phone: '+48 700 100 100',
      contactPrompt: 'Skontaktuj się z brygadzistą.',
    },
    beforePartnerConfirmation: {
      status: 'not_sent',
      sentAt: null,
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
    beforeAttempts: [],
    afterAttempts: [],
    availableActions: [],
    ...overrides,
  }
}

describe('buildPartnerTaskDetailsVm', () => {
  test('shows foreman contact and waiting state before K1 is submitted', () => {
    const vm = buildPartnerTaskDetailsVm(createDetails())

    expect(vm.foremanContact?.fullName).toBe('Jan Brygadzista')
    expect(vm.statusKind).toBe('waiting_before_submission')
    expect(vm.currentReview).toBeNull()
    expect(vm.approvedBefore).toBeNull()
  })

  test('uses only the latest pending K1 attempt as current review', () => {
    const vm = buildPartnerTaskDetailsVm(createDetails({
      beforePartnerConfirmation: {
        status: 'pending',
        sentAt: '2026-04-10T10:00:00.000Z',
        confirmedAt: null,
        approvedByRole: null,
        note: null,
      },
      beforeAttempts: [
        {
          attemptNumber: 2,
          status: 'pending',
          submittedAt: '2026-04-10T10:00:00.000Z',
          decidedAt: null,
          decidedByRole: null,
          decisionNote: null,
          photos: [
            {
              mediaId: 'media-latest',
              previewUrl: null,
              completedAt: '2026-04-10T09:59:00.000Z',
              primaryTag: 'Stan ogólny',
              additionalTags: [],
            },
          ],
        },
        {
          attemptNumber: 1,
          status: 'rejected',
          submittedAt: '2026-04-10T09:00:00.000Z',
          decidedAt: '2026-04-10T09:30:00.000Z',
          decidedByRole: 'Partner',
          decisionNote: 'Popraw ujęcie',
          photos: [
            {
              mediaId: 'media-old',
              previewUrl: null,
              completedAt: '2026-04-10T08:59:00.000Z',
              primaryTag: 'Stan ogólny',
              additionalTags: [],
            },
          ],
        },
      ],
      availableActions: ['approve_before', 'reject_before'],
    }))

    expect(vm.statusKind).toBe('review_before')
    expect(vm.currentReview?.flow).toBe('before')
    expect(vm.currentReview?.attemptNumber).toBe(2)
    expect(vm.currentReview?.photos.map((photo) => photo.mediaId)).toEqual(['media-latest'])
  })

  test('keeps approved K1 visible while waiting for K3', () => {
    const vm = buildPartnerTaskDetailsVm(createDetails({
      beforePartnerConfirmation: {
        status: 'confirmed',
        sentAt: '2026-04-10T10:00:00.000Z',
        confirmedAt: '2026-04-10T10:15:00.000Z',
        approvedByRole: 'Partner',
        note: null,
      },
      beforeAttempts: [
        {
          attemptNumber: 1,
          status: 'approved',
          submittedAt: '2026-04-10T10:00:00.000Z',
          decidedAt: '2026-04-10T10:15:00.000Z',
          decidedByRole: 'Partner',
          decisionNote: null,
          photos: [
            {
              mediaId: 'media-approved',
              previewUrl: null,
              completedAt: '2026-04-10T09:59:00.000Z',
              primaryTag: 'Stan ogólny',
              additionalTags: [],
            },
          ],
        },
      ],
    }))

    expect(vm.statusKind).toBe('waiting_after_submission')
    expect(vm.approvedBefore?.photos.map((photo) => photo.mediaId)).toEqual(['media-approved'])
    expect(vm.currentReview).toBeNull()
  })

  test('keeps approved K3 visible as a readonly review after final partner approval', () => {
    const vm = buildPartnerTaskDetailsVm(createDetails({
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
      beforeAttempts: [
        {
          attemptNumber: 1,
          status: 'approved',
          submittedAt: '2026-04-10T10:00:00.000Z',
          decidedAt: '2026-04-10T10:15:00.000Z',
          decidedByRole: 'Partner',
          decisionNote: null,
          photos: [
            {
              mediaId: 'before-approved',
              previewUrl: null,
              completedAt: '2026-04-10T09:59:00.000Z',
              primaryTag: 'Stan ogólny',
              additionalTags: [],
            },
          ],
        },
      ],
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
              mediaId: 'after-approved',
              previewUrl: null,
              completedAt: '2026-04-10T11:59:00.000Z',
              primaryTag: 'Stan po demontażu',
              additionalTags: [],
            },
          ],
        },
      ],
    }))

    expect(vm.statusKind).toBe('done')
    expect(vm.currentReview).toBeNull()
    expect(vm.approvedAfter?.flow).toBe('after')
    expect(vm.approvedAfter?.photos.map((photo) => photo.mediaId)).toEqual(['after-approved'])
  })

  test('keeps workDocumentation data in the screen view model', () => {
    const vm = buildPartnerTaskDetailsVm(createDetails({
      workDocumentation: {
        isAvailable: true,
        fileName: 'dokumentacja-prac.pdf',
        downloadUrl: '/api/orders-v2/orders/order-1/work-documentation/generated-pdf/download',
        fingerprint: 'abc123',
        status: 'ready',
        generatedAt: '2026-02-03T10:00:00Z',
      },
    }))

    expect(vm.workDocumentation?.fileName).toBe('dokumentacja-prac.pdf')
  })
})
