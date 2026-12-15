import { expect, test } from '@playwright/test'
import {
  configureCoordinatorCrewAndStartExecution,
  createCoordinatorWorker,
  createOrderBySpecialist,
  enableClientWarehouseTransport,
  loginApi,
  loginUi,
  prepareCoordinatorFixture,
  readFirstWarehouseObjectId,
  replaceWarehouseDeliveryObjects,
  saveWarehousemanReceiptSlot,
  seedForemanDuringShotsForExistingObject,
} from './helpers/coordinator'
import {
  approveK3AfterEvidenceAsCoordinator,
  completeDuringStepForForeman,
  submitK3AfterEvidenceForForeman,
} from './helpers/foremanWorkflow'

test('workDocumentation shows client warehouse objects from coordinator as during objects before foreman adds anything', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)

  const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
    executionDate: fixture.todayIsoDate,
    sapNumber: 'SAP-WORK_DOCUMENTATION-WAREHOUSE-1',
    location: 'Warszawa, Dokumentacja prac Warehouse 1',
    completeTechnicalData: false,
  })

  await enableClientWarehouseTransport(request, specialistToken, orderId, 'Regały suche x3')
  await replaceWarehouseDeliveryObjects(request, coordinatorToken, orderId, [{ name: 'Regały suche', quantity: 3 }])
  const worker = await createCoordinatorWorker(request, coordinatorToken, {
    firstName: 'Jan',
    lastName: 'Monter',
    phone: '+48 600 111 222',
    email: `work_documentation_warehouse_${Date.now()}@example.com`,
  })
  await configureCoordinatorCrewAndStartExecution(request, coordinatorToken, orderId, worker.workerId, [worker.workerId])

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  const realtimeNegotiated = page.waitForResponse(
    (response) => response.url().includes('/hubs/orders-v2/negotiate') && response.ok(),
  )
  await page.goto(`/orders-v2/orders/${orderId}/work-documentation`)
  await realtimeNegotiated

  const duringSection = page.getByTestId('orders-v2-work-documentation-during-section')
  await expect(duringSection).toBeVisible()
  await expect(duringSection.getByRole('button', { name: /Regały suche 1\/3/ })).toBeVisible()
  await expect(duringSection.getByRole('button', { name: /Regały suche 2\/3/ })).toBeVisible()
  await expect(duringSection.getByRole('button', { name: /Regały suche 3\/3/ })).toBeVisible()
  await expect(duringSection.getByText('Magazyn klienta')).toHaveCount(3)
  await expect(duringSection.getByText('Brak ujec')).toHaveCount(3)
})

test('workDocumentation keeps warehouse receipt section separate and updates live when warehouseman adds partial receipt photos', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)

  const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
    executionDate: fixture.todayIsoDate,
    sapNumber: 'SAP-WORK_DOCUMENTATION-WAREHOUSE-LIVE-1',
    location: 'Warszawa, Dokumentacja prac Warehouse Live 1',
    completeTechnicalData: false,
  })

  const warehouseman = await enableClientWarehouseTransport(request, specialistToken, orderId, 'Regał biały')
  await replaceWarehouseDeliveryObjects(request, coordinatorToken, orderId, ['Regał biały'])
  await configureCoordinatorCrewAndStartExecution(
    request,
    coordinatorToken,
    orderId,
    fixture.foremanWorkerId,
    [fixture.foremanWorkerId],
  )

  const objectId = await readFirstWarehouseObjectId(request, coordinatorToken, orderId)
  const foremanToken = await loginApi(request, fixture.foremanActorLogin, fixture.foremanActorPassword)
  const duringObject = await seedForemanDuringShotsForExistingObject(
    request,
    coordinatorToken,
    foremanToken,
    orderId,
    objectId,
    ['front', 'left', 'right', 'back'],
  )
  await completeDuringStepForForeman(request, {
    foremanToken,
    orderId,
    objects: [duringObject],
    mutationIdSuffix: `warehouse-live-${Date.now()}`,
  })
  await submitK3AfterEvidenceForForeman(request, {
    foremanToken,
    orderId,
    clientMediaIdPrefix: `warehouse-live-${Date.now()}`,
  })
  await approveK3AfterEvidenceAsCoordinator(request, {
    coordinatorToken,
    orderId,
    note: 'Koordynator zatwierdza K3 przed odbiorem magazyniera',
    mutationIdSuffix: `warehouse-live-${Date.now()}`,
  })

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto(`/orders-v2/orders/${orderId}/work-documentation`)

  const getCard = () => page.getByTestId('orders-v2-work-documentation-during-object')
  const card = getCard()
  await expect(card).toBeVisible()
  await card.click()
  await expect(card).toContainText(/4\/4/)

  const warehousemanToken = await loginApi(request, warehouseman.warehousemanLogin, warehouseman.warehousemanPassword)
  await saveWarehousemanReceiptSlot(request, warehousemanToken, orderId, objectId, 'front')
  await expect(getCard()).toContainText(/1\/5/, { timeout: 15_000 })

  await saveWarehousemanReceiptSlot(request, warehousemanToken, orderId, objectId, 'left')
  await expect(getCard()).toContainText(/2\/5/, { timeout: 15_000 })
})
