import { useMemo, useState } from 'react'
import {
  hasSpecialistCreateFormErrors,
  mapSpecialistCreateSubmitError,
  type SpecialistCreateFormErrors,
  validateSpecialistCreateForm,
} from './specialistCreateValidation'
import { formatDisplayDate } from './specialistCreateCalendar'
import type { OrdersV2State } from '../ordersV2Api'
import type { CreateOrdersV2OrderRequest } from '../ordersV2Api'

type TranslationFn = (key: string) => string

type SubmitMode = 'draft' | 'next'

type CreateOrderFn = (payload: CreateOrdersV2OrderRequest) => Promise<OrdersV2State>
type TransitionOrderFn = (orderId: string, action: string) => Promise<OrdersV2State>

type UseSpecialistCreateFormArgs = {
  t: TranslationFn
  hasActiveContractExecutor: boolean
  createOrderV2: CreateOrderFn
  transitionOrderV2: TransitionOrderFn
  navigateToDetails: (orderId: string) => void
}

export function useSpecialistCreateForm({
  t,
  hasActiveContractExecutor,
  createOrderV2,
  transitionOrderV2,
  navigateToDetails,
}: UseSpecialistCreateFormArgs) {
  const orderType = 'Demontaz'
  const [executorCompanyId, setExecutorCompanyIdState] = useState('')
  const [partnerId, setPartnerIdState] = useState('')
  const [location, setLocationState] = useState('')
  const [sapNumber, setSapNumberState] = useState('')
  const [executionDate, setExecutionDateState] = useState('')
  const [errors, setErrors] = useState<SpecialistCreateFormErrors>({})
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [calendarMonthOffset, setCalendarMonthOffset] = useState(0)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const formattedExecutionDate = useMemo(() => formatDisplayDate(executionDate), [executionDate])

  function setExecutorCompanyId(value: string) {
    setExecutorCompanyIdState(value)
    setErrors((previous) => ({ ...previous, executorCompanyId: undefined }))
  }

  function setPartnerId(value: string) {
    setPartnerIdState(value)
    setErrors((previous) => ({ ...previous, partnerId: undefined }))
  }

  function setLocation(value: string) {
    setLocationState(value)
    setErrors((previous) => ({ ...previous, location: undefined }))
  }

  function setSapNumber(value: string) {
    setSapNumberState(value)
    setErrors((previous) => ({ ...previous, sapNumber: undefined }))
  }

  function selectExecutionDate(value: string) {
    setExecutionDateState(value)
    setErrors((previous) => ({ ...previous, executionDate: undefined }))
  }

  function toggleCalendar() {
    setCalendarOpen((value) => !value)
  }

  function openCalendar() {
    setCalendarOpen(true)
  }

  function showPreviousCalendarWindow() {
    setCalendarMonthOffset((value) => Math.max(0, value - 1))
  }

  function showNextCalendarWindow() {
    setCalendarMonthOffset((value) => value + 1)
  }

  async function submit(mode: SubmitMode) {
    setErrors({})

    const validationErrors = validateSpecialistCreateForm({
      hasActiveContractExecutor,
      executorCompanyId,
      partnerId,
      location,
      sapNumber,
      executionDate,
      t,
    })

    if (hasSpecialistCreateFormErrors(validationErrors)) {
      setErrors(validationErrors)
      if (validationErrors.executionDate) {
        openCalendar()
      }
      return
    }

    setIsSubmitting(true)
    try {
      const created = await createOrderV2({
        orderType,
        executorCompanyId,
        partnerId,
        location,
        sapNumber,
        executionDate,
      })

      if (mode === 'next') {
        await transitionOrderV2(created.orderId, 'SubmitMinimumData')
      }

      navigateToDetails(created.orderId)
    } catch (error: unknown) {
      const result = mapSpecialistCreateSubmitError(error, t)
      setErrors(result.errors)
      if (result.shouldOpenCalendar) {
        openCalendar()
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return {
    orderType,
    executorCompanyId,
    partnerId,
    location,
    sapNumber,
    executionDate,
    formattedExecutionDate,
    errors,
    calendarOpen,
    calendarMonthOffset,
    isSubmitting,
    setErrors,
    setExecutorCompanyId,
    setPartnerId,
    setLocation,
    setSapNumber,
    selectExecutionDate,
    toggleCalendar,
    openCalendar,
    showPreviousCalendarWindow,
    showNextCalendarWindow,
    submit,
  }
}
