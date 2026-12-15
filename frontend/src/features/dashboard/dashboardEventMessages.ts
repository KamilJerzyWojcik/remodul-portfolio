type PartyRole = 'Client' | 'Contractor'

type Translate = (key: string) => string

type MessageContext = {
  eventType: string
  orderNumber: string
  requestedByRole: PartyRole | null
  rejectionReason: string
}

const MESSAGE_KEY_BY_EVENT_TYPE: Record<string, string> = {
  ContractAccepted: 'dashboard.events.contractAccepted',
  ContractRenegotiationRejected: 'dashboard.events.contractRenegotiationRejected',
  OrderSent: 'dashboard.events.orderSent',
  OrderDeviationSent: 'dashboard.events.orderDeviationSent',
  OrderProposalMade: 'dashboard.events.orderProposalMade',
  OrderProposalAccepted: 'dashboard.events.orderProposalAccepted',
  OrderProposalRejected: 'dashboard.events.orderProposalRejected',
  OrderForemanAssigned: 'dashboard.events.orderForemanAssigned',
  OrderForemanReassigned: 'dashboard.events.orderForemanReassigned',
  OrderConfirmed: 'dashboard.events.orderConfirmed',
  OrderRejected: 'dashboard.events.orderRejected',
  OrderCancelled: 'dashboard.events.orderCancelled',
  OrderCompleted: 'dashboard.events.orderCompleted',
}

const ORDER_NUMBER_EVENT_TYPES = new Set<string>([
  'OrderSent',
  'OrderDeviationSent',
  'OrderProposalMade',
  'OrderProposalAccepted',
  'OrderProposalRejected',
  'OrderForemanAssigned',
  'OrderForemanReassigned',
  'OrderConfirmed',
  'OrderRejected',
  'OrderCancelled',
  'OrderCompleted',
])

function resolveMessageKey(eventType: string, requestedByRole: PartyRole | null): string {
  if (eventType === 'ContractNeedsAcceptance') {
    return requestedByRole === 'Contractor'
      ? 'dashboard.events.contractNeedsAcceptanceByContractor'
      : 'dashboard.events.contractNeedsAcceptanceByClient'
  }

  if (eventType === 'ContractRenegotiationRequested') {
    return requestedByRole === 'Client'
      ? 'dashboard.events.contractRenegotiationByClient'
      : 'dashboard.events.contractRenegotiationByContractor'
  }

  return MESSAGE_KEY_BY_EVENT_TYPE[eventType] ?? 'dashboard.events.unknown'
}

export function buildDashboardEventMessage(t: Translate, context: MessageContext): string {
  const key = resolveMessageKey(context.eventType, context.requestedByRole)
  const base = t(key)

  if (!ORDER_NUMBER_EVENT_TYPES.has(context.eventType)) {
    return base
  }

  if (context.eventType === 'OrderRejected' && context.rejectionReason) {
    return `${base} ${context.orderNumber} (${context.rejectionReason})`.trim()
  }

  return `${base} ${context.orderNumber}`.trim()
}

