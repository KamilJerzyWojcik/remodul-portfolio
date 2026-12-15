import { ApiError } from '../../../shared/api/apiClient'

export type SpecialistCreateFormErrors = {
  executorCompanyId?: string
  partnerId?: string
  location?: string
  sapNumber?: string
  executionDate?: string
  generic?: string
}

type TranslationFn = (key: string) => string

type ValidateSpecialistCreateFormArgs = {
  hasActiveContractExecutor: boolean
  executorCompanyId: string
  partnerId: string
  location: string
  sapNumber: string
  executionDate: string
  t: TranslationFn
}

const PARTNER_REQUIRED_MESSAGE = 'Partner jest wymagany.'

export function validateSpecialistCreateForm({
  hasActiveContractExecutor,
  executorCompanyId,
  partnerId,
  location,
  sapNumber,
  executionDate,
  t,
}: ValidateSpecialistCreateFormArgs): SpecialistCreateFormErrors {
  if (!hasActiveContractExecutor) {
    return { generic: t('ordersV2.create.activeContractRequired') }
  }

  const errors: SpecialistCreateFormErrors = {}

  if (!executorCompanyId) {
    errors.executorCompanyId = t('ordersV2.create.requiredField')
  }
  if (!partnerId) {
    errors.partnerId = PARTNER_REQUIRED_MESSAGE
  }
  if (!location.trim()) {
    errors.location = t('ordersV2.create.requiredField')
  }
  if (!sapNumber.trim()) {
    errors.sapNumber = t('ordersV2.create.requiredField')
  }
  if (!executionDate) {
    errors.executionDate = t('ordersV2.create.executionDateRequired')
  }

  return errors
}

export function hasSpecialistCreateFormErrors(errors: SpecialistCreateFormErrors): boolean {
  return Boolean(
    errors.executorCompanyId ||
    errors.partnerId ||
    errors.location ||
    errors.sapNumber ||
    errors.executionDate ||
    errors.generic
  )
}

export function mapSpecialistCreateSubmitError(
  error: unknown,
  t: TranslationFn,
): { errors: SpecialistCreateFormErrors; shouldOpenCalendar: boolean } {
  if (!(error instanceof ApiError)) {
    return {
      errors: { generic: 'UNKNOWN_ERROR' },
      shouldOpenCalendar: false,
    }
  }

  if (error.code === 'VALIDATION_EXECUTION_DATE_NOT_ALLOWED') {
    return {
      errors: { executionDate: t('ordersV2.create.dateUnavailable') },
      shouldOpenCalendar: true,
    }
  }

  if (error.code === 'VALIDATION_ACTIVE_CONTRACT_REQUIRED') {
    return {
      errors: { generic: t('ordersV2.create.activeContractRequired') },
      shouldOpenCalendar: false,
    }
  }

  if (error.code === 'VALIDATION_REQUIRED_FIELD') {
    const executorFieldError = error.fieldErrors.find((item) => item.field === 'executorCompanyId')
    const partnerFieldError = error.fieldErrors.find((item) => item.field === 'partnerId')
    const locationFieldError = error.fieldErrors.find((item) => item.field === 'location')
    const sapFieldError = error.fieldErrors.find((item) => item.field === 'sapNumber')
    const executionDateFieldError = error.fieldErrors.find((item) => item.field === 'executionDate')
    const hasMappedFieldError =
      Boolean(executorFieldError) ||
      Boolean(partnerFieldError) ||
      Boolean(locationFieldError) ||
      Boolean(sapFieldError) ||
      Boolean(executionDateFieldError)

    return {
      errors: {
        executorCompanyId: executorFieldError ? t('ordersV2.create.requiredField') : undefined,
        partnerId: partnerFieldError ? PARTNER_REQUIRED_MESSAGE : undefined,
        location: locationFieldError ? t('ordersV2.create.requiredField') : undefined,
        sapNumber: sapFieldError ? t('ordersV2.create.requiredField') : undefined,
        executionDate: executionDateFieldError ? t('ordersV2.create.executionDateRequired') : undefined,
        generic: hasMappedFieldError ? undefined : error.code ?? 'UNKNOWN_ERROR',
      },
      shouldOpenCalendar: Boolean(executionDateFieldError),
    }
  }

  return {
    errors: { generic: error.code ?? 'UNKNOWN_ERROR' },
    shouldOpenCalendar: false,
  }
}
