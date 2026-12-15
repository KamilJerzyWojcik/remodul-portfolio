import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '../../shared/api/apiClient'
import { useI18n } from '../../i18n/I18nProvider'
import { useAbortableEffect } from '../../shared/hooks/useAbortableEffect'
import { Button } from '../../shared/ui/Button'
import { Input } from '../../shared/ui/Input'
import { Select } from '../../shared/ui/Select'
import {
  WizardContainer,
  WizardStep,
  useWizardSteps,
} from '../../shared/ui/Wizard'
import {
  SpecialistExecutionDatePicker,
  type SpecialistExecutionDateCalendarVm,
  type SpecialistExecutionDateFormVm,
} from './create/SpecialistExecutionDatePicker'
import { useExecutionDateAvailability } from './create/useExecutionDateAvailability'
import { useSpecialistCreateForm } from './create/useSpecialistCreateForm'
import * as ordersV2Api from './ordersV2Api'
import { MapPin, Building2, FileText, Users, Hash, ChevronLeft } from 'lucide-react'
import { cn } from '../../lib/utils'

// ============================================================================
// Step Components
// ============================================================================

interface StepBasicInfoProps {
  t: (key: string) => string
  form: ReturnType<typeof useSpecialistCreateForm>
  executorCompanies: ordersV2Api.OrdersV2ExecutorCompany[]
  isLoading: boolean
  hasActiveContractExecutor: boolean
}

function StepBasicInfo({
  t,
  form,
  executorCompanies,
  isLoading,
  hasActiveContractExecutor,
}: StepBasicInfoProps) {
  return (
    <WizardStep>
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-ink">
            Podstawowe informacje
          </h2>
          <p className="mt-1 text-sm text-muted">
            Wybierz typ zlecenia i firme wykonawcza
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          {/* Order Type */}
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm font-medium text-ink">
              <FileText className="h-4 w-4 text-muted" />
              {t('ordersV2.create.orderType')}
            </label>
            <Select
              id="orders-v2-create-order-type"
              label={t('ordersV2.create.orderType')}
              testId="orders-v2-create-order-type"
              value={form.orderType}
              disabled
              onChange={() => undefined}
            >
              <option value="Demontaz">Demontaz</option>
            </Select>
          </div>

          {/* Executor Company */}
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm font-medium text-ink">
              <Building2 className="h-4 w-4 text-muted" />
              {t('ordersV2.create.contractor')}
            </label>
            <Select
              id="orders-v2-create-contractor"
              label={t('ordersV2.create.contractor')}
              testId="orders-v2-create-contractor"
              value={form.executorCompanyId}
              error={form.errors.executorCompanyId}
              disabled={isLoading || executorCompanies.length <= 1}
              onChange={(event) => form.setExecutorCompanyId(event.target.value)}
            >
              <option value="">{t('ordersV2.create.selectContractor')}</option>
              {executorCompanies.map((company) => (
                <option key={company.accountId} value={company.accountId}>
                  {company.companyName}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {!isLoading && !hasActiveContractExecutor && (
          <div
            data-testid="orders-v2-create-active-contract-required"
            className="rounded-lg border border-warning/30 bg-warning/5 p-4"
          >
            <p className="text-sm text-ink">
              {t('ordersV2.create.activeContractRequired')}
            </p>
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          {/* Location */}
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm font-medium text-ink">
              <MapPin className="h-4 w-4 text-muted" />
              {t('ordersV2.create.location')} *
            </label>
            <Input
              id="orders-v2-create-location"
              label={t('ordersV2.create.location')}
              testId="orders-v2-create-location"
              placeholder="np. Warszawa, ul. Marszalkowska 1"
              error={form.errors.location}
              value={form.location}
              onChange={(event) => form.setLocation(event.target.value)}
            />
          </div>

          {/* SAP Number */}
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm font-medium text-ink">
              <Hash className="h-4 w-4 text-muted" />
              {t('ordersV2.create.sapNumber')} *
            </label>
            <Input
              id="orders-v2-create-sap-number"
              label={t('ordersV2.create.sapNumber')}
              testId="orders-v2-create-sap-number"
              placeholder="np. SAP-2026-00001"
              error={form.errors.sapNumber}
              value={form.sapNumber}
              onChange={(event) => form.setSapNumber(event.target.value)}
            />
          </div>
        </div>
      </div>
    </WizardStep>
  )
}

interface StepPartnerProps {
  form: ReturnType<typeof useSpecialistCreateForm>
  partners: ordersV2Api.OrdersV2Partner[]
}

function StepPartner({ form, partners }: StepPartnerProps) {
  const [searchQuery, setSearchQuery] = useState('')

  const filteredPartners = useMemo(() => {
    if (!searchQuery.trim()) return partners
    const query = searchQuery.toLowerCase()
    return partners.filter(
      (p) =>
        p.firstName.toLowerCase().includes(query) ||
        p.lastName.toLowerCase().includes(query)
    )
  }, [partners, searchQuery])

  return (
    <WizardStep>
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-ink">
            Wybierz partnera
          </h2>
          <p className="mt-1 text-sm text-muted">
            Partner bedzie odpowiedzialny za realizacje zlecenia
          </p>
        </div>

        {/* Search */}
        <div className="relative">
          <Input
            id="partner-search"
            label="Szukaj partnera"
            testId="orders-v2-create-partner-search"
            placeholder="Szukaj partnera..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
          <Users className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        </div>

        {/* Partner list */}
        <div className="max-h-[300px] space-y-2 overflow-y-auto">
          {filteredPartners.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted">
              Nie znaleziono partnerow
            </div>
          ) : (
            filteredPartners.map((partner) => (
              <button
                key={partner.partnerId}
                type="button"
                data-testid={`orders-v2-create-partner-option-${partner.partnerId}`}
                onClick={() => form.setPartnerId(partner.partnerId)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg border p-4 text-left transition-colors',
                  form.partnerId === partner.partnerId
                    ? 'border-primary bg-primary/5 ring-1 ring-primary'
                    : 'border-border bg-surface hover:border-primary/50 hover:bg-surface-secondary'
                )}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-sm font-medium text-primary">
                  {partner.firstName[0]}
                  {partner.lastName[0]}
                </div>
                <div>
                  <p className="font-medium text-ink">
                    {partner.firstName} {partner.lastName}
                  </p>
                  {partner.email && (
                    <p className="text-sm text-muted">{partner.email}</p>
                  )}
                </div>
              </button>
            ))
          )}
        </div>

        {form.errors.partnerId && (
          <p className="text-sm text-error">{form.errors.partnerId}</p>
        )}
      </div>
    </WizardStep>
  )
}

interface StepDateProps {
  formVm: SpecialistExecutionDateFormVm
  calendarVm: SpecialistExecutionDateCalendarVm
}

function StepDate({ formVm, calendarVm }: StepDateProps) {
  return (
    <WizardStep>
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-ink">
            Termin realizacji
          </h2>
          <p className="mt-1 text-sm text-muted">
            Wybierz date realizacji zlecenia
          </p>
        </div>

        <SpecialistExecutionDatePicker
          formVm={{ ...formVm, calendarOpen: true }}
          calendarVm={calendarVm}
          alwaysExpanded
        />
      </div>
    </WizardStep>
  )
}

// ============================================================================
// Main Page Component
// ============================================================================

const WIZARD_STEPS = [
  { label: 'Dane podstawowe', description: 'Typ, lokalizacja' },
  { label: 'Partner', description: 'Wybor partnera' },
  { label: 'Termin', description: 'Data realizacji' },
]

export function OrdersV2SpecialistCreatePage() {
  const { t } = useI18n()
  const navigate = useNavigate()

  const [executorCompanies, setExecutorCompanies] = useState<ordersV2Api.OrdersV2ExecutorCompany[]>([])
  const [partners, setPartners] = useState<ordersV2Api.OrdersV2Partner[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const hasActiveContractExecutor = executorCompanies.length > 0

  const form = useSpecialistCreateForm({
    t,
    hasActiveContractExecutor,
    createOrderV2: ordersV2Api.createOrderV2,
    transitionOrderV2: ordersV2Api.transitionOrderV2,
    navigateToDetails: (orderId) => navigate(`/orders-v2/orders/${orderId}`),
  })

  const availabilityState = useExecutionDateAvailability({
    executorCompanyId: form.executorCompanyId,
    executionDate: form.executionDate,
    calendarMonthOffset: form.calendarMonthOffset,
    getOrderDateAvailability: ordersV2Api.getOrderDateAvailability,
  })

  // Wizard step validation
  const validateStep = (step: number): boolean => {
    if (step === 0) {
      // Validate basic info
      const hasLocation = form.location.trim().length > 0
      const hasSapNumber = form.sapNumber.trim().length > 0
      const hasExecutor = !!form.executorCompanyId

      if (!hasLocation) {
        form.setErrors((prev) => ({ ...prev, location: t('ordersV2.create.requiredField') }))
      }
      if (!hasSapNumber) {
        form.setErrors((prev) => ({ ...prev, sapNumber: t('ordersV2.create.requiredField') }))
      }
      if (!hasExecutor) {
        form.setErrors((prev) => ({ ...prev, executorCompanyId: t('ordersV2.create.requiredField') }))
      }

      return hasLocation && hasSapNumber && hasExecutor
    }

    if (step === 1) {
      // Validate partner selection
      const hasPartner = !!form.partnerId

      if (!hasPartner) {
        form.setErrors((prev) => ({ ...prev, partnerId: t('ordersV2.create.requiredField') }))
      }

      return hasPartner
    }

    return true
  }

  const wizard = useWizardSteps({
    totalSteps: 3,
    validateStep,
  })

  useAbortableEffect((signal) => {

    const load = async () => {
      const [companies, activePartners] = await Promise.all([
        ordersV2Api.listExecutorCompanies(),
        ordersV2Api.listPartners(),
      ])

      if (signal.aborted) return
      setExecutorCompanies(companies)
      setPartners(activePartners)

      if (companies.length === 1) {
        form.setExecutorCompanyId(companies[0].accountId)
      }
      setIsLoading(false)
    }

    load().catch((error: unknown) => {
      if (signal.aborted) return
      const nextError = error instanceof ApiError ? error.code ?? 'UNKNOWN_ERROR' : 'UNKNOWN_ERROR'
      form.setErrors({ generic: nextError })
      setIsLoading(false)
    })
  }, [])

  const formVm = useMemo<SpecialistExecutionDateFormVm>(
    () => ({
      executionDate: form.executionDate,
      formattedExecutionDate: form.formattedExecutionDate,
      error: form.errors.executionDate,
      calendarOpen: form.calendarOpen,
      calendarMonthOffset: form.calendarMonthOffset,
      toggleCalendar: form.toggleCalendar,
      showPreviousCalendarWindow: form.showPreviousCalendarWindow,
      showNextCalendarWindow: form.showNextCalendarWindow,
      selectExecutionDate: form.selectExecutionDate,
    }),
    [
      form.calendarMonthOffset,
      form.calendarOpen,
      form.errors.executionDate,
      form.executionDate,
      form.formattedExecutionDate,
      form.selectExecutionDate,
      form.showNextCalendarWindow,
      form.showPreviousCalendarWindow,
      form.toggleCalendar,
    ],
  )

  const calendarVm = useMemo<SpecialistExecutionDateCalendarVm>(
    () => ({
      t,
      calendarMonths: availabilityState.calendarMonths,
      disabledDates: availabilityState.disabledDates,
      requiresCoordinatorExceptionApproval: availabilityState.requiresCoordinatorExceptionApproval,
      isAvailabilityLoading: availabilityState.isAvailabilityLoading,
      availabilityError: availabilityState.availabilityError,
    }),
    [
      availabilityState.availabilityError,
      availabilityState.calendarMonths,
      availabilityState.disabledDates,
      availabilityState.isAvailabilityLoading,
      availabilityState.requiresCoordinatorExceptionApproval,
      t,
    ],
  )

  const handleStepClick = (step: number) => {
    if (step < wizard.currentStep) {
      void wizard.goToStep(step)
    }
  }

  const handlePreviousStep = () => {
    void wizard.prevStep()
  }

  const handleNextStep = () => {
    void wizard.nextStep()
  }

  const handleSubmit = () => {
    void form.submit('next')
  }

  const handleSaveDraft = () => {
    void form.submit('draft')
  }

  return (
    <div data-testid="orders-v2-specialist-create-page" className="min-h-screen bg-canvas py-8">
      {/* Back button */}
      <div className="mx-auto mb-6 max-w-3xl px-4">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => navigate(-1)}
          className="gap-1"
        >
          <ChevronLeft className="h-4 w-4" />
          Wstecz
        </Button>
      </div>

      <WizardContainer
        title={t('ordersV2.create.title')}
        subtitle="Wypelnij formularz aby utworzyc nowe zlecenie"
        steps={WIZARD_STEPS}
        currentStep={wizard.currentStep}
        onStepClick={handleStepClick}
        className="px-4"
      >
        {/* Step content */}
        {wizard.currentStep === 0 && (
          <StepBasicInfo
            t={t}
            form={form}
            executorCompanies={executorCompanies}
            isLoading={isLoading}
            hasActiveContractExecutor={hasActiveContractExecutor}
          />
        )}

        {wizard.currentStep === 1 && (
            <StepPartner form={form} partners={partners} />
        )}

        {wizard.currentStep === 2 && (
            <StepDate formVm={formVm} calendarVm={calendarVm} />
        )}

        {/* Error banner */}
        {form.errors.generic && (
          <div
            data-testid="orders-v2-create-error"
            role="alert"
            className="mt-4 rounded-lg border border-error/30 bg-error/5 p-4 text-sm text-error"
          >
            {form.errors.generic}
          </div>
        )}

        {/* Navigation */}
        <div className="mt-8 flex items-center justify-between border-t border-border pt-6">
          <div className="flex gap-2">
            {wizard.currentStep > 0 && (
              <Button
                type="button"
                variant="ghost"
                onClick={handlePreviousStep}
                disabled={form.isSubmitting}
              >
                Wstecz
              </Button>
            )}
          </div>

          <div className="flex gap-2">
            {wizard.currentStep === wizard.totalSteps - 1 ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  testId="orders-v2-create-save-draft"
                  disabled={form.isSubmitting}
                  onClick={handleSaveDraft}
                >
                  Zapisz roboczo
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  testId="orders-v2-create-next"
                  loading={form.isSubmitting}
                  onClick={handleSubmit}
                >
                  Utworz zlecenie
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="primary"
                testId="orders-v2-create-wizard-next"
                onClick={handleNextStep}
                disabled={form.isSubmitting || wizard.isValidating}
              >
                Dalej
              </Button>
            )}
          </div>
        </div>
      </WizardContainer>
    </div>
  )
}
