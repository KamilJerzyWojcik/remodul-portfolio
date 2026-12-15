import type { OrdersV2HistoryItem } from '../../ordersV2Api'
import { HistoryTimeline } from './history/HistoryTimeline'

export function DetailsHistorySection({
  historyRows,
  isExpanded,
  onToggle,
  showToggle,
  showAllLabel,
  showLessLabel,
  emptyLabel,
  title,
}: {
  historyRows: OrdersV2HistoryItem[]
  isExpanded: boolean
  onToggle: () => void
  showToggle: boolean
  showAllLabel: string
  showLessLabel: string
  emptyLabel: string
  title: string
}) {
  return (
    <HistoryTimeline
      rows={historyRows}
      isExpanded={isExpanded}
      onToggle={onToggle}
      showToggle={showToggle}
      showAllLabel={showAllLabel}
      showLessLabel={showLessLabel}
      emptyLabel={emptyLabel}
      title={title}
    />
  )
}
