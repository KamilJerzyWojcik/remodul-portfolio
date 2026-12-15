import { describe, expect, it } from 'vitest'
import { ApiError } from '../../../shared/api/apiClient'
import {
  mapSpecialistCreateSubmitError,
  validateSpecialistCreateForm,
} from './specialistCreateValidation'

const t = (key: string) => key

describe('validateSpecialistCreateForm', () => {
  it('returns generic error when there is no active contract executor', () => {
    expect(
      validateSpecialistCreateForm({
        hasActiveContractExecutor: false,
        executorCompanyId: '',
        partnerId: '',
        location: '',
        sapNumber: '',
        executionDate: '',
        t,
      }),
    ).toEqual({
      generic: 'ordersV2.create.activeContractRequired',
    })
  })

  it('returns field errors for missing required values', () => {
    expect(
      validateSpecialistCreateForm({
        hasActiveContractExecutor: true,
        executorCompanyId: '',
        partnerId: '',
        location: '   ',
        sapNumber: '',
        executionDate: '',
        t,
      }),
    ).toEqual({
      executorCompanyId: 'ordersV2.create.requiredField',
      partnerId: 'Partner jest wymagany.',
      location: 'ordersV2.create.requiredField',
      sapNumber: 'ordersV2.create.requiredField',
      executionDate: 'ordersV2.create.executionDateRequired',
    })
  })
})

describe('mapSpecialistCreateSubmitError', () => {
  it('opens calendar for execution date validation error', () => {
    const result = mapSpecialistCreateSubmitError(
      new ApiError('bad date', 400, 'VALIDATION_EXECUTION_DATE_NOT_ALLOWED'),
      t,
    )

    expect(result).toEqual({
      errors: {
        executionDate: 'ordersV2.create.dateUnavailable',
      },
      shouldOpenCalendar: true,
    })
  })

  it('maps validation required field errors to field messages', () => {
    const result = mapSpecialistCreateSubmitError(
      new ApiError('required', 400, 'VALIDATION_REQUIRED_FIELD', [
        { field: 'partnerId', message: 'required' },
        { field: 'executionDate', message: 'required' },
      ]),
      t,
    )

    expect(result).toEqual({
      errors: {
        executorCompanyId: undefined,
        partnerId: 'Partner jest wymagany.',
        location: undefined,
        sapNumber: undefined,
        executionDate: 'ordersV2.create.executionDateRequired',
        generic: undefined,
      },
      shouldOpenCalendar: true,
    })
  })

  it('returns unknown generic error for non-api failures', () => {
    const result = mapSpecialistCreateSubmitError(new Error('boom'), t)

    expect(result).toEqual({
      errors: {
        generic: 'UNKNOWN_ERROR',
      },
      shouldOpenCalendar: false,
    })
  })
})
