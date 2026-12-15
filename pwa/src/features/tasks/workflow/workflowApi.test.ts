import { afterEach, describe, expect, test, vi } from 'vitest'

function createJsonErrorResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  })
}

function createPlainErrorResponse(status: number, body = 'error') {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/plain',
    },
  })
}

function createCsrfResponse() {
  return new Response(JSON.stringify({ csrfToken: 'csrf-test' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

function toUrl(input: string | URL | Request) {
  return typeof input === 'string' ? input : input instanceof Request ? input.url : input.toString()
}

function createApiFetchMock(response: () => Response): typeof fetch {
  return vi.fn(async (input: string | URL | Request) => (
    toUrl(input).endsWith('/api/auth/csrf') ? createCsrfResponse() : response()
  )) as unknown as typeof fetch
}

function findEndpointCall(fetchMock: ReturnType<typeof vi.fn>, path: string) {
  return fetchMock.mock.calls.find(([input]) => toUrl(input as string | URL | Request).endsWith(path))
}

describe('workflowApi binary errors', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  test('preserves AUTH_INVALID code for upload content errors', async () => {
    const fetchMock = createApiFetchMock(() =>
      createJsonErrorResponse(401, {
        code: 'AUTH_INVALID',
        message: 'Auth invalid.',
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { uploadForemanMediaContent } = await import('./workflowApi')

    await expect(
      uploadForemanMediaContent('order-1',
        'media-1',
        new Blob(['image'], { type: 'image/jpeg' }),
      ),
    ).rejects.toMatchObject({
      status: 401,
      code: 'AUTH_INVALID',
    })
  })

  test('preserves session-loss code for preview download errors', async () => {
    const fetchMock = createApiFetchMock(() =>
      createJsonErrorResponse(401, {
        code: 'AUTH_INVALID',
        message: 'Auth invalid.',
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { downloadForemanMediaPreview } = await import('./workflowApi')

    await expect(
      downloadForemanMediaPreview('order-1', 'media-1', 'image/jpeg'),
    ).rejects.toMatchObject({
      status: 401,
      code: 'AUTH_INVALID',
    })
  })

  test('falls back to status-only ApiError when binary error body is not json', async () => {
    const fetchMock = createApiFetchMock(() => createPlainErrorResponse(500))
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { uploadForemanMediaContent } = await import('./workflowApi')

    await expect(
      uploadForemanMediaContent('order-1',
        'media-1',
        new Blob(['image'], { type: 'image/jpeg' }),
      ),
    ).rejects.toMatchObject({
      status: 500,
      code: undefined,
    })
  })

  test('completeBeforeMediaReplacement sends the replacement payload expected by backend', async () => {
    const fetchMock = createApiFetchMock(() =>
      new Response('null', {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { completeBeforeMediaReplacement } = await import('./workflowApi')

    await completeBeforeMediaReplacement('order-1',
      'media-new-1',
      {
        clientMediaId: 'start-work-worksite-local-2',
        replaceTargetMediaId: 'media-old-1',
        tags: {
          mainTag: { kind: 'preset', value: 'punkt-demontazu' },
          additionalTags: [{ kind: 'custom', value: 'po_poprawce' }],
        },
      },
      'mutation-1',
    )

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/orders-v2/orders/order-1/foreman-media/media-new-1/complete-replacement',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          mutationId: 'mutation-1',
          replacementMediaId: 'media-old-1',
          tagKind: 'preset',
          tagValue: 'punkt-demontazu',
          additionalTags: [{ kind: 'custom', value: 'po_poprawce' }],
        }),
      }),
    )
  })

  test('submitAfterWorkflow sends active media ids to the after submit endpoint', async () => {
    const fetchMock = createApiFetchMock(() =>
      new Response('null', {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { submitAfterWorkflow } = await import('./workflowApi')

    await submitAfterWorkflow('order-1',
      ['after-room-after-demolition-1', 'after-work-area-after-1'],
      'after-submit-1',
    )

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/orders-v2/orders/order-1/foreman-workflow/after/submit',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          activeClientMediaIds: ['after-room-after-demolition-1', 'after-work-area-after-1'],
          mutationId: 'after-submit-1',
        }),
      }),
    )
  })

  test('finalizeAfterWorkflow calls the backend finalize endpoint', async () => {
    const fetchMock = createApiFetchMock(() =>
      new Response('null', {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { finalizeAfterWorkflow } = await import('./workflowApi')

    await finalizeAfterWorkflow('order-1', 'after-finalize-1')

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/orders-v2/orders/order-1/foreman-workflow/finalize',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          mutationId: 'after-finalize-1',
        }),
      }),
    )
  })

  test('upsertDuringObject sends the object payload expected by backend', async () => {
    const fetchMock = createApiFetchMock(() =>
      new Response('null', {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { upsertDuringObject } = await import('./workflowApi')

    await upsertDuringObject('order-1', {
      objectId: 'object-1',
      name: 'Skraplacz 4',
      isClientWarehouse: true,
      isMissingOnStore: true,
    }, 'mutation-during-object-1')

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/orders-v2/orders/order-1/foreman-workflow/during/objects',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          objectId: 'object-1',
          name: 'Skraplacz 4',
          isClientWarehouse: true,
          isMissingOnStore: true,
          mutationId: 'mutation-during-object-1',
        }),
      }),
    )
  })

  test('listWarehouseDeliveryObjectCatalog calls the Orders catalog endpoint for PWA', async () => {
    const fetchMock = createApiFetchMock(() =>
      new Response(JSON.stringify([
        { name: 'Klimatyzacja', defaultQuantity: 1 },
        { name: 'Agregat chłodniczy', defaultQuantity: 1 },
      ]), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { listWarehouseDeliveryObjectCatalog } = await import('./workflowApi')

    await expect(listWarehouseDeliveryObjectCatalog()).resolves.toEqual([
      { name: 'Klimatyzacja', defaultQuantity: 1 },
      { name: 'Agregat chłodniczy', defaultQuantity: 1 },
    ])

    const [, init] = findEndpointCall(
      fetchMock as ReturnType<typeof vi.fn>,
      '/api/orders-v2/warehouse-delivery-object-catalog',
    ) ?? []

    expect(init).toEqual(expect.objectContaining({
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    }))
    expect((init?.headers as Headers).get('X-Remodul-Surface')).toBe('pwa')
  })

  test('upsertDuringShot sends the slot payload expected by backend', async () => {
    const fetchMock = createApiFetchMock(() =>
      new Response('null', {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { upsertDuringShot } = await import('./workflowApi')

    await upsertDuringShot('order-1',
      'object-1',
      'front',
      {
        clientPhotoId: 'during-front-1',
        mediaId: 'media-front-1',
      },
      'mutation-during-shot-1',
    )

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/orders-v2/orders/order-1/foreman-workflow/during/objects/object-1/shots/front',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({
          clientPhotoId: 'during-front-1',
          mediaId: 'media-front-1',
          mutationId: 'mutation-during-shot-1',
        }),
      }),
    )
  })

  test('cancelDuringObject sends reason and mutation id to backend', async () => {
    const fetchMock = createApiFetchMock(() =>
      new Response('null', {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { cancelDuringObject } = await import('./workflowApi')

    await cancelDuringObject('order-1',
      'object-1',
      {
        reason: 'Klient nie udostepnil tego obiektu do demontazu.',
      },
      'mutation-during-cancel-1',
    )

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/orders-v2/orders/order-1/foreman-workflow/during/objects/object-1/cancel',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          reason: 'Klient nie udostepnil tego obiektu do demontazu.',
          mutationId: 'mutation-during-cancel-1',
        }),
      }),
    )
  })

  test('restoreDuringObject sends restore mutation id to backend', async () => {
    const fetchMock = createApiFetchMock(() =>
      new Response('null', {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { restoreDuringObject } = await import('./workflowApi')

    await restoreDuringObject('order-1', 'object-1', 'mutation-during-restore-1')

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/orders-v2/orders/order-1/foreman-workflow/during/objects/object-1/restore',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          mutationId: 'mutation-during-restore-1',
        }),
      }),
    )
  })

  test('upsertDuringShot generates a bounded default mutationId even for long local ids', async () => {
    const fetchMock = createApiFetchMock(() =>
      new Response('null', {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { upsertDuringShot } = await import('./workflowApi')

    await upsertDuringShot('order-1',
      `object-${'x'.repeat(96)}`,
      'front',
      {
        clientPhotoId: `during-${'y'.repeat(128)}`,
        mediaId: 'media-front-1',
      },
    )

    const [, init] = findEndpointCall(
      fetchMock as ReturnType<typeof vi.fn>,
      '/api/orders-v2/orders/order-1/foreman-workflow/during/objects/object-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx/shots/front',
    ) ?? []
    const body = JSON.parse(String(init?.body))

    expect(body.mutationId).toMatch(/^during-shot-/)
    expect(body.mutationId.length).toBeLessThanOrEqual(100)
  })

  test('saveDuringCroGas sends measured payload expected by backend', async () => {
    const fetchMock = createApiFetchMock(() =>
      new Response('null', {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { saveDuringCroGas } = await import('./workflowApi')

    await saveDuringCroGas('order-1',
      {
        mode: 'measured',
        quantityKg: '12.3',
        nameplate: {
          clientPhotoId: 'cro-nameplate-1',
          mediaId: 'media-nameplate-1',
        },
        scaleWithCylinder: {
          clientPhotoId: 'cro-scale-1',
          mediaId: 'media-scale-1',
        },
      },
      'mutation-during-cro-1',
    )

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/orders-v2/orders/order-1/foreman-workflow/during/cro',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          mode: 'measured',
          quantityKg: '12.3',
          nameplate: {
            clientPhotoId: 'cro-nameplate-1',
            mediaId: 'media-nameplate-1',
          },
          scaleWithCylinder: {
            clientPhotoId: 'cro-scale-1',
            mediaId: 'media-scale-1',
          },
          mutationId: 'mutation-during-cro-1',
        }),
      }),
    )
  })

  test('clearDuringCroGas sends the clear payload expected by backend', async () => {
    const fetchMock = createApiFetchMock(() =>
      new Response('null', {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { clearDuringCroGas } = await import('./workflowApi')

    await clearDuringCroGas('order-1', 'mutation-during-cro-clear-1')

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/orders-v2/orders/order-1/foreman-workflow/during/cro/clear',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          mutationId: 'mutation-during-cro-clear-1',
        }),
      }),
    )
  })

  test('completeDuringWorkflow sends all object slots and CRO mode expected by backend', async () => {
    const fetchMock = createApiFetchMock(() =>
      new Response('null', {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { completeDuringWorkflow } = await import('./workflowApi')

    await completeDuringWorkflow('order-1',
      {
        objects: [
          {
            objectId: 'object-1',
            front: { clientPhotoId: 'front-1', mediaId: 'media-front-1' },
            left: { clientPhotoId: 'left-1', mediaId: 'media-left-1' },
            right: { clientPhotoId: 'right-1', mediaId: 'media-right-1' },
            back: { clientPhotoId: 'back-1', mediaId: 'media-back-1' },
            extraPhotos: [{ clientPhotoId: 'extra-1', mediaId: 'media-extra-1' }],
            isMissingOnStore: true,
          },
        ],
        croGas: {
          mode: 'deferred_to_coordinator',
          quantityKg: null,
          nameplate: null,
          scaleWithCylinder: null,
        },
      },
      'mutation-during-complete-1',
    )

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/orders-v2/orders/order-1/foreman-workflow/during/complete',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          objects: [
            {
              objectId: 'object-1',
              front: { clientPhotoId: 'front-1', mediaId: 'media-front-1' },
              left: { clientPhotoId: 'left-1', mediaId: 'media-left-1' },
              right: { clientPhotoId: 'right-1', mediaId: 'media-right-1' },
              back: { clientPhotoId: 'back-1', mediaId: 'media-back-1' },
              extraPhotos: [{ clientPhotoId: 'extra-1', mediaId: 'media-extra-1' }],
              isMissingOnStore: true,
            },
          ],
          croGas: {
            mode: 'deferred_to_coordinator',
            quantityKg: null,
            nameplate: null,
            scaleWithCylinder: null,
          },
          mutationId: 'mutation-during-complete-1',
        }),
      }),
    )
  })

  test('addForemanAdditionalNote sends the note endpoint and payload expected by backend', async () => {
    const fetchMock = createApiFetchMock(() =>
      new Response('null', {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.resetModules()

    const { addForemanAdditionalNote } = await import('./workflowApi')

    await addForemanAdditionalNote('order-1', {
      body: 'Uwaga na sufit',
      mutationId: 'foreman-note-1',
    })

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/orders-v2/orders/order-1/foreman-workflow/notes',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          body: 'Uwaga na sufit',
          mutationId: 'foreman-note-1',
        }),
      }),
    )
  })
})
