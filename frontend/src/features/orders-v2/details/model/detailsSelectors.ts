import type { OrdersV2PlanningCompletenessStatus } from '../../ordersV2Api'

export function historyLabel(eventType: string): string {
  switch (eventType) {
    case 'OrderCreated':
      return 'Utworzono zlecenie.'
    case 'OrderEnteredExceptionMode':
      return 'Zlecenie weszlo w tryb wyjatku.'
    case 'OrderSubmitted':
      return 'Przekazano minimum danych.'
    case 'Penalty72hApplied':
      return 'Naliczono kare 72h.'
    case 'ExceptionApprovedByCoordinator':
      return 'Koordynator zaakceptowal wyjatek.'
    case 'ExceptionRejectedByCoordinator':
      return 'Koordynator odrzucil wyjatek.'
    case 'SubcontractorAssigned':
      return 'Koordynator przypisal podwykonawce.'
    case 'SubcontractorAssignmentRevoked':
      return 'Koordynator odwolal delegacje podwykonawcy.'
    case 'CrewCompletedBySubcontractor':
      return 'Podwykonawca zatwierdzil obsade.'
    case 'TechnicalDataUpdated':
      return 'Zaktualizowano etap danych technicznych.'
    case 'CoordinatorDataCollectionUpdated':
      return 'Zaktualizowano dane etapu 2 po stronie Koordynatora.'
    case 'CoordinatorWarehouseDeliveryObjectsUpdated':
      return 'Zaktualizowano obiekty do odbioru magazynowego.'
    case 'SettlementSummaryUpdated':
      return 'Zaktualizowano etap rozliczenia.'
    case 'WorkDocumentationUploaded':
      return 'Wgrano dokumentacje prac.'
    case 'ExecutionStarted':
      return 'Rozpoczeto realizacje.'
    case 'ExecutionMarkedDone':
      return 'Oznaczono realizacje jako zakonczona.'
    case 'InvoiceStageUpdated':
      return 'Zaktualizowano etap wystawiania faktury.'
    case 'InvoiceMarkedIssued':
      return 'Oznaczono fakture jako wystawiona.'
    case 'OrderClosed':
      return 'Zamknieto zlecenie.'
    default:
      return eventType
  }
}

export function checklistLabel(key: string): string {
  switch (key) {
    case 'executionDate':
      return 'Termin realizacji'
    case 'location':
      return 'Lokalizacja'
    case 'specialist':
      return 'Specjalista'
    case 'partner':
      return 'Partner'
    case 'estimatedAmount':
      return 'Kwota'
    case 'sapNumber':
      return 'Numer SAP'
    case 'workDocumentation':
      return 'Dokumentacja prac'
    case 'modernizationProtocol':
      return 'Protokol modernizacji'
    default:
      return key
  }
}

export function checklistTestId(prefix: string, key: string): string {
  switch (key) {
    case 'executionDate':
      return `${prefix}-execution-date`
    case 'location':
      return `${prefix}-location`
    case 'specialist':
      return `${prefix}-specialist`
    case 'partner':
      return `${prefix}-partner`
    case 'estimatedAmount':
      return `${prefix}-estimated-amount`
    case 'sapNumber':
      return `${prefix}-sap-number`
    case 'workDocumentation':
      return `${prefix}-work-documentation`
    case 'modernizationProtocol':
      return `${prefix}-modernization-protocol`
    default:
      return `${prefix}-${key}`
  }
}

export function calendarStatusBadgeClass(status: OrdersV2PlanningCompletenessStatus): string {
  switch (status) {
    case 'MissingDetails':
      return 'inline-flex items-center rounded-full border border-primary/15 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary'
    case 'MissingEstimate':
      return 'inline-flex items-center rounded-full border border-warning-border bg-warning-surface px-2.5 py-0.5 text-xs font-semibold text-warning-ink'
    case 'ReadyToStartExecution':
      return 'inline-flex items-center rounded-full border border-sky-400/60 bg-sky-500/15 px-2.5 py-0.5 text-xs font-semibold text-sky-200'
    case 'AwaitingModernizationProtocol':
      return 'inline-flex items-center rounded-full border border-warning-border bg-warning-surface-2 px-2.5 py-0.5 text-xs font-semibold text-warning-ink'
    case 'Invoiced':
      return 'inline-flex items-center rounded-full border border-primary/15 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary'
    default:
      return 'inline-flex items-center rounded-full border border-border bg-surface2 px-2.5 py-0.5 text-xs font-semibold text-ink'
  }
}
