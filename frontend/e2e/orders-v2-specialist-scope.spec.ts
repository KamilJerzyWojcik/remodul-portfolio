import { expect, test } from '@playwright/test'
import { apiGet, loginApi } from './helpers/apiSession'
import {
  API_BASE_URL,
  createOrderBySpecialist,
  isoDateFromOffset,
  prepareCoordinatorFixture,
} from './helpers/coordinator'

type OrderListItem = {
  orderId: string
  orderNumber: string
  createdBySpecialist?: {
    login: string
  } | null
}

test('orders-v2: specialist sees own orders and coordinator sees all contractor orders', async ({ request }) => {
  const fixture = await prepareCoordinatorFixture(request, { todayIsoDate: '2026-02-01' })
  const suffix = Date.now().toString().slice(-6)
  const secondSpecialistLogin = `specialist_peer_${suffix}`

  const seedPeer = await request.post(`${API_BASE_URL}/api/test/seed`, {
    data: {
      accounts: [
        {
          companyName: 'Klient Tenant',
          login: secondSpecialistLogin,
          password: 'HASLO-PEER',
          role: 'Client',
          status: 'Active',
        },
      ],
      ordersV2Profiles: [
        { login: secondSpecialistLogin, ordersRole: 'Specjalista', tenantLogin: fixture.clientOwnerLogin },
      ],
    },
  })
  expect(seedPeer.status()).toBe(204)

  const firstSpecialist = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const secondSpecialist = await loginApi(request, secondSpecialistLogin, 'HASLO-PEER')
  const coordinator = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)

  const firstOrderId = await createOrderBySpecialist(
    request,
    firstSpecialist,
    fixture.contractorTenantId,
    fixture.partnerId,
    {
      executionDate: isoDateFromOffset(fixture.todayIsoDate, 14),
      sapNumber: `SAP-SCOPE-A-${suffix}`,
      location: 'Warszawa, ul. Scope A 1',
    },
  )
  const secondOrderId = await createOrderBySpecialist(
    request,
    secondSpecialist,
    fixture.contractorTenantId,
    fixture.partnerId,
    {
      executionDate: isoDateFromOffset(fixture.todayIsoDate, 15),
      sapNumber: `SAP-SCOPE-B-${suffix}`,
      location: 'Warszawa, ul. Scope B 2',
    },
  )

  const firstListResponse = await apiGet(firstSpecialist, '/api/orders-v2/orders')
  expect(firstListResponse.status()).toBe(200)
  const firstRows = (await firstListResponse.json()) as OrderListItem[]
  expect(firstRows.map((row) => row.orderId)).toContain(firstOrderId)
  expect(firstRows.map((row) => row.orderId)).not.toContain(secondOrderId)
  expect(firstRows.find((row) => row.orderId === firstOrderId)?.createdBySpecialist?.login).toBe(fixture.specialistLogin)

  const secondListResponse = await apiGet(secondSpecialist, '/api/orders-v2/orders')
  expect(secondListResponse.status()).toBe(200)
  const secondRows = (await secondListResponse.json()) as OrderListItem[]
  expect(secondRows.map((row) => row.orderId)).toContain(secondOrderId)
  expect(secondRows.map((row) => row.orderId)).not.toContain(firstOrderId)

  const coordinatorListResponse = await apiGet(coordinator, '/api/orders-v2/orders')
  expect(coordinatorListResponse.status()).toBe(200)
  const coordinatorRows = (await coordinatorListResponse.json()) as OrderListItem[]
  expect(coordinatorRows.map((row) => row.orderId)).toEqual(expect.arrayContaining([firstOrderId, secondOrderId]))
})
