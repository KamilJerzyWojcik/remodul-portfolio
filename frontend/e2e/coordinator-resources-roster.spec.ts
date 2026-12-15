import { expect, test } from '@playwright/test'
import {
  createCoordinatorWorker,
  createOrderBySpecialist,
  isoDateFromOffset,
  loginApi,
  loginUi,
  prepareCoordinatorFixture,
} from './helpers/coordinator'

test('Koordynator: katalog pracownikow nie pokazuje gotowych ekip ani sugestii obsady', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const suffix = Date.now().toString().slice(-6)

  const actionableOrderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
    executionDate: isoDateFromOffset(fixture.todayIsoDate, 9),
    sapNumber: `SAP-ROSTER-${suffix}`,
    location: 'Warszawa, ul. Rosterowa 9',
    completeTechnicalData: true,
  })

  const workerA = await createCoordinatorWorker(request, coordinatorToken, {
    firstName: 'Ala',
    lastName: 'Monter',
    phone: '+48 700 111 222',
    email: `roster_a_${suffix}@example.com`,
  })
  const workerB = await createCoordinatorWorker(request, coordinatorToken, {
    firstName: 'Jan',
    lastName: 'Brygadzista',
    phone: '+48 700 111 223',
    email: `roster_b_${suffix}@example.com`,
  })

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)

  await page.goto('/orders-v2/coordinator/personnel/workers')
  await expect(page.getByTestId('orders-v2-coordinator-workers-page')).toBeVisible()
  await expect(page.getByTestId(`orders-v2-worker-row-roster_a_${suffix}@example.com`)).toBeVisible()
  await expect(page.getByTestId(`orders-v2-worker-row-roster_b_${suffix}@example.com`)).toBeVisible()
  await expect(page.getByTestId('orders-v2-workers-presets')).toHaveCount(0)
  await expect(page.getByTestId(`orders-v2-worker-use-in-crew-roster_a_${suffix}@example.com`)).toHaveCount(0)
  await expect(page.getByText('ordersV2.personnel.roster.presets.pair')).toHaveCount(0)

  await page.goto('/orders-v2/coordinator/personnel/subcontractors')
  await expect(page.getByTestId('orders-v2-coordinator-subcontractors-page')).toBeVisible()
  await expect(page.getByTestId(`orders-v2-subcontractor-row-${fixture.subcontractorEmail}`)).toBeVisible()
  await expect(page.getByTestId(`orders-v2-subcontractor-use-in-crew-${fixture.subcontractorEmail}`)).toHaveCount(0)

  await page.goto(`/orders-v2/orders/${actionableOrderId}`)
  await expect(page.getByTestId('coordinator-flow-step-estimate')).toBeVisible()
  await page.getByTestId('coordinator-flow-estimated-amount').fill('2100')
  await page.getByTestId('coordinator-flow-estimate-save').click()
  await expect(page.getByTestId('coordinator-flow-step-crew-assignment')).toBeVisible()
  await page.getByTestId('coordinator-flow-crew-edit-open').click()
  await expect(page.getByTestId('coordinator-flow-worker-search')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-worker-card-' + workerA.workerId)).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-worker-card-' + workerB.workerId)).toBeVisible()
})
