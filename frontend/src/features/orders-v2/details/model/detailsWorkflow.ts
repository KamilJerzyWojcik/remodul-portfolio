import type {
  OrdersV2CoordinatorStage2State,
} from '../../ordersV2Api'
import type { StagePanelVm, WorkflowStepVm } from '../types'

export type DetailsWorkflowInput = {
  coordinatorStage2State: OrdersV2CoordinatorStage2State | null
  hasCurrentGeneratedWorkDocumentation: boolean
  hasValidCoordinatorApproval: boolean
  hasSealedWorkDocumentationPdf: boolean
  modernizationProtocolApproved: boolean
  invoiceIssuedConfirmed: boolean
  paymentCompletedConfirmed: boolean
}

function splitStage(title: string, stageSteps: WorkflowStepVm[], stage: 'stage2' | 'stage3' | 'stage4'): StagePanelVm {
  return {
    stage,
    title,
    completed: stageSteps.filter((step) => step.visible && step.state === 'done'),
    pending: stageSteps.filter((step) => step.visible && step.state !== 'done'),
  }
}

export function buildDetailsWorkflowVm(input: DetailsWorkflowInput): WorkflowStepVm[] {
  const stage2WorkflowState = input.coordinatorStage2State === 'ReadyForExecution' ? 'done' : 'current'
  const stage2Description = (() => {
    switch (input.coordinatorStage2State) {
      case 'WaitingForSpecialistData':
        return 'Koordynator czeka na komplet danych od Specjalisty.'
      case 'AwaitingWarehouseObjects':
        return 'Najpierw uzupelnij liste obiektow do magazynu klienta.'
      case 'AwaitingSubcontractorCrew':
        return 'Wycena i delegacja sa gotowe. Czekamy na sklad ekipy od podwykonawcy.'
      case 'ReadyForExecution':
        return 'Dane etapu 2 sa kompletne. Mozesz rozpoczac realizacje.'
      case 'AwaitingEstimateAndCrew':
      case null:
      default:
        return 'Uzupelnij wycene i obsade, aby przejsc do realizacji.'
    }
  })()
  const workDocumentationReady = input.hasCurrentGeneratedWorkDocumentation && input.hasValidCoordinatorApproval
  const workDocumentationReadyForInvoice = input.hasSealedWorkDocumentationPdf || workDocumentationReady
  const stage3UploadState = workDocumentationReady ? 'done' : 'current'
  const stage3DoneState = 'current'
  const modernizationProtocolApproved = input.modernizationProtocolApproved
  const stage4SignedState = modernizationProtocolApproved ? 'done' : 'current'
  const stage4SignedDescription = modernizationProtocolApproved
    ? 'Protokol modernizacji jest zatwierdzony.'
    : 'Uzupelnij: zatwierdzony protokol modernizacji'
  const stage4InvoiceState = input.invoiceIssuedConfirmed
    ? 'done'
    : workDocumentationReadyForInvoice && modernizationProtocolApproved
      ? 'current'
      : 'blocked'
  const stage4InvoiceDescription = input.invoiceIssuedConfirmed
    ? 'Faktura zostala wystawiona.'
    : workDocumentationReadyForInvoice && modernizationProtocolApproved
      ? 'Protokol modernizacji jest zatwierdzony. Mozesz wystawic fakture.'
      : 'Domknij gotowosc dokumentacji prac i poczekaj na zatwierdzony protokol modernizacji, aby wystawic fakture.'
  const stage4PaymentState = input.paymentCompletedConfirmed
    ? 'done'
    : input.invoiceIssuedConfirmed
      ? 'current'
      : 'blocked'

  return [
    {
      id: 'stage2-coordinator-complete',
      stage: 'stage2',
      title: 'Wycena i obsada',
      description: stage2Description,
      state: stage2WorkflowState,
      actor: 'coordinator',
      visible: true,
      testId: 'orders-v2-details-stage-2-step-coordinator-complete-status',
    },
    {
      id: 'stage3-upload-work-documentation',
      stage: 'stage3',
      title: 'Dokumentacja prac',
      description: workDocumentationReady
        ? 'Aktualna dokumentacja prac jest wygenerowana i zatwierdzona przez koordynatora.'
        : 'Otworz dokumentacje prac, wygeneruj aktualny PDF i zatwierdz go przed rozliczeniem.',
      state: stage3UploadState,
      actor: 'coordinator',
      visible: true,
      testId: 'orders-v2-details-stage-3-step-upload-work-documentation-status',
    },
    {
      id: 'stage3-execution-done',
      stage: 'stage3',
      title: 'Potwierdz koniec realizacji',
      description: 'Oznacz realizacje jako zakonczona.',
      state: stage3DoneState,
      actor: 'coordinator',
      visible: true,
      testId: 'orders-v2-details-stage-3-step-execution-done-status',
    },
    {
      id: 'stage4-execution-started',
      stage: 'stage4',
      title: 'Realizacja rozpoczeta',
      description: 'Rozpoczeto realizacje.',
      state: 'done',
      actor: 'coordinator',
      visible: true,
      readonlySnapshot: true,
      testId: 'orders-v2-details-stage-4-step-execution-started-readonly',
    },
    {
      id: 'stage4-execution-done',
      stage: 'stage4',
      title: 'Realizacja zakonczona',
      description: 'Zrealizowano.',
      state: 'done',
      actor: 'coordinator',
      visible: true,
      readonlySnapshot: true,
      testId: 'orders-v2-details-stage-4-step-execution-done-readonly',
    },
    {
      id: 'stage4-modernization-protocol',
      stage: 'stage4',
      title: 'Protokol modernizacji',
      description: stage4SignedDescription,
      state: stage4SignedState,
      actor: 'coordinator',
      visible: true,
      testId: 'orders-v2-details-stage-4-step-modernization-protocol-status',
    },
    {
      id: 'stage4-invoice',
      stage: 'stage4',
      title: 'Faktura',
      description: stage4InvoiceDescription,
      state: stage4InvoiceState,
      actor: 'coordinator',
      visible: true,
      testId: 'orders-v2-details-stage-4-step-invoice-status',
    },
    {
      id: 'stage4-payment',
      stage: 'stage4',
      title: 'Platnosc',
      description: input.paymentCompletedConfirmed
        ? 'Platnosc jest potwierdzona. Mozesz traktowac zlecenie jako domkniete.'
        : input.invoiceIssuedConfirmed
          ? 'Faktura jest wystawiona. Oczekujemy na potwierdzenie platnosci.'
          : 'Wystaw fakture, aby przejsc do oczekiwania na platnosc.',
      state: stage4PaymentState,
      actor: 'coordinator',
      visible: true,
      readonlySnapshot: input.paymentCompletedConfirmed,
      testId: 'orders-v2-details-stage-4-step-payment-status',
    },
  ]
}

export function getStagePanels(steps: WorkflowStepVm[]): StagePanelVm[] {
  const stage2 = splitStage('Wycena i ekipa', steps.filter((step) => step.stage === 'stage2'), 'stage2')
  const stage3 = splitStage('Realizacja', steps.filter((step) => step.stage === 'stage3'), 'stage3')
  const stage4 = splitStage('Dokumenty, faktura i platnosc', steps.filter((step) => step.stage === 'stage4'), 'stage4')
  return [stage2, stage3, stage4]
}
