import { Button } from '../../../shared/ui/Button'
import type { CalendarMonth } from './specialistCreateCalendar'

type TranslationFn = (key: string) => string

export type SpecialistExecutionDateFormVm = {
  executionDate: string
  formattedExecutionDate: string
  error?: string
  calendarOpen: boolean
  calendarMonthOffset: number
  toggleCalendar: () => void
  showPreviousCalendarWindow: () => void
  showNextCalendarWindow: () => void
  selectExecutionDate: (isoDate: string) => void
}

export type SpecialistExecutionDateCalendarVm = {
  t: TranslationFn
  calendarMonths: CalendarMonth[]
  disabledDates: Set<string>
  requiresCoordinatorExceptionApproval: boolean
  isAvailabilityLoading: boolean
  availabilityError: string | null
}

type SpecialistExecutionDatePickerProps = {
  formVm: SpecialistExecutionDateFormVm
  calendarVm: SpecialistExecutionDateCalendarVm
  alwaysExpanded?: boolean
}

export function SpecialistExecutionDatePicker({
  formVm,
  calendarVm,
  alwaysExpanded = false,
}: SpecialistExecutionDatePickerProps) {
  const {
    executionDate,
    formattedExecutionDate,
    error,
    calendarOpen,
    calendarMonthOffset,
    toggleCalendar,
    showPreviousCalendarWindow,
    showNextCalendarWindow,
    selectExecutionDate,
  } = formVm
  const {
    t,
    calendarMonths,
    disabledDates,
    requiresCoordinatorExceptionApproval,
    isAvailabilityLoading,
    availabilityError,
  } = calendarVm

  const isCalendarVisible = alwaysExpanded || calendarOpen

  return (
    <>
      {!alwaysExpanded && (
      <label className="block">
        <div className="mb-1 text-sm font-medium text-ink">{t('ordersV2.create.executionDate')}</div>
        <button
          type="button"
          data-testid="orders-v2-create-execution-date-trigger"
          aria-expanded={calendarOpen}
          onClick={toggleCalendar}
          className={[
            'flex w-full items-center justify-between rounded-control border bg-surface px-3 py-2.5 text-sm text-ink outline-none ring-0 transition',
            'focus:border-primary/70 focus:ring-2 focus:ring-primary/20',
            error ? 'border-red-500/70' : 'border-border',
          ].join(' ')}
        >
          <span data-testid="orders-v2-create-execution-date" className={executionDate ? 'text-ink' : 'text-muted'}>
            {formattedExecutionDate || t('ordersV2.create.selectExecutionDate')}
          </span>
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-muted" aria-hidden>
            <span>{calendarOpen ? t('ordersV2.create.hideCalendar') : t('ordersV2.create.openCalendar')}</span>
            <span>{calendarOpen ? '▴' : '▾'}</span>
          </span>
        </button>
        {error ? <div className="mt-1 text-xs text-red-500">{error}</div> : null}
      </label>
      )}

      <div className="md:col-span-2 rounded-control border border-border bg-surface2 p-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="max-w-2xl text-xs leading-5 text-muted">{t('ordersV2.create.calendarHint')}</p>
          {isCalendarVisible ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                testId="orders-v2-create-calendar-prev-months"
                disabled={calendarMonthOffset === 0}
                onClick={showPreviousCalendarWindow}
              >
                ◂
              </Button>
              <Button
                type="button"
                variant="secondary"
                testId="orders-v2-create-calendar-next-months"
                onClick={showNextCalendarWindow}
              >
                ▸
              </Button>
            </div>
          ) : null}
        </div>

        {requiresCoordinatorExceptionApproval ? (
          <div
            data-testid="orders-v2-create-exception-approval-banner"
            className="mt-3 rounded-control border border-amber-500/50 bg-amber-500/12 px-3 py-2 text-xs text-ink"
          >
            {t('ordersV2.create.exceptionApprovalRequired')}
          </div>
        ) : null}

        {isAvailabilityLoading ? (
          <div className="mt-3 text-xs text-ink/75">{t('ordersV2.create.dateAvailabilityLoading')}</div>
        ) : null}
        {availabilityError ? <div className="mt-3 text-xs text-red-500">{t('ordersV2.create.dateAvailabilityError')}</div> : null}

        {isCalendarVisible ? (
          <div data-testid="orders-v2-create-calendar" className="mt-4 grid gap-4 md:grid-cols-2">
            {calendarMonths.map((month) => (
              <section key={month.key} className="rounded-control border border-border bg-surface p-3">
                <h2 className="text-sm font-semibold capitalize text-ink">{month.label}</h2>
                <div className="mt-2 grid grid-cols-7 gap-1 text-center text-[11px] font-medium uppercase tracking-wide text-ink/70">
                  <span>Pn</span>
                  <span>Wt</span>
                  <span>Sr</span>
                  <span>Cz</span>
                  <span>Pt</span>
                  <span>Sb</span>
                  <span>Nd</span>
                </div>
                <div className="mt-2 grid grid-cols-7 gap-1">
                  {Array.from({ length: month.leadingBlankDays }).map((_, index) => (
                    <span key={`${month.key}-blank-${index}`} aria-hidden className="h-9 rounded-control bg-transparent" />
                  ))}
                  {month.cells.map((cell) => {
                    const outsideContract = disabledDates.has(cell.iso)
                    const isContractAccepted = !outsideContract
                    const isSelected = executionDate === cell.iso
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        data-testid={`orders-v2-create-calendar-day-${cell.iso}`}
                        onClick={() => selectExecutionDate(cell.iso)}
                        className={[
                          'h-9 rounded-control border text-sm transition',
                          isSelected
                            ? 'border-primary bg-primary text-white'
                              : !isContractAccepted
                                ? 'border-amber-500/55 bg-amber-500/10 text-ink hover:border-amber-500/80 hover:bg-amber-500/16'
                                : 'border-emerald-500/60 bg-emerald-500/12 text-ink font-medium hover:border-emerald-500/85 hover:bg-emerald-500/18',
                        ].join(' ')}
                      >
                        {cell.dayOfMonth}
                      </button>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
        ) : null}
        {isCalendarVisible ? (
          <div className="mt-3 flex flex-wrap gap-3 text-xs">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/55 bg-emerald-500/10 px-2 py-1 text-ink">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              {t('ordersV2.create.legendAccepted')}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface2 px-2 py-1 text-ink/80">
              <span className="h-2 w-2 rounded-full bg-ink/50" />
              {t('ordersV2.create.legendBlocked')}
            </span>
            {requiresCoordinatorExceptionApproval ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/50 bg-amber-500/10 px-2 py-1 text-ink">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                {t('ordersV2.create.legendExceptionUnlock')}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
    </>
  )
}
