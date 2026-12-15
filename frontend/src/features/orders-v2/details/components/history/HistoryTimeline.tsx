import { useI18n } from '../../../../../i18n/I18nProvider'
import { historyLabel } from '../../model/detailsSelectors'
import type { OrdersV2HistoryItem } from '../../../ordersV2Api'
import { formatLocalDateTimeToMinute, type UiLanguage } from '../../../../../shared/services/timeService'
import { Timeline, type TimelineItem, type TimelineItemStatus } from '../../../../../shared/ui/Timeline'

/**
 * Maps event types to timeline status for visual distinction
 */
function getStatusFromEventType(eventType: string): TimelineItemStatus {
  const type = eventType.toLowerCase()
  
  if (type.includes('completed') || type.includes('approved') || type.includes('finished')) {
    return 'success'
  }
  if (type.includes('rejected') || type.includes('cancelled') || type.includes('error')) {
    return 'error'
  }
  if (type.includes('warning') || type.includes('exception')) {
    return 'warning'
  }
  if (type.includes('pending') || type.includes('waiting')) {
    return 'pending'
  }
  if (type.includes('created') || type.includes('submitted') || type.includes('updated')) {
    return 'info'
  }
  return 'neutral'
}

/**
 * Transforms API history items to Timeline component format
 */
function transformToTimelineItems(
  rows: OrdersV2HistoryItem[],
  language: UiLanguage
): TimelineItem[] {
  return rows.map((entry) => ({
    id: entry.historyEntryId,
    title: historyLabel(entry.eventType),
    timestamp: formatLocalDateTimeToMinute(entry.occurredAt, language) || entry.occurredAt,
    actorRole: entry.actorRole,
    status: getStatusFromEventType(entry.eventType),
  }))
}

export function HistoryTimeline({
  rows,
  isExpanded,
  onToggle,
  showToggle,
  showAllLabel,
  showLessLabel,
  emptyLabel,
  title,
}: {
  rows: OrdersV2HistoryItem[]
  isExpanded: boolean
  onToggle: () => void
  showToggle: boolean
  showAllLabel: string
  showLessLabel: string
  emptyLabel: string
  title: string
}) {
  const { language } = useI18n()
  const timelineItems = transformToTimelineItems(rows, language)

  return (
    <Timeline
      items={timelineItems}
      title={title}
      isExpanded={isExpanded}
      onToggle={showToggle ? onToggle : undefined}
      showMoreLabel={showAllLabel}
      showLessLabel={showLessLabel}
      emptyLabel={emptyLabel}
      maxItems={3}
      compact={false}
      showConnector={true}
      testId="orders-v2-details-history-section"
    />
  )
}
