import { describe, expect, it } from 'vitest'
import { buildDashboardEventMessage } from './dashboardEventMessages'

const translate = (key: string) => key

describe('buildDashboardEventMessage', () => {
  it('maps contract acceptance message by requested role', () => {
    const message = buildDashboardEventMessage(translate, {
      eventType: 'ContractNeedsAcceptance',
      orderNumber: '',
      requestedByRole: 'Contractor',
      rejectionReason: '',
    })

    expect(message).toBe('dashboard.events.contractNeedsAcceptanceByContractor')
  })

  it('renders rejected order with reason and order number', () => {
    const message = buildDashboardEventMessage(translate, {
      eventType: 'OrderRejected',
      orderNumber: 'ZLC-123',
      requestedByRole: null,
      rejectionReason: 'Brak zasobow',
    })

    expect(message).toBe('dashboard.events.orderRejected ZLC-123 (Brak zasobow)')
  })

  it('renders cancelled and completed order messages with order number', () => {
    const cancelled = buildDashboardEventMessage(translate, {
      eventType: 'OrderCancelled',
      orderNumber: 'ZLC-100',
      requestedByRole: null,
      rejectionReason: '',
    })
    const completed = buildDashboardEventMessage(translate, {
      eventType: 'OrderCompleted',
      orderNumber: 'ZLC-200',
      requestedByRole: null,
      rejectionReason: '',
    })

    expect(cancelled).toBe('dashboard.events.orderCancelled ZLC-100')
    expect(completed).toBe('dashboard.events.orderCompleted ZLC-200')
  })
})

