import { expect, type Page } from '@playwright/test'

function toDisplayDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-')
  if (!year || !month || !day) {
    return isoDate
  }

  return `${day}.${month}.${year}`
}

export async function goToOrdersV2CreatePartnerStep(
  page: Page,
  options: {
    location: string
    sapNumber: string
  },
) {
  await page.getByTestId('orders-v2-create-location').fill(options.location)
  await page.getByTestId('orders-v2-create-sap-number').fill(options.sapNumber)
  await page.getByTestId('orders-v2-create-wizard-next').click()
  await expect(page.getByTestId('orders-v2-create-partner-search')).toBeVisible()
}

export async function goToOrdersV2CreateDateStep(
  page: Page,
  options: {
    partnerId: string
    location: string
    sapNumber: string
  },
) {
  await goToOrdersV2CreatePartnerStep(page, {
    location: options.location,
    sapNumber: options.sapNumber,
  })
  await page.getByTestId(`orders-v2-create-partner-option-${options.partnerId}`).click()
  await page.getByTestId('orders-v2-create-wizard-next').click()
  await expect(page.getByTestId('orders-v2-create-calendar')).toBeVisible()
}

export async function selectOrdersV2CreateExecutionDate(page: Page, isoDate: string) {
  const trigger = page.getByTestId('orders-v2-create-execution-date-trigger')
  if (await trigger.count()) {
    await trigger.click()
  }

  await page.getByTestId(`orders-v2-create-calendar-day-${isoDate}`).click()

  const selectedDate = page.getByTestId('orders-v2-create-execution-date')
  if (await selectedDate.count()) {
    await expect(selectedDate).toHaveText(toDisplayDate(isoDate))
  }

  await expect(page.getByTestId('orders-v2-create-calendar')).toBeVisible()
}

export async function submitOrdersV2CreateWizard(
  page: Page,
  options: {
    partnerId: string
    location: string
    sapNumber: string
    executionDateIso: string
    submitAction?: 'create' | 'draft'
  },
) {
  await goToOrdersV2CreateDateStep(page, {
    partnerId: options.partnerId,
    location: options.location,
    sapNumber: options.sapNumber,
  })
  await selectOrdersV2CreateExecutionDate(page, options.executionDateIso)
  await page
    .getByTestId(options.submitAction === 'draft' ? 'orders-v2-create-save-draft' : 'orders-v2-create-next')
    .click()
}
