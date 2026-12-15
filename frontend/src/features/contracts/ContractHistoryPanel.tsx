import { formatLocalDateTimeToMinute, type UiLanguage } from '../../shared/services/timeService'
import { Button } from '../../shared/ui/Button'
import {
  contractHistoryTypeBadgeClass,
  contractHistoryTypeKey,
  contractHistoryWhatKey,
  contractRoleLabelKey,
} from './contractsMappings'
import { formatHistoryFieldValue } from './contractHistoryFormatting'
import type { ContractHistoryEntry } from './contractsApi'
import type { HistoryCard } from './useContractPageModel'

type ContractHistoryPanelProps = {
  t: (key: string) => string
  language: UiLanguage
  visibleHistory: HistoryCard[]
  groupedHistoryCount: number
  hiddenHistoryCount: number
  showAllHistory: boolean
  onToggleShowAll: () => void
}

export function ContractHistoryPanel({
  t,
  language,
  visibleHistory,
  groupedHistoryCount,
  hiddenHistoryCount,
  showAllHistory,
  onToggleShowAll,
}: ContractHistoryPanelProps) {
  return (
    <aside className="rounded-surface border border-border bg-surface2 p-3" data-testid="contract-history-sidebar">
      <div className="text-sm font-medium text-ink">{t('contract.history.title')}</div>
      <div className="mt-3 space-y-2">
        {visibleHistory.map((card) => (
          <article
            key={card.key}
            data-testid="contract-history-row"
            data-entry-id={card.primaryEntry.entryId}
            data-entry-type={card.entryType}
            data-field={card.primaryEntry.field ?? ''}
            data-old-value={card.primaryEntry.oldValue ?? ''}
            data-new-value={card.primaryEntry.newValue ?? ''}
            className="rounded-control border border-border bg-surface p-2 text-xs"
          >
            <header className="flex flex-wrap items-center gap-2 text-ink">
              <span className="font-medium">
                {t(contractRoleLabelKey(card.actorRole))} • {formatLocalDateTimeToMinute(card.occurredAt, language)}
              </span>
              <span
                data-testid="contract-history-type-badge"
                className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${contractHistoryTypeBadgeClass(card.entryType)}`}
              >
                {t(contractHistoryTypeKey(card.entryType))}
              </span>
            </header>
            {card.entryType !== 'FieldChanged' ? (
              <div className="mt-1 text-muted">{t(contractHistoryWhatKey(card.primaryEntry))}</div>
            ) : (
              <div className="mt-1 space-y-1">
                {card.entries.map((entry: ContractHistoryEntry) => (
                  <div key={entry.entryId} className="text-ink">
                    {`${t(contractHistoryWhatKey(entry))}: ${formatHistoryFieldValue(t, entry.field, entry.oldValue)} -> ${formatHistoryFieldValue(t, entry.field, entry.newValue)}`}
                  </div>
                ))}
              </div>
            )}
          </article>
        ))}
      </div>

      {hiddenHistoryCount > 0 ? (
        <Button
          type="button"
          variant="ghost"
          testId="contract-history-toggle"
          className="mt-3 w-full"
          onClick={onToggleShowAll}
        >
          {showAllHistory ? t('contract.history.collapse') : `${t('contract.history.showAll')} (${hiddenHistoryCount})`}
        </Button>
      ) : null}

      {groupedHistoryCount === 0 ? (
        <div className="mt-3 text-xs text-muted">{t('contract.history.table.empty')}</div>
      ) : null}
    </aside>
  )
}
