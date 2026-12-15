import { render, screen } from '@testing-library/react'
import { formatLocalDateTimeToMinute } from '../../../../shared/services/timeService'
import type { OrdersV2HistoryItem } from '../../ordersV2Api'
import { DetailsHistorySection } from './DetailsHistorySection'

vi.mock('../../../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (key: string) => key,
    language: 'pl',
  }),
}))

function makeHistoryRow(): OrdersV2HistoryItem {
  return {
    historyEntryId: 'h-2',
    orderId: 'order-1',
    eventType: 'CoordinatorDataCollectionUpdated',
    actorRole: 'Koordynator',
    occurredAt: '2026-03-05T10:00:00.000Z',
    payload: null,
  }
}

describe('DetailsHistorySection', () => {
  test('renders standard history timeline', () => {
    const onToggle = vi.fn()
    const formattedDate = formatLocalDateTimeToMinute('2026-03-05T10:00:00.000Z', 'pl')

    render(
      <DetailsHistorySection
        historyRows={[makeHistoryRow()]}
        isExpanded={false}
        onToggle={onToggle}
        showToggle
        showAllLabel="Pokaz wszystko"
        showLessLabel="Pokaz mniej"
        emptyLabel="Brak historii"
        title="Historia"
      />,
    )

    expect(screen.queryByTestId('orders-v2-coordinator-action-feed')).not.toBeInTheDocument()
    expect(screen.getByTestId('orders-v2-details-history-section')).toBeInTheDocument()
    expect(screen.getByText(formattedDate)).toBeInTheDocument()
    expect(
      screen.getByText('Zaktualizowano dane etapu 2 po stronie Koordynatora.'),
    ).toBeInTheDocument()
    expect(screen.getByText(/\(Koordynator\)/)).toBeInTheDocument()
    expect(screen.queryByTestId('orders-v2-details-history-section-toggle')).not.toBeInTheDocument()
    expect(onToggle).not.toHaveBeenCalled()
  })
})
