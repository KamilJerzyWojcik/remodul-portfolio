import { expect, test } from '@playwright/test'
import { apiAuthHeaders } from './helpers/apiSession'
import {
  API_BASE_URL,
  createOrderBySpecialist,
  isoDateFromOffset,
  loginApi,
  loginUi,
  prepareCoordinatorFixture,
  seedCompleteForemanWorkDocumentationData,
  uploadSignedModernizationProtocolAsPartner,
} from './helpers/coordinator'

test('Koordynator: dokumenty i platnosc domykaja zlecenie zgodnie z procesem', async ({ page, request }) => {
  const fixture = await prepareCoordinatorFixture(request)
  const specialistToken = await loginApi(request, fixture.specialistLogin, fixture.specialistPassword)
  const coordinatorToken = await loginApi(request, fixture.coordinatorLogin, fixture.coordinatorPassword)

  const orderId = await createOrderBySpecialist(request, specialistToken, fixture.contractorTenantId, fixture.partnerId, {
    executionDate: isoDateFromOffset(fixture.todayIsoDate, 13),
    sapNumber: 'SAP-DOCS-01',
    location: 'Gdansk, ul. Dokumentowa 5',
    completeTechnicalData: true,
  })
  const additionalAttachmentResponse = await request.post(
    `${API_BASE_URL}/api/orders-v2/orders/${orderId}/technical-evidence/additional-files`,
    {
      headers: await apiAuthHeaders(specialistToken),
      multipart: {
        file: {
          name: 'additional-technical.pdf',
          mimeType: 'application/pdf',
          buffer: Buffer.from('%PDF-1.4\n%%EOF'),
        },
      },
    },
  )
  expect(additionalAttachmentResponse.status()).toBe(200)
  const additionalAttachmentState = await additionalAttachmentResponse.json() as {
    stageData?: {
      dataCollection?: {
        specialistTechnical?: {
          additionalTechnicalAttachments?: Array<{ attachmentId: string }>
        }
      }
    }
  }
  const additionalAttachmentId =
    additionalAttachmentState.stageData?.dataCollection?.specialistTechnical?.additionalTechnicalAttachments?.[0]?.attachmentId
  expect(additionalAttachmentId).toBeTruthy()
  const additionalDocumentKey = `technical-additional-${additionalAttachmentId!.replaceAll('-', '')}`

  const readyForExecutionResponse = await request.put(
    `${API_BASE_URL}/api/orders-v2/orders/${orderId}/stages/ZbieranieInformacji`,
    {
      headers: await apiAuthHeaders(coordinatorToken),
      data: {
        estimatedAmount: '2900',
        foremanWorkerId: fixture.foremanWorkerId,
        workerIds: [fixture.foremanWorkerId],
      },
    },
  )
  expect(readyForExecutionResponse.status()).toBe(200)

  await loginUi(page, fixture.coordinatorLogin, fixture.coordinatorPassword)
  await page.goto(`/orders-v2/orders/${orderId}`)

  await expect(page.getByTestId('coordinator-flow-page')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-step-execution-handoff')).toBeVisible()
  await page.getByTestId('coordinator-flow-start-execution').click()
  await expect(page.getByTestId('coordinator-flow-step-work-documentation-review')).toBeVisible()
  const stepInstruction = page.getByTestId('coordinator-flow-step-instruction')
  await expect(stepInstruction).toBeVisible()
  await expect(stepInstruction).toHaveClass(/tone-info/)
  await page.getByTestId('theme-toggle').click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(stepInstruction).toBeVisible()
  await expect(stepInstruction).toHaveClass(/tone-info/)
  await page.getByTestId('theme-toggle').click()
  await expect(page.locator('html')).not.toHaveClass(/dark/)

  await seedCompleteForemanWorkDocumentationData(request, orderId)
  await page.reload()

  await expect(page.getByTestId('coordinator-flow-step-work-documentation-review')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-generate-work-documentation')).toBeEnabled()
  const generateResponse = await Promise.all([
    page.waitForResponse((response) =>
      response.request().method() === 'POST'
      && response.url().includes(`/api/orders-v2/orders/${orderId}/work-documentation/generated-pdf/generate`),
    ),
    page.getByTestId('coordinator-flow-generate-work-documentation').click(),
  ]).then((values) => values[0])
  expect(generateResponse.ok()).toBeTruthy()
  await expect(page.getByTestId('coordinator-flow-download-current-pdf')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-approve-work-documentation')).toBeEnabled()
  await page.getByTestId('coordinator-flow-approve-work-documentation').click()
  await expect(page.getByTestId('coordinator-flow-mark-execution-done')).toBeDisabled()
  await expect(page.getByTestId('coordinator-flow-modernization-protocol-generate')).toBeEnabled()
  await expect(page.getByTestId('coordinator-flow-step-instruction')).toHaveClass(/tone-info/)

  await page.getByTestId('coordinator-flow-modernization-protocol-generate').click()
  await expect(page.getByTestId('coordinator-flow-modernization-protocol-download-generated')).toBeVisible()

  await uploadSignedModernizationProtocolAsPartner(request, {
    orderId,
    partnerLogin: fixture.partnerLogin,
    partnerPassword: fixture.partnerPassword,
  })
  await page.reload()

  await expect(page.getByTestId('coordinator-flow-step-work-documentation-review')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-modernization-protocol-approve')).toBeEnabled()
  await page.getByTestId('coordinator-flow-modernization-protocol-approve').click()
  await expect(page.getByTestId('coordinator-flow-mark-execution-done')).toBeEnabled()
  const markExecutionDoneResponse = await Promise.all([
    page.waitForResponse((response) =>
      response.request().method() === 'POST'
      && response.url().includes(`/api/orders-v2/orders/${orderId}/transitions/MarkExecutionDone`),
    ),
    page.getByTestId('coordinator-flow-mark-execution-done').click(),
  ]).then((values) => values[0])
  expect(markExecutionDoneResponse.ok()).toBeTruthy()
  await expect(page.getByTestId('coordinator-flow-step-invoice')).toBeVisible()

  await page.goto(`/orders-v2/orders/${orderId}/work-documentation`)
  await expect(page).toHaveURL(new RegExp(`/orders-v2/orders/${orderId}/work-documentation$`))
  await expect(page.getByTestId('orders-v2-work-documentation-sealed-banner')).toBeVisible()
  await expect(page.getByTestId('orders-v2-work-documentation-download-sealed-pdf')).toBeVisible()
  await expect(page.getByTestId('orders-v2-work-documentation-generate-pdf')).toHaveCount(0)
  await expect(page.getByTestId('orders-v2-work-documentation-approve')).toHaveCount(0)
  await page.getByTestId('orders-v2-work-documentation-back-link').click()
  await expect(page.getByTestId('coordinator-flow-step-invoice')).toBeVisible()

  await page.goto(`/orders-v2/orders/${orderId}/documents`)
  await expect(page.getByTestId('coordinator-documents-page')).toBeVisible()
  await expect(page.getByTestId('coordinator-documents-row-work-documentation-sealed')).toContainText('Finalny PDF dokumentacji prac')
  await expect(page.getByTestId(`coordinator-documents-row-${additionalDocumentKey}`)).toContainText('additional-technical.pdf')
  await expect(page.getByTestId('coordinator-documents-row-work-documentation-generated')).toHaveCount(0)
  await expect(page.getByTestId('coordinator-documents-download-work-documentation-sealed')).toBeVisible()
  const additionalDownloadResponse = await Promise.all([
    page.waitForResponse((response) =>
      response.request().method() === 'GET'
      && response.url().includes(`/api/orders-v2/orders/${orderId}/technical-evidence/additional-files/${additionalAttachmentId}`),
    ),
    page.getByTestId(`coordinator-documents-download-${additionalDocumentKey}`).click(),
  ]).then((values) => values[0])
  expect(additionalDownloadResponse.ok()).toBeTruthy()
  await page.goto(`/orders-v2/orders/${orderId}`)
  await expect(page.getByTestId('coordinator-flow-page')).toBeVisible()

  await expect(page.getByTestId('coordinator-flow-step-invoice')).toBeVisible()
  await page.getByTestId('coordinator-flow-mark-invoice-issued').click()
  await expect(page.getByTestId('coordinator-flow-step-payment-close')).toBeVisible()
  await page.getByTestId('coordinator-flow-close-order').click()
  await expect(page.getByTestId('coordinator-flow-completed-screen')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-completed-header')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-completed-back-to-list')).toHaveAttribute('href', '/orders-v2/coordinator')
  await expect(page.getByTestId('coordinator-flow-completed-documents')).toHaveAttribute('href', `/orders-v2/orders/${orderId}/documents`)
  await expect(page.getByTestId('coordinator-flow-completed-overview')).toHaveAttribute('href', `/orders-v2/orders/${orderId}/overview`)
  await expect(page.getByTestId('coordinator-flow-completed-context')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-completed-settlement')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-completed-documents-summary')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-completed-field-work')).toBeVisible()
  await expect(page.getByTestId('coordinator-flow-stepper')).toHaveCount(0)
  await expect(page.getByTestId('coordinator-flow-compact-stepper')).toHaveCount(0)
  await expect(page.getByTestId('coordinator-flow-overview-link')).toHaveCount(0)
  await expect(page.getByTestId('coordinator-flow-documents-link')).toHaveCount(0)
  await expect(page.getByTestId('coordinator-flow-mobile-overview-link')).toHaveCount(0)
  await expect(page.getByText('Gdansk, ul. Dokumentowa 5')).toHaveCount(1)
})
