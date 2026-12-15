import { Button } from '../../shared/ui/Button'
import { Input } from '../../shared/ui/Input'
import { dayNameKey } from './contractsMappings'
import type { ContractDetails } from './contractsApi'

type ContractRenegotiationModalProps = {
  t: (key: string) => string
  open: boolean
  contract: ContractDetails | null
  busy: boolean
  templateDayOfWeekInput: string
  arrivalFromInput: string
  arrivalToInput: string
  leadTimeDaysInput: string
  setTemplateDayOfWeekInput: (value: string) => void
  setArrivalFromInput: (value: string) => void
  setArrivalToInput: (value: string) => void
  setLeadTimeDaysInput: (value: string) => void
  onClose: () => void
  onSubmit: () => Promise<void>
}

export function ContractRenegotiationModal({
  t,
  open,
  contract,
  busy,
  templateDayOfWeekInput,
  arrivalFromInput,
  arrivalToInput,
  leadTimeDaysInput,
  setTemplateDayOfWeekInput,
  setArrivalFromInput,
  setArrivalToInput,
  setLeadTimeDaysInput,
  onClose,
  onSubmit,
}: ContractRenegotiationModalProps) {
  if (!open || !contract) {
    return null
  }

  return (
    <div
      data-testid="contract-renegotiate-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
    >
      <div
        data-testid="contract-renegotiate-modal"
        role="dialog"
        aria-modal="true"
        className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-surface border border-border bg-surface p-4"
      >
        <div className="mb-2 text-sm font-medium text-ink">{t('contract.actions.renegotiateModal.title')}</div>
        <form
          data-testid="contract-renegotiate-modal-form"
          className="grid gap-3 md:grid-cols-2"
          onSubmit={async (event) => {
            event.preventDefault()
            await onSubmit()
          }}
        >
          <label className="block">
            <div className="mb-1 text-sm font-medium text-ink">{t('contract.fields.templateDay')}</div>
            <select
              id="templateDayOfWeek"
              data-testid="contract-renegotiate-templateDayOfWeek"
              className="w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-ink"
              value={templateDayOfWeekInput}
              onChange={(event) => setTemplateDayOfWeekInput(event.target.value)}
            >
              {([1, 2, 3, 4, 5, 6, 7] as const).map((day) => (
                <option key={day} value={String(day)}>
                  {t(dayNameKey(day))}
                </option>
              ))}
            </select>
          </label>

          <Input
            id="leadTimeDays"
            testId="contract-renegotiate-leadTimeDays"
            label={t('contract.fields.leadTime')}
            value={leadTimeDaysInput}
            onChange={(event) => setLeadTimeDaysInput(event.target.value)}
          />

          <Input
            id="arrivalFrom"
            type="time"
            testId="contract-renegotiate-arrivalFrom"
            label={t('contract.fields.arrivalWindow') + ' (' + t('common.from') + ')'}
            value={arrivalFromInput}
            onChange={(event) => setArrivalFromInput(event.target.value)}
          />

          <Input
            id="arrivalTo"
            type="time"
            testId="contract-renegotiate-arrivalTo"
            label={t('contract.fields.arrivalWindow') + ' (' + t('common.to') + ')'}
            value={arrivalToInput}
            onChange={(event) => setArrivalToInput(event.target.value)}
          />

          <div className="md:col-span-2 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              testId="contract-renegotiate-modal-cancel"
              disabled={busy}
              onClick={onClose}
            >
              {t('common.cancel')}
            </Button>
            <Button type="submit" testId="contract-renegotiate-modal-send" disabled={busy}>
              {t('contract.actions.renegotiateModal.send')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
