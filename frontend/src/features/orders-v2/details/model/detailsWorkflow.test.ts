import { buildDetailsWorkflowVm } from './detailsWorkflow'

describe('buildDetailsWorkflowVm', () => {
  test('uses operational step titles instead of technical Etap/Krok numbering', () => {
    const steps = buildDetailsWorkflowVm({
      coordinatorStage2State: 'AwaitingEstimateAndCrew',
      hasCurrentGeneratedWorkDocumentation: false,
      hasValidCoordinatorApproval: false,
      hasSealedWorkDocumentationPdf: false,
      modernizationProtocolApproved: false,
      invoiceIssuedConfirmed: false,
      paymentCompletedConfirmed: false,
    })

    expect(steps.map((step) => step.title)).toEqual([
      'Wycena i obsada',
      'Dokumentacja prac',
      'Potwierdz koniec realizacji',
      'Realizacja rozpoczeta',
      'Realizacja zakonczona',
      'Protokol modernizacji',
      'Faktura',
      'Platnosc',
    ])
  })

  test('keeps payment as an explicit stage 4 step before and after closeout', () => {
    const awaitingPayment = buildDetailsWorkflowVm({
      coordinatorStage2State: 'ReadyForExecution',
      hasCurrentGeneratedWorkDocumentation: true,
      hasValidCoordinatorApproval: true,
      hasSealedWorkDocumentationPdf: false,
      modernizationProtocolApproved: true,
      invoiceIssuedConfirmed: true,
      paymentCompletedConfirmed: false,
    })
    const paymentAwaitingStep = awaitingPayment.find((step) => step.id === 'stage4-payment')

    expect(paymentAwaitingStep).toMatchObject({
      state: 'current',
      visible: true,
      testId: 'orders-v2-details-stage-4-step-payment-status',
    })
    expect(paymentAwaitingStep?.description).toBe('Faktura jest wystawiona. Oczekujemy na potwierdzenie platnosci.')

    const closedOrder = buildDetailsWorkflowVm({
      coordinatorStage2State: 'ReadyForExecution',
      hasCurrentGeneratedWorkDocumentation: true,
      hasValidCoordinatorApproval: true,
      hasSealedWorkDocumentationPdf: false,
      modernizationProtocolApproved: true,
      invoiceIssuedConfirmed: true,
      paymentCompletedConfirmed: true,
    })
    const paymentDoneStep = closedOrder.find((step) => step.id === 'stage4-payment')

    expect(paymentDoneStep).toMatchObject({
      state: 'done',
      visible: true,
      testId: 'orders-v2-details-stage-4-step-payment-status',
    })
    expect(paymentDoneStep?.description).toBe('Platnosc jest potwierdzona. Mozesz traktowac zlecenie jako domkniete.')
  })

  test('describes warehouse objects as the current stage 2 blocker', () => {
    const steps = buildDetailsWorkflowVm({
      coordinatorStage2State: 'AwaitingWarehouseObjects',
      hasCurrentGeneratedWorkDocumentation: false,
      hasValidCoordinatorApproval: false,
      hasSealedWorkDocumentationPdf: false,
      modernizationProtocolApproved: false,
      invoiceIssuedConfirmed: false,
      paymentCompletedConfirmed: false,
    })

    expect(steps.find((step) => step.id === 'stage2-coordinator-complete')).toMatchObject({
      state: 'current',
      description: 'Najpierw uzupelnij liste obiektow do magazynu klienta.',
    })
  })

  test('keeps invoice step blocked until the modernization protocol is approved', () => {
    const steps = buildDetailsWorkflowVm({
      coordinatorStage2State: 'ReadyForExecution',
      hasCurrentGeneratedWorkDocumentation: true,
      hasValidCoordinatorApproval: true,
      hasSealedWorkDocumentationPdf: false,
      modernizationProtocolApproved: false,
      invoiceIssuedConfirmed: false,
      paymentCompletedConfirmed: false,
    })

    expect(steps.find((step) => step.id === 'stage4-modernization-protocol')).toMatchObject({
      state: 'current',
      description: 'Uzupelnij: zatwierdzony protokol modernizacji',
    })
    expect(steps.find((step) => step.id === 'stage4-invoice')).toMatchObject({
      state: 'blocked',
      description: 'Domknij gotowosc dokumentacji prac i poczekaj na zatwierdzony protokol modernizacji, aby wystawic fakture.',
    })
  })
})
