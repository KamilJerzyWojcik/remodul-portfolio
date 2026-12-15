import { useState } from 'react'
import { useI18n } from '../../i18n/I18nProvider'
import { useAbortableEffect } from '../../shared/hooks/useAbortableEffect'
import { Button } from '../../shared/ui/Button'
import { Card } from '../../shared/ui/Card'
import { Input } from '../../shared/ui/Input'
import { isApiError } from '../auth/authErrors'
import type { ForemanAvailabilityItem, ForemanListItem } from './contractorForemenApi'
import * as contractorForemenApi from './contractorForemenApi'

export function ContractorForemenPage() {
  const { t } = useI18n()
  const [foremen, setForemen] = useState<ForemanListItem[] | null>(null)
  const [availability, setAvailability] = useState<ForemanAvailabilityItem[] | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [availabilityError, setAvailabilityError] = useState<string | null>(null)

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [availabilityDate, setAvailabilityDate] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [isLoadingAvailability, setIsLoadingAvailability] = useState(false)
  useAbortableEffect((signal) => {
    contractorForemenApi
      .listForemen()
      .then((items) => {
        if (signal.aborted) return
        setForemen(items)
      })
      .catch(() => {
        if (signal.aborted) return
        setForemen([])
      })
  }, [])

  async function refreshForemen() {
  const items = await contractorForemenApi.listForemen()
    setForemen(items)
  }

  return (
    <Card testId="contractor-foremen-page">
      <div className="text-sm text-muted">{t('dashboard.contractor.kicker')}</div>
      <h1 className="mt-2 text-xl font-semibold text-ink">{t('contractor.foremen.title')}</h1>

      <section className="mt-8" id="contractor-foremen-list">
        <form
          className="mt-4 grid gap-3 rounded-surface border border-border bg-surface2 p-4 md:grid-cols-4"
          onSubmit={async (e) => {
            e.preventDefault()
            setActionError(null)
            setIsCreating(true)

            try {
              await contractorForemenApi.createForeman({ firstName, lastName, phone })
              setFirstName('')
              setLastName('')
              setPhone('')
              await refreshForemen()
            } catch {
              setActionError(t('contractor.foremen.errors.generic'))
            } finally {
              setIsCreating(false)
            }
          }}
        >
          <Input
            id="contractorForemanFirstName"
            testId="contractor-foreman-first-name"
            label={t('contractor.foremen.form.firstName')}
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
          />
          <Input
            id="contractorForemanLastName"
            testId="contractor-foreman-last-name"
            label={t('contractor.foremen.form.lastName')}
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
          />
          <Input
            id="contractorForemanPhone"
            testId="contractor-foreman-phone"
            label={t('contractor.foremen.form.phone')}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />

          <div className="flex flex-col justify-end">
            <Button testId="contractor-foreman-submit" type="submit" disabled={isCreating}>
              {t('contractor.foremen.form.submit')}
            </Button>
          </div>

          {actionError ? (
            <div
              data-testid="contractor-foreman-error"
              role="alert"
              className="md:col-span-4 rounded-control border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-500"
            >
              {actionError}
            </div>
          ) : null}
        </form>

        <div className="mt-6 overflow-auto rounded-surface border border-border">
          <table data-testid="contractor-foremen-table" className="min-w-full text-left text-sm">
            <thead className="bg-surface2 text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">{t('contractor.foremen.table.fullName')}</th>
                <th className="px-4 py-3 font-medium">{t('contractor.foremen.table.phone')}</th>
              </tr>
            </thead>
            <tbody>
              {(foremen ?? []).map((f) => (
                <tr
                  key={f.foremanId}
                  data-testid="contractor-foreman-row"
                  data-foreman-id={f.foremanId}
                  data-full-name={f.fullName}
                  className="border-t border-border"
                >
                  <td className="px-4 py-3 text-ink">{f.fullName}</td>
                  <td className="px-4 py-3 text-ink">{f.phone}</td>
                </tr>
              ))}

              {foremen?.length === 0 ? (
                <tr className="border-t border-border">
                  <td className="px-4 py-8 text-center text-muted" colSpan={2}>
                    {t('contractor.foremen.table.empty')}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-8">
        <div className="text-sm font-medium text-ink">{t('contractor.availability.title')}</div>

        <div className="mt-4 grid gap-3 rounded-surface border border-border bg-surface2 p-4 md:grid-cols-3">
          <Input
            id="availabilityDate"
            testId="contractor-availability-date"
            type="date"
            label={t('contractor.availability.date')}
            value={availabilityDate}
            onChange={(e) => setAvailabilityDate(e.target.value)}
          />

          <div className="flex items-end">
            <Button
              type="button"
              testId="contractor-availability-check"
              disabled={!availabilityDate || isLoadingAvailability}
              onClick={async () => {
                if (!availabilityDate) return
                setAvailabilityError(null)
                setIsLoadingAvailability(true)

                try {
                  const items = await contractorForemenApi.listAvailability(availabilityDate)
                  setAvailability(items)
                } catch (err: unknown) {
                  if (isApiError(err) && err.code === 'INVALID_DATE') {
                    setAvailabilityError(t('contractor.availability.errors.invalidDate'))
                  } else {
                    setAvailabilityError(t('contractor.availability.errors.generic'))
                  }
                  setAvailability([])
                } finally {
                  setIsLoadingAvailability(false)
                }
              }}
            >
              {t('contractor.availability.check')}
            </Button>
          </div>

          {availabilityError ? (
            <div
              data-testid="contractor-availability-error"
              role="alert"
              className="md:col-span-3 rounded-control border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-500"
            >
              {availabilityError}
            </div>
          ) : null}
        </div>

        <div className="mt-6 overflow-auto rounded-surface border border-border">
          <table data-testid="contractor-availability-table" className="min-w-full text-left text-sm">
            <thead className="bg-surface2 text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">{t('contractor.foremen.table.fullName')}</th>
                <th className="px-4 py-3 font-medium">{t('contractor.availability.selectable')}</th>
              </tr>
            </thead>
            <tbody>
              {(availability ?? []).map((a) => (
                <tr
                  key={a.foremanId}
                  data-testid="contractor-availability-row"
                  data-foreman-id={a.foremanId}
                  data-selectable={String(a.selectable)}
                  data-full-name={a.fullName}
                  className="border-t border-border"
                >
                  <td className="px-4 py-3 text-ink">{a.fullName}</td>
                  <td className="px-4 py-3 text-ink">
                    {a.selectable ? t('contractor.availability.available') : t('contractor.availability.unavailable')}
                  </td>
                </tr>
              ))}

              {availability?.length === 0 ? (
                <tr className="border-t border-border">
                  <td className="px-4 py-8 text-center text-muted" colSpan={2}>
                    {t('contractor.availability.table.empty')}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </Card>
  )
}

