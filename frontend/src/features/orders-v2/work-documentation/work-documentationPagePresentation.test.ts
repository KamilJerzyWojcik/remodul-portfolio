import { buildWorkDocumentationProgressSteps } from './work-documentationPagePresentation'

describe('buildWorkDocumentationProgressSteps', () => {
  test('orders coordinator workDocumentation progress with CRO before after-work status', () => {
    const vm = {
      beforeApprovalState: 'approved',
      currentBefore: { photos: [{}] },
      duringSection: { objects: [{ completeness: 'complete' }] },
      afterReviewState: 'not_sent',
      afterSection: { photos: [] },
      croSection: {
        required: true,
        status: 'deferred_to_coordinator',
        quantityKg: null,
        canCoordinatorComplete: true,
      },
    } as unknown as Parameters<typeof buildWorkDocumentationProgressSteps>[0]

    const steps = buildWorkDocumentationProgressSteps(vm, (key) => key)

    expect(steps.map((step) => step.id)).toEqual(['before', 'during', 'cro', 'after'])
  })
})
