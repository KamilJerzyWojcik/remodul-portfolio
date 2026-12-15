import { Button } from '../../shared/ui/Button'
import { contractStatusLabelKey } from './contractsMappings'
import type { ContractDetails } from './contractsApi'

type ContractSummaryPanelProps = {
  t: (key: string) => string
  contract: ContractDetails | null
  pendingLabel: string
  pendingValue: string
  pendingText: string
  templateValue: string
  isTemplateRenegotiated: boolean
  isArrivalRenegotiated: boolean
  isLeadTimeRenegotiated: boolean
  actionError: string | null
  canClose: boolean
  busy: boolean
  onCloseContract: () => void
}

export function ContractSummaryPanel({
  t,
  contract,
  pendingLabel,
  pendingValue,
  pendingText,
  templateValue,
  isTemplateRenegotiated,
  isArrivalRenegotiated,
  isLeadTimeRenegotiated,
  actionError,
  canClose,
  busy,
  onCloseContract,
}: ContractSummaryPanelProps) {
  return (
    <>
      <div className="grid gap-4 rounded-surface border border-border bg-surface2 p-4 md:grid-cols-2">
        <div>
          <div className="text-xs text-muted">{t('contract.fields.status')}</div>
          <div
            data-testid="contract-status"
            data-status={contract?.status ?? 'Unknown'}
            className="mt-1 inline-flex items-center rounded-control border border-border bg-surface px-3 py-1 text-sm font-medium text-ink"
          >
            {contract ? t(contractStatusLabelKey(contract.status)) : t('contract.status.unknown')}
          </div>
        </div>

        <div>
          <div className="text-xs text-muted">{pendingLabel}</div>
          <div data-testid="contract-pending" data-pending={pendingValue} className="mt-1 text-sm text-ink">
            {pendingText}
          </div>
        </div>

        <div>
          <div className="flex items-center gap-2 text-xs text-muted">
            <span>{t('contract.fields.template')}</span>
            {isTemplateRenegotiated ? (
              <span
                data-testid="contract-template-renegotiated-badge"
                className="rounded-control border border-primary/40 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary"
              >
                {t('contract.fields.renegotiatedBadge')}
              </span>
            ) : null}
          </div>
          <div
            data-testid="contract-template"
            data-renegotiated={String(isTemplateRenegotiated)}
            className={['mt-1 text-sm', isTemplateRenegotiated ? 'font-semibold text-primary' : 'text-ink'].join(' ')}
          >
            {templateValue}
          </div>
        </div>

        <div>
          <div className="flex items-center gap-2 text-xs text-muted">
            <span>{t('contract.fields.leadTime')}</span>
            {isLeadTimeRenegotiated ? (
              <span
                data-testid="contract-lead-time-renegotiated-badge"
                className="rounded-control border border-primary/40 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary"
              >
                {t('contract.fields.renegotiatedBadge')}
              </span>
            ) : null}
          </div>
          <div
            data-testid="contract-lead-time"
            data-renegotiated={String(isLeadTimeRenegotiated)}
            className={['mt-1 text-sm', isLeadTimeRenegotiated ? 'font-semibold text-primary' : 'text-ink'].join(' ')}
          >
            {contract ? `${contract.leadTimeDays} ${t('contract.units.calendarDays')}` : ''}
          </div>
        </div>

        <div>
          <div className="text-xs text-muted">{t('contract.fields.leadTimeCounting')}</div>
          <div data-testid="contract-lead-time-counting" className="mt-1 text-sm text-ink">
            {t('contract.values.leadTimeCountingFromSend')}
          </div>
        </div>

        <div>
          <div className="text-xs text-muted">{t('contract.fields.cancellationFree')}</div>
          <div data-testid="contract-cancellation-free" className="mt-1 text-sm text-ink">
            {contract ? `>= ${contract.cancellationFreeDays} ${t('contract.units.days')}` : ''}
          </div>
        </div>

        <div>
          <div className="text-xs text-muted">{t('contract.fields.deviations')}</div>
          <div data-testid="contract-deviations" className="mt-1 text-sm text-ink">
            {contract ? (contract.deviationsRequireJustification ? t('common.yes') : t('common.no')) : ''}
          </div>
        </div>

        <div>
          <div className="flex items-center gap-2 text-xs text-muted">
            <span>{t('contract.fields.arrivalWindow')}</span>
            {isArrivalRenegotiated ? (
              <span
                data-testid="contract-arrival-renegotiated-badge"
                className="rounded-control border border-primary/40 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary"
              >
                {t('contract.fields.renegotiatedBadge')}
              </span>
            ) : null}
          </div>
          <div
            data-testid="contract-arrival-window"
            data-renegotiated={String(isArrivalRenegotiated)}
            className={['mt-1 text-sm', isArrivalRenegotiated ? 'font-semibold text-primary' : 'text-ink'].join(' ')}
          >
            {contract ? `${contract.arrivalFrom}-${contract.arrivalTo}` : ''}
          </div>
        </div>

        {actionError ? (
          <div
            data-testid="contract-error"
            role="alert"
            className="md:col-span-2 rounded-control border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-500"
          >
            {actionError}
          </div>
        ) : null}
      </div>

      {canClose ? (
        <section
          data-testid="contract-close-section"
          className="mt-8 rounded-control border border-red-500/30 bg-red-500/10 p-4"
        >
          <div className="text-xs font-semibold uppercase tracking-wide text-red-600">{t('contract.sections.dangerZone')}</div>
          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              testId="contract-close"
              disabled={busy}
              onClick={onCloseContract}
            >
              {t('contract.actions.close')}
            </Button>
          </div>
        </section>
      ) : null}
    </>
  )
}
