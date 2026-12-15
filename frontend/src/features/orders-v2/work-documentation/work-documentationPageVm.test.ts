import { buildWorkDocumentationPageVm } from './work-documentationPageVm'

describe('buildWorkDocumentationPageVm', () => {
  test('returns waiting placeholders when workflow data is missing', () => {
    const vm = buildWorkDocumentationPageVm({
      details: {
        orderId: 'order-1',
        orderNumber: 'ZL-1',
        executionDate: '2026-03-20',
        location: 'Warszawa',
        clientCompanyName: 'Klient Tenant',
        contractorCompanyName: 'Wykonawca Tenant',
        formStage: 'WRealizacji',
        businessStatus: 'WRealizacji',
        exceptionMode: false,
        awaitingExceptionDecision: false,
        subcontractorAssigned: true,
      },
      workflow: null,
    })

    expect(vm.completeness).toBe('waiting')
    expect(vm.bannerKey).toBe('ordersV2.workDocumentation.banner.waiting')
    expect(vm.clientCompanyName).toBe('Klient Tenant')
    expect(vm.contractorCompanyName).toBe('Wykonawca Tenant')
    expect(vm.beforeSection.photos).toHaveLength(0)
    expect(vm.duringSection.objects).toHaveLength(0)
    expect(vm.additionalNotes).toHaveLength(0)
    expect(vm.afterSection.photos).toHaveLength(0)
    expect(vm.canDecideBefore).toBe(false)
    expect(vm.canDecideAfter).toBe(false)
  })

  test('maps before, during and after media into page sections', () => {
    const vm = buildWorkDocumentationPageVm({
      details: {
        orderId: 'order-2',
        orderNumber: 'ZL-2',
        executionDate: '2026-03-21',
        location: 'Lodz',
        clientCompanyName: 'Client A',
        contractorCompanyName: 'Contractor B',
        formStage: 'WRealizacji',
        businessStatus: 'WRealizacji',
        exceptionMode: false,
        awaitingExceptionDecision: false,
        subcontractorAssigned: true,
        stageData: {
          initialization: {
            location: 'Lodz',
            sapNumber: 'SAP-1',
            partnerId: 'partner-1',
            specialistAccountId: 'spec-1',
          },
          dataCollection: {
            specialistTechnical: {
              keysLocation: '',
              oldTechnologyPdf: '',
              newTechnologyPdf: '',
              workGuidelines: '',
              copperInstallationScope: '',
              aggregatesLocation: '',
              crewWorkLimitations: '',
              itemsToTake: '',
              itemsToWarehouse: '',
              additionalInformation: '',
              complete: false,
            },
            coordinatorCrew: {
              subcontractorId: null,
              delegated: false,
              estimatedAmount: '2500',
              foreman: 'Jan',
              workers: 'Jan',
              foremanWorkerId: 'worker-1',
              workerIds: ['worker-1'],
              crewStatus: 'Completed',
              complete: true,
              collectGasForCro: true,
            },
          },
          execution: {
            demolitionAmount: '2500',
            workDocumentationPdf: '',
            workDocumentationFileName: '',
            workDocumentationStoredPath: '',
            executionStartedAt: null,
            executionDoneAt: null,
          },
          invoice: {
            invoiceIssued: '',
            workDocumentationPdf: '',
            workDocumentationFileName: '',
            workDocumentationStoredPath: '',
          },
        },
      },
      workflow: {
        orderId: 'order-2',
        foremanWorkflowStatus: 'W_REALIZACJI',
        stepStatuses: { before: 'done', during: 'in_progress', after: 'todo' },
        nextAction: 'ContinueDuring',
        foremanCompletionState: 'in_progress',
        beforePartnerConfirmation: { status: 'confirmed', sentAt: null, confirmedAt: null },
        beforeApproval: { state: 'approved', submittedAt: null, approvedByRole: 'Koordynator', approvedAt: null },
        beforeAttempts: [
          {
            attemptNumber: 1,
            status: 'approved',
            submittedAt: '2026-03-20T08:00:00.000Z',
            decidedAt: '2026-03-20T08:15:00.000Z',
            decidedByRole: 'Partner',
            decisionNote: null,
            photos: [
              {
                mediaId: 'before-1',
                context: 'before',
                clientMediaId: 'client-before-1',
                tagKind: 'preset',
                tagValue: 'Wejscie',
                additionalTags: [{ kind: 'room', value: 'Klatka A' }],
                storedPath: null,
                previewUrl: '/before-1.jpg',
                contentType: 'image/jpeg',
                size: 128,
                completedAt: '2026-03-20T08:00:00.000Z',
              },
            ],
          },
        ],
        workflowProgress: { version: 1, currentStep: 'during', steps: [], availableActions: ['confirm_before'] },
        mediaSummary: { total: 2, before: 1, during: 1, after: 0, issueTowar: 0, issueScope: 0, latest: [] },
        beforePhotos: [
          {
            mediaId: 'before-1',
            context: 'before',
            clientMediaId: 'client-before-1',
            tagKind: 'preset',
            tagValue: 'Wejscie',
            additionalTags: [{ kind: 'room', value: 'Klatka A' }],
            storedPath: null,
            previewUrl: '/before-1.jpg',
            contentType: 'image/jpeg',
            size: 128,
            completedAt: '2026-03-20T08:00:00.000Z',
          },
        ],
        duringObjects: [
          {
            objectId: 'obj-1',
            name: 'Szafa RACK',
            createdAt: '2026-03-20T08:10:00.000Z',
            isClientWarehouse: true,
            tag: 'Magazyn klienta',
            statusLabel: 'Do wysyłki (magazyn klienta)',
            shots: {
              front: { status: 'done', mediaId: 'shot-front', clientMediaId: 'front', previewUrl: '/front.jpg', storedPath: null, completedAt: null },
              left: { status: 'done', mediaId: 'shot-left', clientMediaId: 'left', previewUrl: '/left.jpg', storedPath: null, completedAt: null },
              right: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null },
              back: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null },
            },
            warehouseReceiptSeries: {
              status: 'in_progress',
              completedSlots: 2,
              totalSlots: 5,
            },
            warehouseReceiptSlots: [
              { slotKey: 'front', mediaId: 'receipt-front', previewUrl: '/receipt-front.jpg', status: 'complete', completedAt: '2026-03-20T08:20:00.000Z' },
              { slotKey: 'left', mediaId: 'receipt-left', previewUrl: '/receipt-left.jpg', status: 'complete', completedAt: '2026-03-20T08:21:00.000Z' },
              { slotKey: 'right', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
              { slotKey: 'back', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
              { slotKey: 'nameplate', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
            ],
            extraPhotos: [{ mediaId: 'extra-1', clientMediaId: 'extra-1', previewUrl: '/extra.jpg', storedPath: null, completedAt: '2026-03-20T08:11:00.000Z' }],
          },
        ],
        additionalNotes: [
          {
            noteId: 'note-1',
            body: '<img onerror=alert(1)>\nDrugi wiersz',
            createdAt: '2026-03-20T08:30:00.000Z',
            addedByRole: 'Pracownik',
            mutationId: 'foreman-note-1',
          },
        ],
        croGas: {
          required: true,
          status: 'measured',
          quantityKg: '12.5',
          isBlockingDuringCompletion: false,
          blockingReason: null,
          photos: {
            nameplate: {
              mediaId: 'cro-nameplate-1',
              clientMediaId: 'cro-nameplate-client-1',
              previewUrl: '/cro-nameplate.jpg',
              storedPath: null,
              contentType: 'image/jpeg',
              completedAt: '2026-03-20T08:12:00.000Z',
            },
            scaleWithCylinder: {
              mediaId: 'cro-scale-1',
              clientMediaId: 'cro-scale-client-1',
              previewUrl: '/cro-scale.jpg',
              storedPath: null,
              contentType: 'image/jpeg',
              completedAt: '2026-03-20T08:13:00.000Z',
            },
          },
        },
        afterPhotos: [
          {
            mediaId: 'after-1',
            context: 'after',
            clientMediaId: 'client-after-1',
            tagKind: 'custom',
            tagValue: 'Final',
            additionalTags: [],
            storedPath: null,
            previewUrl: '/after-1.jpg',
            contentType: 'image/jpeg',
            size: 64,
            completedAt: '2026-03-20T09:00:00.000Z',
          },
        ],
      },
    })

    expect(vm.completeness).toBe('partial')
    expect(vm.bannerKey).toBe('ordersV2.workDocumentation.banner.waiting')
    expect(vm.clientCompanyName).toBe('Client A')
    expect(vm.contractorCompanyName).toBe('Contractor B')
    expect(vm.beforeSection.photos[0]).toMatchObject({ label: 'Wejscie', tags: ['Klatka A'] })
    expect(vm.beforeSection.photos[0].completedAt).toBe('2026-03-20T08:00:00.000Z')
    expect(vm.beforeAttempts).toHaveLength(1)
    expect(vm.beforeAttempts[0]).toMatchObject({
      attemptNumber: 1,
      statusKey: 'ordersV2.workDocumentation.beforeAttempts.status.approved',
      decidedByRole: 'Partner',
    })
    expect(vm.duringSection.objects).toHaveLength(1)
    expect(vm.duringSection.objects[0]).toMatchObject({
      isClientWarehouse: true,
      hasWarehouseReceiptSection: true,
      tag: 'Magazyn klienta',
      statusLabel: 'Do wysyłki (magazyn klienta)',
      completeness: 'partial',
    })
    expect(vm.duringSection.objects[0].demolitionSection.shotSlots.filter((slot) => slot.photo !== null)).toHaveLength(2)
    expect(vm.duringSection.objects[0].demolitionSection.extraPhotos).toHaveLength(1)
    expect(vm.duringSection.objects[0].demolitionSection.extraPhotos[0]).toMatchObject({ label: 'Zdjecie dodatkowe 1' })
    expect(vm.duringSection.objects[0].warehouseReceiptSection).not.toBeNull()
    expect(vm.duringSection.objects[0].warehouseReceiptSection?.photoCount).toMatchObject({ completed: 2, total: 5 })
    expect(vm.duringSection.objects[0].warehouseReceiptSection?.shotSlots[0].photo).toMatchObject({
      id: 'receipt-front',
      downloadPath: '/receipt-front.jpg',
    })
    expect(vm.additionalNotes).toEqual([
      {
        noteId: 'note-1',
        body: '<img onerror=alert(1)>\nDrugi wiersz',
        createdAt: '2026-03-20T08:30:00.000Z',
        addedByRole: 'Pracownik',
      },
    ])
    expect(vm.afterSection.photos[0]).toMatchObject({ label: 'Final' })
    expect(vm.beforeApprovedByRole).toBe('Koordynator')
    expect(vm.beforeApprovedAt).toBeNull()
    expect(vm.canDecideBefore).toBe(true)
    expect(vm.canDecideAfter).toBe(false)
    expect(vm.croSection).toMatchObject({
      required: true,
      status: 'measured',
      quantityKg: '12.5',
      canCoordinatorComplete: false,
    })
    expect(vm.croSection.photos).toHaveLength(2)
    expect(vm.croSection.photos[0]).toMatchObject({ label: 'Tabliczka znamionowa' })
    expect(vm.croSection.photos[0].photo).toMatchObject({ previewUrl: '/cro-nameplate.jpg' })
    expect(vm.croSection.photos[1]).toMatchObject({ label: 'Waga z butla' })
    expect(vm.croSection.photos[1].photo).toMatchObject({ previewUrl: '/cro-scale.jpg' })
  })

  test('does not allow before decisions when the workflow omits confirm_before', () => {
    const vm = buildWorkDocumentationPageVm({
      details: {
        orderId: 'order-3',
        orderNumber: 'ZL-3',
        executionDate: '2026-03-22',
        location: 'Poznan',
        clientCompanyName: 'Client C',
        contractorCompanyName: 'Contractor D',
        formStage: 'WRealizacji',
        businessStatus: 'WRealizacji',
        exceptionMode: false,
        awaitingExceptionDecision: false,
        subcontractorAssigned: true,
      },
      workflow: {
        orderId: 'order-3',
        foremanWorkflowStatus: 'W_REALIZACJI',
        stepStatuses: { before: 'done', during: 'in_progress', after: 'todo' },
        nextAction: 'ContinueDuring',
        foremanCompletionState: 'in_progress',
        beforePartnerConfirmation: { status: 'confirmed', sentAt: null, confirmedAt: null },
        beforeApproval: { state: 'pending', submittedAt: null, approvedByRole: null, approvedAt: null },
        beforeAttempts: [],
        workflowProgress: { version: 1, currentStep: 'during', steps: [], availableActions: [] },
        mediaSummary: { total: 0, before: 0, during: 0, after: 0, issueTowar: 0, issueScope: 0, latest: [] },
        beforePhotos: [],
        duringObjects: [],
        croGas: {
          required: false,
          status: 'not_required',
          quantityKg: null,
          isBlockingDuringCompletion: false,
          blockingReason: null,
          photos: {
            nameplate: null,
            scaleWithCylinder: null,
          },
        },
        afterPhotos: [],
      },
    })

    expect(vm.canDecideBefore).toBe(false)
  })

  test('allows coordinator after decisions when workflow exposes confirm_after and reject_after', () => {
    const vm = buildWorkDocumentationPageVm({
      details: {
        orderId: 'order-after',
        orderNumber: 'ZL-AFTER',
        executionDate: '2026-03-23',
        location: 'Warszawa',
        clientCompanyName: 'Client After',
        contractorCompanyName: 'Contractor After',
        formStage: 'WRealizacji',
        businessStatus: 'WRealizacji',
        exceptionMode: false,
        awaitingExceptionDecision: false,
        subcontractorAssigned: true,
      },
      workflow: {
        orderId: 'order-after',
        foremanWorkflowStatus: 'OCZEKUJE_AKCEPTACJI_KOORDYNATORA',
        stepStatuses: { before: 'done', during: 'done', after: 'submitted' },
        nextAction: 'OpenAfter',
        foremanCompletionState: 'in_progress',
        beforePartnerConfirmation: { status: 'confirmed', sentAt: null, confirmedAt: null },
        afterPartnerConfirmation: {
          status: 'pending',
          sentAt: '2026-03-23T10:00:00.000Z',
          confirmedAt: null,
          decisionNote: null,
          approvedByRole: null,
        },
        beforeApproval: { state: 'approved', submittedAt: null, approvedByRole: 'Koordynator', approvedAt: null },
        beforeAttempts: [],
        afterAttempts: [],
        workflowProgress: {
          version: 3,
          currentStep: 'after',
          steps: [],
          availableActions: ['confirm_after', 'reject_after'],
        },
        mediaSummary: { total: 2, before: 0, during: 0, after: 2, issueTowar: 0, issueScope: 0, latest: [] },
        beforePhotos: [],
        afterPhotos: [
          {
            mediaId: 'after-1',
            context: 'after',
            clientMediaId: 'after-room-after-demolition-1',
            tagKind: 'preset',
            tagValue: 'Lokal po demontażu',
            additionalTags: [],
            storedPath: null,
            previewUrl: '/after-1.jpg',
            contentType: 'image/jpeg',
            size: 128,
            completedAt: '2026-03-23T09:58:00.000Z',
          },
          {
            mediaId: 'after-2',
            context: 'after',
            clientMediaId: 'after-work-area-after-1',
            tagKind: 'preset',
            tagValue: 'Miejsce po pracach',
            additionalTags: [],
            storedPath: null,
            previewUrl: '/after-2.jpg',
            contentType: 'image/jpeg',
            size: 128,
            completedAt: '2026-03-23T09:59:00.000Z',
          },
        ],
      },
    })

    expect(vm.canDecideAfter).toBe(true)
    expect(vm.afterReviewState).toBe('pending')
    expect(vm.afterSection.photos.map((photo) => photo.label)).toEqual(['Lokal po demontażu', 'Miejsce po pracach'])
  })

  test('marks during object without any required shots as waiting', () => {
    const vm = buildWorkDocumentationPageVm({
      details: {
        orderId: 'order-empty-during',
        orderNumber: 'ZL-EMPTY',
        executionDate: '2026-03-29',
        location: 'Warszawa',
        clientCompanyName: 'Client Empty',
        contractorCompanyName: 'Contractor Empty',
        formStage: 'WRealizacji',
        businessStatus: 'WRealizacji',
        exceptionMode: false,
        awaitingExceptionDecision: false,
        subcontractorAssigned: true,
      },
      workflow: {
        orderId: 'order-empty-during',
        foremanWorkflowStatus: 'W_REALIZACJI',
        stepStatuses: { before: 'done', during: 'in_progress', after: 'todo' },
        nextAction: 'ContinueDuring',
        foremanCompletionState: 'in_progress',
        beforePartnerConfirmation: { status: 'confirmed', sentAt: null, confirmedAt: null },
        beforeApproval: { state: 'approved', submittedAt: null, approvedByRole: 'Koordynator', approvedAt: null },
        beforeAttempts: [],
        workflowProgress: { version: 1, currentStep: 'during', steps: [], availableActions: [] },
        mediaSummary: { total: 0, before: 0, during: 0, after: 0, issueTowar: 0, issueScope: 0, latest: [] },
        beforePhotos: [],
        duringObjects: [
          {
            objectId: 'obj-empty',
            name: 'Pusta szafa',
            createdAt: '2026-03-29T08:10:00.000Z',
            shots: {
              front: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null },
              left: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null },
              right: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null },
              back: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null },
            },
            warehouseReceiptSeries: {
              status: 'empty',
              completedSlots: 0,
              totalSlots: 5,
            },
            warehouseReceiptSlots: [
              { slotKey: 'front', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
              { slotKey: 'left', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
              { slotKey: 'right', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
              { slotKey: 'back', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
              { slotKey: 'nameplate', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
            ],
            extraPhotos: [],
          },
        ],
        croGas: {
          required: false,
          status: 'not_required',
          quantityKg: null,
          isBlockingDuringCompletion: false,
          blockingReason: null,
          photos: {
            nameplate: null,
            scaleWithCylinder: null,
          },
        },
        afterPhotos: [],
      },
    })

    expect(vm.duringSection.objects).toHaveLength(1)
    expect(vm.duringSection.objects[0]).toMatchObject({
      objectId: 'obj-empty',
      hasWarehouseReceiptSection: false,
      completeness: 'waiting',
    })
    expect(vm.duringSection.objects[0].demolitionSection.shotSlots.filter((slot) => slot.photo !== null)).toHaveLength(0)
    expect(vm.duringSection.objects[0].warehouseReceiptSection).toBeNull()
  })

  test('counts a missing-on-store object as complete without demolition or warehouse receipt sections', () => {
    const vm = buildWorkDocumentationPageVm({
      details: {
        orderId: 'order-missing-object',
        orderNumber: 'ZL-MISSING',
        executionDate: '2026-03-29',
        location: 'Warszawa',
        clientCompanyName: 'Client Missing',
        contractorCompanyName: 'Contractor Missing',
        formStage: 'WRealizacji',
        businessStatus: 'WRealizacji',
        exceptionMode: false,
        awaitingExceptionDecision: false,
        subcontractorAssigned: true,
      },
      workflow: {
        orderId: 'order-missing-object',
        foremanWorkflowStatus: 'W_REALIZACJI',
        stepStatuses: { before: 'done', during: 'in_progress', after: 'todo' },
        nextAction: 'ContinueDuring',
        foremanCompletionState: 'in_progress',
        beforePartnerConfirmation: { status: 'confirmed', sentAt: null, confirmedAt: null },
        beforeApproval: { state: 'approved', submittedAt: null, approvedByRole: 'Koordynator', approvedAt: null },
        beforeAttempts: [],
        workflowProgress: { version: 1, currentStep: 'during', steps: [], availableActions: [] },
        mediaSummary: { total: 0, before: 0, during: 0, after: 0, issueTowar: 0, issueScope: 0, latest: [] },
        beforePhotos: [],
        duringObjects: [
          {
            objectId: 'obj-missing',
            name: 'Agregat z planu',
            createdAt: '2026-03-29T08:10:00.000Z',
            isClientWarehouse: true,
            isMissingOnStore: true,
            tag: 'Magazyn klienta',
            statusLabel: 'Do wysyłki (magazyn klienta)',
            shots: {
              front: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null },
              left: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null },
              right: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null },
              back: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null },
            },
            warehouseReceiptSeries: {
              status: 'empty',
              completedSlots: 0,
              totalSlots: 5,
            },
            warehouseReceiptSlots: [
              { slotKey: 'front', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
              { slotKey: 'left', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
              { slotKey: 'right', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
              { slotKey: 'back', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
              { slotKey: 'nameplate', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
            ],
            extraPhotos: [],
          },
        ],
        croGas: {
          required: false,
          status: 'not_required',
          quantityKg: null,
          isBlockingDuringCompletion: false,
          blockingReason: null,
          photos: {
            nameplate: null,
            scaleWithCylinder: null,
          },
        },
        afterPhotos: [],
      },
    })

    expect(vm.duringSection.objects).toHaveLength(1)
    expect(vm.duringSection.objects[0]).toMatchObject({
      objectId: 'obj-missing',
      isMissingOnStore: true,
      missingOnStoreComment: 'Obiektu nie ma na sklepie',
      hasWarehouseReceiptSection: false,
      completeness: 'complete',
    })
    expect(vm.duringSection.objects[0].demolitionSection.photoCount).toEqual({ completed: 0, total: 0 })
    expect(vm.duringSection.objects[0].demolitionSection.shotSlots).toEqual([])
    expect(vm.duringSection.objects[0].demolitionSection.extraPhotos).toEqual([])
    expect(vm.duringSection.objects[0].warehouseReceiptSection).toBeNull()
    expect(vm.duringSection.completeness).toBe('complete')
  })

  test('maps cancelled-with-reason object as complete text block without photos', () => {
    const vm = buildWorkDocumentationPageVm({
      details: {
        orderId: 'order-cancelled-object',
        orderNumber: 'ZL-CANCELLED',
        executionDate: '2026-03-29',
        location: 'Warszawa',
        clientCompanyName: 'Client Cancelled',
        contractorCompanyName: 'Contractor Cancelled',
        formStage: 'WRealizacji',
        businessStatus: 'WRealizacji',
        exceptionMode: false,
        awaitingExceptionDecision: false,
        subcontractorAssigned: true,
      },
      workflow: {
        orderId: 'order-cancelled-object',
        foremanWorkflowStatus: 'W_REALIZACJI',
        stepStatuses: { before: 'done', during: 'in_progress', after: 'todo' },
        nextAction: 'ContinueDuring',
        foremanCompletionState: 'in_progress',
        beforePartnerConfirmation: { status: 'confirmed', sentAt: null, confirmedAt: null },
        beforeApproval: { state: 'approved', submittedAt: null, approvedByRole: 'Koordynator', approvedAt: null },
        beforeAttempts: [],
        workflowProgress: { version: 1, currentStep: 'during', steps: [], availableActions: [] },
        mediaSummary: { total: 0, before: 0, during: 0, after: 0, issueTowar: 0, issueScope: 0, latest: [] },
        beforePhotos: [],
        duringObjects: [
          {
            objectId: 'obj-cancelled',
            name: 'Agregat niedostepny',
            createdAt: '2026-03-29T08:10:00.000Z',
            completionMode: 'cancelled_with_reason',
            cancellationReason: 'Klient nie udostepnil obiektu do demontazu.',
            cancelledAt: '2026-03-29T08:20:00.000Z',
            cancelledByRole: 'podwykonawca',
            shots: {
              front: { status: 'done', mediaId: 'front-1', clientMediaId: 'front-1', previewUrl: '/front.jpg', storedPath: null, completedAt: '2026-03-29T08:11:00.000Z' },
              left: { status: 'done', mediaId: 'left-1', clientMediaId: 'left-1', previewUrl: '/left.jpg', storedPath: null, completedAt: '2026-03-29T08:12:00.000Z' },
              right: { status: 'done', mediaId: 'right-1', clientMediaId: 'right-1', previewUrl: '/right.jpg', storedPath: null, completedAt: '2026-03-29T08:13:00.000Z' },
              back: { status: 'done', mediaId: 'back-1', clientMediaId: 'back-1', previewUrl: '/back.jpg', storedPath: null, completedAt: '2026-03-29T08:14:00.000Z' },
            },
            extraPhotos: [
              {
                mediaId: 'extra-1',
                clientMediaId: 'extra-1',
                previewUrl: '/extra.jpg',
                storedPath: null,
                completedAt: '2026-03-29T08:15:00.000Z',
              },
            ],
          },
        ],
        croGas: {
          required: false,
          status: 'not_required',
          quantityKg: null,
          isBlockingDuringCompletion: false,
          blockingReason: null,
          photos: {
            nameplate: null,
            scaleWithCylinder: null,
          },
        },
        afterPhotos: [],
      },
    })

    expect(vm.duringSection.objects[0]).toMatchObject({
      objectId: 'obj-cancelled',
      isCancelledWithReason: true,
      cancellationReason: 'Klient nie udostepnil obiektu do demontazu.',
      cancellationMetaLabel: expect.any(String),
      completeness: 'complete',
    })
    expect(vm.duringSection.objects[0].cancellationMetaLabel).toContain('podwykonawca')
    expect(vm.duringSection.objects[0].cancellationMetaLabel).not.toContain('2026-03-29T08:20:00.000Z')
    expect(vm.duringSection.objects[0].demolitionSection.photoCount).toEqual({ completed: 0, total: 0 })
    expect(vm.duringSection.objects[0].demolitionSection.shotSlots).toEqual([])
    expect(vm.duringSection.objects[0].demolitionSection.extraPhotos).toEqual([])
    expect(vm.duringSection.completeness).toBe('complete')
  })

  test('counts only confirmed required shots in the during object progress', () => {
    const vm = buildWorkDocumentationPageVm({
      details: {
        orderId: 'order-during-one-of-four',
        orderNumber: 'ZL-ONE',
        executionDate: '2026-03-29',
        location: 'Warszawa',
        clientCompanyName: 'Client One',
        contractorCompanyName: 'Contractor One',
        formStage: 'WRealizacji',
        businessStatus: 'WRealizacji',
        exceptionMode: false,
        awaitingExceptionDecision: false,
        subcontractorAssigned: true,
      },
      workflow: {
        orderId: 'order-during-one-of-four',
        foremanWorkflowStatus: 'W_REALIZACJI',
        stepStatuses: { before: 'done', during: 'in_progress', after: 'todo' },
        nextAction: 'ContinueDuring',
        foremanCompletionState: 'in_progress',
        beforePartnerConfirmation: { status: 'confirmed', sentAt: null, confirmedAt: null },
        beforeApproval: { state: 'approved', submittedAt: null, approvedByRole: 'Koordynator', approvedAt: null },
        beforeAttempts: [],
        workflowProgress: { version: 1, currentStep: 'during', steps: [], availableActions: [] },
        mediaSummary: { total: 1, before: 0, during: 1, after: 0, issueTowar: 0, issueScope: 0, latest: [] },
        beforePhotos: [],
        duringObjects: [
          {
            objectId: 'obj-one',
            name: 'Szafa',
            createdAt: '2026-03-29T08:10:00.000Z',
            shots: {
              front: { status: 'done', mediaId: 'shot-front', clientMediaId: 'front', previewUrl: '/front.jpg', storedPath: null, completedAt: '2026-03-29T08:11:00.000Z', contentType: 'image/jpeg' },
              left: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null, contentType: null },
              right: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null, contentType: null },
              back: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null, contentType: null },
            },
            warehouseReceiptSeries: {
              status: 'empty',
              completedSlots: 0,
              totalSlots: 5,
            },
            warehouseReceiptSlots: [
              { slotKey: 'front', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
              { slotKey: 'left', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
              { slotKey: 'right', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
              { slotKey: 'back', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
              { slotKey: 'nameplate', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
            ],
            extraPhotos: [],
          },
        ],
        croGas: {
          required: false,
          status: 'not_required',
          quantityKg: null,
          isBlockingDuringCompletion: false,
          blockingReason: null,
          photos: {
            nameplate: null,
            scaleWithCylinder: null,
          },
        },
        afterPhotos: [],
      },
    })

    expect(vm.duringSection.objects).toHaveLength(1)
    expect(vm.duringSection.objects[0].completeness).toBe('partial')
    expect(vm.duringSection.objects[0].demolitionSection.photoCount).toMatchObject({
      completed: 1,
      total: 4,
    })
    expect(vm.duringSection.objects[0].demolitionSection.shotSlots[0].photo).toMatchObject({
      id: 'shot-front',
      previewUrl: '/front.jpg',
    })
  })

  test('keeps extra photos outside the required progress counter', () => {
    const vm = buildWorkDocumentationPageVm({
      details: {
        orderId: 'order-during-extra-only',
        orderNumber: 'ZL-EXTRA',
        executionDate: '2026-03-29',
        location: 'Warszawa',
        clientCompanyName: 'Client Extra',
        contractorCompanyName: 'Contractor Extra',
        formStage: 'WRealizacji',
        businessStatus: 'WRealizacji',
        exceptionMode: false,
        awaitingExceptionDecision: false,
        subcontractorAssigned: true,
      },
      workflow: {
        orderId: 'order-during-extra-only',
        foremanWorkflowStatus: 'W_REALIZACJI',
        stepStatuses: { before: 'done', during: 'in_progress', after: 'todo' },
        nextAction: 'ContinueDuring',
        foremanCompletionState: 'in_progress',
        beforePartnerConfirmation: { status: 'confirmed', sentAt: null, confirmedAt: null },
        beforeApproval: { state: 'approved', submittedAt: null, approvedByRole: 'Koordynator', approvedAt: null },
        beforeAttempts: [],
        workflowProgress: { version: 1, currentStep: 'during', steps: [], availableActions: [] },
        mediaSummary: { total: 1, before: 0, during: 1, after: 0, issueTowar: 0, issueScope: 0, latest: [] },
        beforePhotos: [],
        duringObjects: [
          {
            objectId: 'obj-extra',
            name: 'Szafa z dodatkowym',
            createdAt: '2026-03-29T08:10:00.000Z',
            shots: {
              front: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null, contentType: null },
              left: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null, contentType: null },
              right: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null, contentType: null },
              back: { status: 'missing', mediaId: null, clientMediaId: null, previewUrl: null, storedPath: null, completedAt: null, contentType: null },
            },
            warehouseReceiptSeries: {
              status: 'empty',
              completedSlots: 0,
              totalSlots: 5,
            },
            warehouseReceiptSlots: [
              { slotKey: 'front', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
              { slotKey: 'left', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
              { slotKey: 'right', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
              { slotKey: 'back', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
              { slotKey: 'nameplate', mediaId: null, previewUrl: null, status: 'empty', completedAt: null },
            ],
            extraPhotos: [
              { mediaId: 'extra-1', clientMediaId: 'extra-1', previewUrl: '/extra-1.jpg', storedPath: null, completedAt: '2026-03-29T08:15:00.000Z', contentType: 'image/jpeg' },
            ],
          },
        ],
        croGas: {
          required: false,
          status: 'not_required',
          quantityKg: null,
          isBlockingDuringCompletion: false,
          blockingReason: null,
          photos: {
            nameplate: null,
            scaleWithCylinder: null,
          },
        },
        afterPhotos: [],
      },
    })

    expect(vm.duringSection.objects).toHaveLength(1)
    expect(vm.duringSection.objects[0].demolitionSection.photoCount).toMatchObject({
      completed: 0,
      total: 4,
    })
    expect(vm.duringSection.objects[0].demolitionSection.extraPhotos).toHaveLength(1)
    expect(vm.duringSection.objects[0].demolitionSection.emptyMessageKey).toBeNull()
  })

  test('keeps rejected and pending PRZED attempts as ordered timeline cards', () => {
    const vm = buildWorkDocumentationPageVm({
      details: {
        orderId: 'order-4',
        orderNumber: 'ZL-4',
        executionDate: '2026-03-23',
        location: 'Poznan',
        clientCompanyName: 'Client Retry',
        contractorCompanyName: 'Contractor Retry',
        formStage: 'WRealizacji',
        businessStatus: 'WRealizacji',
        exceptionMode: false,
        awaitingExceptionDecision: false,
        subcontractorAssigned: true,
      },
      workflow: {
        orderId: 'order-4',
        foremanWorkflowStatus: 'OCZEKUJE_AKCEPTACJI_PARTNERA',
        stepStatuses: { before: 'submitted', during: 'blocked', after: 'blocked' },
        nextAction: 'WaitForPartner',
        foremanCompletionState: 'in_progress',
        beforePartnerConfirmation: { status: 'pending', sentAt: '2026-03-23T09:15:00.000Z', confirmedAt: null },
        beforeApproval: { state: 'pending', submittedAt: '2026-03-23T09:15:00.000Z', approvedByRole: null, approvedAt: null },
        beforeAttempts: [
          {
            attemptNumber: 2,
            status: 'pending',
            submittedAt: '2026-03-23T09:15:00.000Z',
            decidedAt: null,
            decidedByRole: null,
            decisionNote: null,
            photos: [
              {
                mediaId: 'before-2a',
                context: 'before',
                clientMediaId: 'before-2a',
                tagKind: 'preset',
                tagValue: 'Sala',
                additionalTags: [
                  { kind: 'custom', value: 'zaplecze' },
                  { kind: 'custom', value: 'tabliczka' },
                ],
                storedPath: null,
                previewUrl: '/before-2a.jpg',
                contentType: 'image/jpeg',
                size: 128,
                completedAt: '2026-03-23T09:10:00.000Z',
              },
            ],
          },
          {
            attemptNumber: 1,
            status: 'rejected',
            submittedAt: '2026-03-23T08:15:00.000Z',
            decidedAt: '2026-03-23T08:45:00.000Z',
            decidedByRole: 'Partner',
            decisionNote: 'Dodaj prosze dodatkowe zdjecia rogu instalacji',
            photos: [
              {
                mediaId: 'before-1a',
                context: 'before',
                clientMediaId: 'before-1a',
                tagKind: 'preset',
                tagValue: 'Rog instalacji',
                additionalTags: [],
                storedPath: null,
                previewUrl: '/before-1a.jpg',
                contentType: 'image/jpeg',
                size: 128,
                completedAt: '2026-03-23T08:10:00.000Z',
              },
            ],
          },
        ],
        workflowProgress: { version: 2, currentStep: 'before', steps: [], availableActions: [] },
        mediaSummary: { total: 2, before: 2, during: 0, after: 0, issueTowar: 0, issueScope: 0, latest: [] },
        beforePhotos: [],
        duringObjects: [],
        afterPhotos: [],
        croGas: {
          required: false,
          status: 'not_required',
          quantityKg: null,
          isBlockingDuringCompletion: false,
          blockingReason: null,
          photos: {
            nameplate: null,
            scaleWithCylinder: null,
          },
        },
      },
    })

    expect(vm.beforeAttempts).toHaveLength(2)
    expect(vm.beforeAttempts[0]).toMatchObject({
      attemptNumber: 2,
      statusKey: 'ordersV2.workDocumentation.beforeAttempts.status.pending',
    })
    expect(vm.beforeAttempts[0].photos[0]).toMatchObject({
      label: 'Sala',
      tags: ['zaplecze', 'tabliczka'],
    })
    expect(vm.beforeAttempts[1]).toMatchObject({
      attemptNumber: 1,
      statusKey: 'ordersV2.workDocumentation.beforeAttempts.status.rejected',
      decisionNote: 'Dodaj prosze dodatkowe zdjecia rogu instalacji',
    })
  })

  test('maps live before draft separately from immutable before attempts', () => {
    const vm = buildWorkDocumentationPageVm({
      details: {
        orderId: 'order-5',
        orderNumber: 'ZL-5',
        executionDate: '2026-03-23',
        location: 'Warszawa',
        clientCompanyName: 'Client Draft',
        contractorCompanyName: 'Contractor Draft',
        formStage: 'WRealizacji',
        businessStatus: 'WRealizacji',
        exceptionMode: false,
        awaitingExceptionDecision: false,
        subcontractorAssigned: true,
      },
      workflow: {
        orderId: 'order-5',
        foremanWorkflowStatus: 'W_REALIZACJI',
        stepStatuses: { before: 'in_progress', during: 'blocked', after: 'blocked' },
        nextAction: 'OpenBefore',
        foremanCompletionState: 'in_progress',
        beforePartnerConfirmation: {
          status: 'rejected',
          sentAt: '2026-03-23T08:15:00.000Z',
          confirmedAt: '2026-03-23T08:45:00.000Z',
          decisionNote: 'Dodaj prosze lepsze wejscie',
        },
        beforeApproval: {
          state: 'rejected',
          submittedAt: '2026-03-23T08:15:00.000Z',
          approvedByRole: null,
          approvedAt: null,
        },
        latestBeforeAttempt: {
          attemptNumber: 1,
          status: 'rejected',
          submittedAt: '2026-03-23T08:15:00.000Z',
          decidedAt: '2026-03-23T08:45:00.000Z',
          decidedByRole: 'Partner',
          decisionNote: 'Dodaj prosze lepsze wejscie',
          photos: [],
        },
        beforeAttempts: [
          {
            attemptNumber: 1,
            status: 'rejected',
            submittedAt: '2026-03-23T08:15:00.000Z',
            decidedAt: '2026-03-23T08:45:00.000Z',
            decidedByRole: 'Partner',
            decisionNote: 'Dodaj prosze lepsze wejscie',
            photos: [
              {
                mediaId: 'before-1a',
                context: 'before',
                clientMediaId: 'before-1a',
                tagKind: 'preset',
                tagValue: 'Wejscie',
                additionalTags: [],
                storedPath: null,
                previewUrl: '/before-1a.jpg',
                contentType: 'image/jpeg',
                size: 128,
                completedAt: '2026-03-23T08:10:00.000Z',
              },
            ],
          },
        ],
        beforeDraft: {
          attemptNumber: 2,
          status: 'rejected_resubmission',
          baseAttemptNumber: 1,
          photos: [
            {
              mediaId: 'before-draft-2a',
              context: 'before',
              clientMediaId: 'before-draft-2a',
              tagKind: 'preset',
              tagValue: 'Tabliczka',
              additionalTags: [{ kind: 'custom', value: 'na zywo' }],
              storedPath: null,
              previewUrl: '/before-draft-2a.jpg',
              contentType: 'image/jpeg',
              size: 256,
              completedAt: '2026-03-23T08:50:00.000Z',
            },
          ],
        },
        workflowProgress: { version: 3, currentStep: 'before', steps: [], availableActions: [] },
        mediaSummary: { total: 2, before: 2, during: 0, after: 0, issueTowar: 0, issueScope: 0, latest: [] },
        beforePhotos: [],
        duringObjects: [],
        afterPhotos: [],
        croGas: {
          required: false,
          status: 'not_required',
          quantityKg: null,
          isBlockingDuringCompletion: false,
          blockingReason: null,
          photos: {
            nameplate: null,
            scaleWithCylinder: null,
          },
        },
      },
    })

    expect(vm.currentBefore.photos).toHaveLength(0)
    expect(vm.beforeDraft).toMatchObject({
      attemptNumber: 2,
      titleKey: 'ordersV2.workDocumentation.beforeDraft.title.resubmission',
      statusKey: 'ordersV2.workDocumentation.beforeDraft.status.rejected_resubmission',
      baseAttemptNumber: 1,
    })
    expect(vm.beforeDraft?.photos[0]).toMatchObject({
      label: 'Tabliczka',
      tags: ['na zywo'],
    })
    expect(vm.beforeAttemptsTimeline).toHaveLength(1)
    expect(vm.beforeAttemptsTimeline[0].photos[0]).toMatchObject({
      label: 'Wejscie',
    })
  })

  test('maps initial before draft with first-attempt title', () => {
    const vm = buildWorkDocumentationPageVm({
      details: {
        orderId: 'order-6',
        orderNumber: 'ZL-6',
        executionDate: '2026-03-24',
        location: 'Warszawa',
        clientCompanyName: 'Client Draft',
        contractorCompanyName: 'Contractor Draft',
        formStage: 'WRealizacji',
        businessStatus: 'WRealizacji',
        exceptionMode: false,
        awaitingExceptionDecision: false,
        subcontractorAssigned: true,
      },
      workflow: {
        orderId: 'order-6',
        foremanWorkflowStatus: 'W_REALIZACJI',
        stepStatuses: { before: 'in_progress', during: 'blocked', after: 'blocked' },
        nextAction: 'OpenBefore',
        foremanCompletionState: 'in_progress',
        beforePartnerConfirmation: {
          status: 'not_sent',
          sentAt: null,
          confirmedAt: null,
        },
        beforeApproval: {
          state: 'not_requested',
          submittedAt: null,
          approvedByRole: null,
          approvedAt: null,
        },
        beforeAttempts: [],
        beforeDraft: {
          attemptNumber: 1,
          status: 'initial_draft',
          baseAttemptNumber: null,
          photos: [
            {
              mediaId: 'before-draft-1a',
              context: 'before',
              clientMediaId: 'before-draft-1a',
              tagKind: 'preset',
              tagValue: 'Wejscie',
              additionalTags: [{ kind: 'custom', value: 'na_zywo' }],
              storedPath: null,
              previewUrl: '/before-draft-1a.jpg',
              contentType: 'image/jpeg',
              size: 256,
              completedAt: '2026-03-24T08:50:00.000Z',
            },
          ],
        },
        workflowProgress: { version: 1, currentStep: 'before', steps: [], availableActions: [] },
        mediaSummary: { total: 1, before: 1, during: 0, after: 0, issueTowar: 0, issueScope: 0, latest: [] },
        beforePhotos: [
          {
            mediaId: 'before-draft-1a',
            context: 'before',
            clientMediaId: 'before-draft-1a',
            tagKind: 'preset',
            tagValue: 'Wejscie',
            additionalTags: [{ kind: 'custom', value: 'na_zywo' }],
            storedPath: null,
            previewUrl: '/before-draft-1a.jpg',
            contentType: 'image/jpeg',
            size: 256,
            completedAt: '2026-03-24T08:50:00.000Z',
          },
        ],
        duringObjects: [],
        afterPhotos: [],
        croGas: {
          required: false,
          status: 'not_required',
          quantityKg: null,
          isBlockingDuringCompletion: false,
          blockingReason: null,
          photos: {
            nameplate: null,
            scaleWithCylinder: null,
          },
        },
      },
    })

    expect(vm.beforeDraft).toMatchObject({
      attemptNumber: 1,
      titleKey: 'ordersV2.workDocumentation.beforeDraft.title.initial',
      statusKey: 'ordersV2.workDocumentation.beforeDraft.status.initial_draft',
      baseAttemptNumber: null,
    })
  })

  test('keeps canonical current before separate from live draft and attempt history', () => {
    const vm = buildWorkDocumentationPageVm({
      details: {
        orderId: 'order-before-current',
        orderNumber: 'ZL-CURRENT',
        executionDate: '2026-03-24',
        location: 'Warszawa',
        clientCompanyName: 'Client Current',
        contractorCompanyName: 'Contractor Current',
        formStage: 'WRealizacji',
        businessStatus: 'WRealizacji',
        exceptionMode: false,
        awaitingExceptionDecision: false,
        subcontractorAssigned: true,
      },
      workflow: {
        orderId: 'order-before-current',
        foremanWorkflowStatus: 'W_REALIZACJI',
        stepStatuses: { before: 'in_progress', during: 'blocked', after: 'blocked' },
        nextAction: 'OpenBefore',
        foremanCompletionState: 'in_progress',
        beforePartnerConfirmation: {
          status: 'pending',
          sentAt: '2026-03-24T08:40:00.000Z',
          confirmedAt: null,
        },
        beforeApproval: {
          state: 'pending',
          submittedAt: '2026-03-24T08:40:00.000Z',
          approvedByRole: null,
          approvedAt: null,
        },
        beforeAttempts: [
          {
            attemptNumber: 1,
            status: 'rejected',
            submittedAt: '2026-03-24T08:00:00.000Z',
            decidedAt: '2026-03-24T08:20:00.000Z',
            decidedByRole: 'Koordynator',
            decisionNote: 'Popraw wejscie',
            photos: [
              {
                mediaId: 'attempt-before-1',
                context: 'before',
                clientMediaId: 'attempt-before-1',
                tagKind: 'preset',
                tagValue: 'Wejscie stare',
                additionalTags: [],
                storedPath: null,
                previewUrl: '/attempt-before-1.jpg',
                contentType: 'image/jpeg',
                size: 128,
                completedAt: '2026-03-24T08:00:00.000Z',
              },
            ],
          },
        ],
        beforeDraft: {
          attemptNumber: 2,
          status: 'rejected_resubmission',
          baseAttemptNumber: 1,
          photos: [
            {
              mediaId: 'draft-before-2',
              context: 'before',
              clientMediaId: 'draft-before-2',
              tagKind: 'preset',
              tagValue: 'Wejscie robocze',
              additionalTags: [{ kind: 'custom', value: 'na zywo' }],
              storedPath: null,
              previewUrl: '/draft-before-2.jpg',
              contentType: 'image/jpeg',
              size: 128,
              completedAt: '2026-03-24T08:30:00.000Z',
            },
          ],
        },
        workflowProgress: { version: 2, currentStep: 'before', steps: [], availableActions: ['confirm_before'] },
        mediaSummary: { total: 3, before: 3, during: 0, after: 0, issueTowar: 0, issueScope: 0, latest: [] },
        beforePhotos: [
          {
            mediaId: 'current-before-1',
            context: 'before',
            clientMediaId: 'current-before-1',
            tagKind: 'preset',
            tagValue: 'Wejscie kanoniczne',
            additionalTags: [{ kind: 'custom', value: 'parter' }],
            storedPath: null,
            previewUrl: '/current-before-1.jpg',
            contentType: 'image/jpeg',
            size: 128,
            completedAt: '2026-03-24T08:35:00.000Z',
          },
        ],
        duringObjects: [],
        afterPhotos: [],
        croGas: {
          required: false,
          status: 'not_required',
          quantityKg: null,
          isBlockingDuringCompletion: false,
          blockingReason: null,
          photos: {
            nameplate: null,
            scaleWithCylinder: null,
          },
        },
      },
    })

    expect(vm.currentBefore.photos[0]).toMatchObject({
      label: 'Wejscie kanoniczne',
      tags: ['parter'],
    })
    expect(vm.beforeDraft).toMatchObject({
      attemptNumber: 2,
      titleKey: 'ordersV2.workDocumentation.beforeDraft.title.resubmission',
    })
    expect(vm.beforeDraft?.photos[0]).toMatchObject({
      label: 'Wejscie robocze',
    })
    expect(vm.beforeAttemptsTimeline[0]).toMatchObject({
      attemptNumber: 1,
      statusKey: 'ordersV2.workDocumentation.beforeAttempts.status.rejected',
    })
    expect(vm.beforeAttemptsTimeline[0].photos[0]).toMatchObject({
      label: 'Wejscie stare',
    })
  })

  test('keeps CRO section empty after foreman clears measured gas data', () => {
    const vm = buildWorkDocumentationPageVm({
      details: {
        orderId: 'order-3',
        orderNumber: 'ZL-3',
        executionDate: '2026-03-22',
        location: 'Gdansk',
        clientCompanyName: 'Client C',
        contractorCompanyName: 'Contractor D',
        formStage: 'WRealizacji',
        businessStatus: 'WRealizacji',
        exceptionMode: false,
        awaitingExceptionDecision: false,
        subcontractorAssigned: true,
        stageData: {
          initialization: {
            location: 'Gdansk',
            sapNumber: 'SAP-3',
            partnerId: 'partner-3',
            specialistAccountId: 'spec-3',
          },
          dataCollection: {
            specialistTechnical: {
              keysLocation: '',
              oldTechnologyPdf: '',
              newTechnologyPdf: '',
              workGuidelines: '',
              copperInstallationScope: '',
              aggregatesLocation: '',
              crewWorkLimitations: '',
              itemsToTake: '',
              itemsToWarehouse: '',
              additionalInformation: '',
              complete: false,
            },
            coordinatorCrew: {
              subcontractorId: null,
              delegated: false,
              estimatedAmount: '2500',
              foreman: 'Jan',
              workers: 'Jan',
              foremanWorkerId: 'worker-1',
              workerIds: ['worker-1'],
              crewStatus: 'Completed',
              complete: true,
              collectGasForCro: true,
            },
          },
          execution: {
            demolitionAmount: '2500',
            workDocumentationPdf: '',
            workDocumentationFileName: '',
            workDocumentationStoredPath: '',
            executionStartedAt: null,
            executionDoneAt: null,
          },
          invoice: {
            invoiceIssued: '',
            workDocumentationPdf: '',
            workDocumentationFileName: '',
            workDocumentationStoredPath: '',
          },
        },
      },
      workflow: {
        orderId: 'order-3',
        foremanWorkflowStatus: 'W_REALIZACJI',
        stepStatuses: { before: 'done', during: 'in_progress', after: 'todo' },
        nextAction: 'ContinueDuring',
        foremanCompletionState: 'in_progress',
        beforePartnerConfirmation: { status: 'confirmed', sentAt: null, confirmedAt: null },
        beforeApproval: { state: 'approved', submittedAt: null, approvedByRole: 'Koordynator', approvedAt: null },
        workflowProgress: { version: 2, currentStep: 'during', steps: [], availableActions: [] },
        mediaSummary: { total: 0, before: 0, during: 0, after: 0, issueTowar: 0, issueScope: 0, latest: [] },
        beforePhotos: [],
        duringObjects: [],
        croGas: {
          required: true,
          status: 'pending_measurement',
          quantityKg: null,
          isBlockingDuringCompletion: true,
          blockingReason: 'Gaz do CRO wymaga uzupelnienia.',
          photos: {
            nameplate: null,
            scaleWithCylinder: null,
          },
        },
        afterPhotos: [],
      },
    })

    expect(vm.croSection).toMatchObject({
      required: true,
      status: 'pending_measurement',
      quantityKg: null,
      canCoordinatorComplete: false,
    })
    expect(vm.croSection.photos[0]).toMatchObject({ label: 'Tabliczka znamionowa', photo: null })
    expect(vm.croSection.photos[1]).toMatchObject({ label: 'Waga z butla', photo: null })
  })

  test('marks workDocumentation as sealed when final PDF already exists on the order', () => {
    const vm = buildWorkDocumentationPageVm({
      details: {
        orderId: 'order-sealed',
        orderNumber: 'ZL-SEALED',
        executionDate: '2026-03-30',
        location: 'Warszawa',
        clientCompanyName: 'Client Sealed',
        contractorCompanyName: 'Contractor Sealed',
        formStage: 'WystawianieFaktury',
        businessStatus: 'WystawianieFaktury',
        exceptionMode: false,
        awaitingExceptionDecision: false,
        subcontractorAssigned: true,
        stageData: {
          initialization: {
            location: 'Warszawa',
            sapNumber: 'SAP-SEALED',
            partnerId: 'partner-sealed',
            specialistAccountId: 'spec-sealed',
          },
          dataCollection: {
            specialistTechnical: {
              keysLocation: '',
              oldTechnologyPdf: '',
              newTechnologyPdf: '',
              workGuidelines: '',
              copperInstallationScope: '',
              aggregatesLocation: '',
              crewWorkLimitations: '',
              itemsToTake: '',
              itemsToWarehouse: '',
              additionalInformation: '',
              complete: true,
            },
            coordinatorCrew: {
              subcontractorId: null,
              delegated: false,
              estimatedAmount: '2500',
              collectGasForCro: false,
              foreman: 'Jan',
              workers: 'Jan',
              foremanWorkerId: 'worker-1',
              workerIds: ['worker-1'],
              crewStatus: 'Completed',
              complete: true,
            },
          },
          execution: {
            demolitionAmount: '2500',
            workDocumentationPdf: '',
            workDocumentationFileName: '',
            workDocumentationStoredPath: '',
            generatedWorkDocumentationPdf: {
              fileName: 'dokumentacja-prac-roboczy.pdf',
              generatedAtUtc: '2026-03-30T08:00:00.000Z',
              generatedByUserId: 'coord-1',
              sourceFingerprint: 'fp-sealed',
              isDraft: false,
              isStale: false,
              status: 'current',
            },
            workDocumentationApproval: {
              state: 'approved',
              approvedAtUtc: '2026-03-30T08:10:00.000Z',
              approvedByUserId: 'coord-1',
              approvedSourceFingerprint: 'fp-sealed',
              isValid: true,
            },
            executionStartedAt: '2026-03-30T07:00:00.000Z',
            executionDoneAt: '2026-03-30T08:20:00.000Z',
          },
          invoice: {
            invoiceIssued: '',
            workDocumentationPdf: '',
            workDocumentationFileName: '',
            workDocumentationStoredPath: '',
            sealedWorkDocumentationPdf: {
              fileName: 'dokumentacja-prac-finalny.pdf',
              storedPath: 'orders/order-sealed/sealed/dokumentacja-prac-finalny.pdf',
              sealedAtUtc: '2026-03-30T08:20:00.000Z',
              sealedByUserId: 'coord-1',
              status: 'sealed',
            },
          },
        },
      },
      workflow: null,
    })

    expect(vm.isSealed).toBe(true)
    expect(vm.sealedWorkDocumentationPdf).toMatchObject({
      fileName: 'dokumentacja-prac-finalny.pdf',
      status: 'sealed',
    })
    expect(vm.bannerKey).toBe('ordersV2.workDocumentation.banner.sealed')
    expect(vm.canApprove).toBe(false)
  })
})
