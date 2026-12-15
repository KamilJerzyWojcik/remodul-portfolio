import { expect, test } from '@playwright/test'
import {
  clearServiceWorkerNotifications,
  deliverServiceWorkerPush,
  getCapturedServiceWorkerNotification,
  getServiceWorkerTestHooks,
  installServiceWorkerNotificationCapture,
  prepareServiceWorkerCdpProof,
} from './helpers/pwaCdp'

const orderId = '11111111-1111-1111-1111-111111111111'

test.describe('PWA service worker CDP proof', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/auth/me', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'UNAUTHENTICATED' }),
      })
    })
  })

  test('delivers coordinator push payloads to the service worker and shows safe notifications', async ({ context, page }) => {
    const proof = await prepareServiceWorkerCdpProof(context, page)
    await installServiceWorkerNotificationCapture(proof.worker)

    await deliverServiceWorkerPush(proof, {
      title: 'Nowe zlecenie',
      body: 'Otworz Remodul, aby zobaczyc szczegoly.',
      url: `/tasks/${orderId}?event=new-order`,
      tag: `order-${orderId}-orders_coordinator_alerts-NewOrder`,
      data: {
        kind: 'order_action_required',
        channel: 'orders_coordinator_alerts',
        orderId,
        eventKind: 'NewOrder',
        version: 'history-1',
        customerName: 'Nie powinno trafic do notification.data',
        rejectionNote: 'Nie powinno trafic do notification.data',
      },
    })

    await expect.poll(async () => await getCapturedServiceWorkerNotification(proof.worker)).toEqual(
      expect.objectContaining({
        title: 'Nowe zlecenie',
        options: expect.objectContaining({
          body: 'Otworz Remodul, aby zobaczyc szczegoly.',
          tag: `order-${orderId}-orders_coordinator_alerts-NewOrder`,
          data: expect.objectContaining({
            url: `/tasks/${orderId}?event=new-order`,
            kind: 'order_action_required',
            channel: 'orders_coordinator_alerts',
            orderId,
            eventKind: 'NewOrder',
            version: 'history-1',
          }),
        }),
      }),
    )

    const newOrderNotification = await getCapturedServiceWorkerNotification(proof.worker)
    expect(JSON.stringify(newOrderNotification)).not.toContain('Warszawa')
    expect(JSON.stringify(newOrderNotification)).not.toContain('seed.specialist')
    expect(JSON.stringify(newOrderNotification)).not.toContain('ZLV2-')
    expect(JSON.stringify(newOrderNotification)).not.toContain('Nie powinno trafic')

    await clearServiceWorkerNotifications(page)
    await installServiceWorkerNotificationCapture(proof.worker)
    await deliverServiceWorkerPush(proof, {
      title: 'Rezygnacja z zlecenia przez specjaliste',
      body: 'Otworz Remodul, aby zobaczyc szczegoly.',
      url: `/tasks/${orderId}?event=specialist-resigned`,
      tag: `order-${orderId}-orders_coordinator_alerts-SpecialistResigned`,
      data: {
        kind: 'order_action_required',
        channel: 'orders_coordinator_alerts',
        orderId,
        eventKind: 'SpecialistResigned',
      },
    })

    await expect.poll(async () => await getCapturedServiceWorkerNotification(proof.worker)).toEqual(
      expect.objectContaining({
        title: 'Rezygnacja z zlecenia przez specjaliste',
        options: expect.objectContaining({
          body: 'Otworz Remodul, aby zobaczyc szczegoly.',
          tag: `order-${orderId}-orders_coordinator_alerts-SpecialistResigned`,
          data: expect.objectContaining({
            url: `/tasks/${orderId}?event=specialist-resigned`,
            kind: 'order_action_required',
            channel: 'orders_coordinator_alerts',
            orderId,
            eventKind: 'SpecialistResigned',
          }),
        }),
      }),
    )
  })

  test('falls back safely for malformed push payloads', async ({ context, page }) => {
    const proof = await prepareServiceWorkerCdpProof(context, page)
    await installServiceWorkerNotificationCapture(proof.worker)

    await proof.client.send('ServiceWorker.deliverPushMessage', {
      origin: proof.origin,
      registrationId: proof.registrationId,
      data: 'not-json',
    })

    await expect.poll(async () => await getCapturedServiceWorkerNotification(proof.worker)).toEqual(
      expect.objectContaining({
        title: 'Remodul',
        options: expect.objectContaining({
          body: '',
          tag: 'remodul-release',
          data: expect.objectContaining({
            url: '/login',
          }),
        }),
      }),
    )
  })

  test('uses the live service worker notification target hook for coordinator deep links', async ({ context, page }) => {
    const proof = await prepareServiceWorkerCdpProof(context, page)
    await page.goto('/login')

    const hooks = await getServiceWorkerTestHooks(proof.worker)
    const result = await hooks.focusOrOpenNotificationTarget(
      `/tasks/${orderId}?event=specialist-resigned`,
      { existingClientUrl: `${proof.origin}/login` },
    )

    expect(result).toEqual({
      action: 'navigate',
      targetUrl: `/tasks/${orderId}?event=specialist-resigned`,
      matchedClientUrl: expect.stringMatching(/\/login$/),
    })
  })
})
