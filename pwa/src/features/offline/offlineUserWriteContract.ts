export type OfflineUserWriteArea =
  | 'app-state'
  | 'k1-start-work'
  | 'k2-during'
  | 'k3-after-work'
  | 'partner'
  | 'service-worker'
  | 'warehouseman'

export type OfflineUserWriteBehavior =
  | 'local-app-state'
  | 'local-draft'
  | 'offline-blocked'
  | 'offline-sync'

export type OfflineUserWriteStorage =
  | 'indexeddb-app-state'
  | 'indexeddb-draft'
  | 'indexeddb-draft-and-blob'
  | 'none'

export type OfflineUserWriteSync =
  | 'api-reconnect'
  | 'none'
  | 'service-worker-cache'

export type OfflineUserWriteContractEntry = {
  id: string
  area: OfflineUserWriteArea
  data: string
  behavior: OfflineUserWriteBehavior
  storage: OfflineUserWriteStorage
  sync: OfflineUserWriteSync
  coverage: {
    unit: readonly string[]
    browser: readonly string[]
    serviceWorker: readonly string[]
  }
}

export const OFFLINE_USER_WRITE_REQUIRED_AREAS: readonly OfflineUserWriteArea[] = [
  'app-state',
  'k1-start-work',
  'k2-during',
  'k3-after-work',
  'partner',
  'service-worker',
  'warehouseman',
]

export const offlineUserWriteContract = [
  {
    id: 'app-state.auth-snapshot',
    area: 'app-state',
    data: 'Authenticated PWA session snapshot used for cached/offline shell state.',
    behavior: 'local-app-state',
    storage: 'indexeddb-app-state',
    sync: 'none',
    coverage: {
      unit: ['pwa/src/shared/pwaStorage.test.ts'],
      browser: ['pwa/e2e/local-auth-preview.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'app-state.language',
    area: 'app-state',
    data: 'Selected UI language.',
    behavior: 'local-app-state',
    storage: 'indexeddb-app-state',
    sync: 'none',
    coverage: {
      unit: ['pwa/src/shared/pwaStorage.test.ts'],
      browser: ['pwa/e2e/local-auth-preview.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'app-state.push-dismissal',
    area: 'app-state',
    data: 'Push permission dismissal timestamp/state.',
    behavior: 'local-app-state',
    storage: 'indexeddb-app-state',
    sync: 'none',
    coverage: {
      unit: ['pwa/src/shared/pwaStorage.test.ts'],
      browser: ['pwa/e2e/local-auth-preview.spec.ts'],
      serviceWorker: ['pwa/e2e/pwa-service-worker-cdp.spec.ts'],
    },
  },
  {
    id: 'app-state.scroll-restore',
    area: 'app-state',
    data: 'Task list scroll restoration state.',
    behavior: 'local-app-state',
    storage: 'indexeddb-app-state',
    sync: 'none',
    coverage: {
      unit: ['pwa/src/shared/pwaStorage.test.ts'],
      browser: ['pwa/e2e/local-auth-preview.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'app-state.theme',
    area: 'app-state',
    data: 'Selected UI theme.',
    behavior: 'local-app-state',
    storage: 'indexeddb-app-state',
    sync: 'none',
    coverage: {
      unit: ['pwa/src/shared/pwaStorage.test.ts'],
      browser: ['pwa/e2e/local-auth-preview.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'k1.start-work.required-photo',
    area: 'k1-start-work',
    data: 'Required before-work photos.',
    behavior: 'offline-sync',
    storage: 'indexeddb-draft-and-blob',
    sync: 'api-reconnect',
    coverage: {
      unit: [
        'pwa/src/features/tasks/workflow/workflowOfflineStore.test.ts',
        'pwa/src/features/tasks/workflow/startWorkSession.pendingMutations.test.ts',
      ],
      browser: ['pwa/e2e/start-work-workflow-preview.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'k1.start-work.replacement-photo',
    area: 'k1-start-work',
    data: 'Before-work replacement photos.',
    behavior: 'offline-sync',
    storage: 'indexeddb-draft-and-blob',
    sync: 'api-reconnect',
    coverage: {
      unit: [
        'pwa/src/features/tasks/workflow/workflowOfflineStore.test.ts',
        'pwa/src/features/tasks/workflow/startWorkSession.pendingMutations.test.ts',
      ],
      browser: ['pwa/e2e/start-work-workflow-preview.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'k1.start-work.submit',
    area: 'k1-start-work',
    data: 'Before-work submit intent.',
    behavior: 'offline-sync',
    storage: 'indexeddb-draft',
    sync: 'api-reconnect',
    coverage: {
      unit: ['pwa/src/features/tasks/workflow/startWorkSession.pendingMutations.test.ts'],
      browser: ['pwa/e2e/start-work-workflow-preview.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'k1.start-work.tags',
    area: 'k1-start-work',
    data: 'Photo tags and retag actions.',
    behavior: 'offline-sync',
    storage: 'indexeddb-draft',
    sync: 'api-reconnect',
    coverage: {
      unit: ['pwa/src/features/tasks/workflow/startWorkSession.pendingMutations.test.ts'],
      browser: ['pwa/e2e/start-work-workflow-preview.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'k2.during.cro-delegation',
    area: 'k2-during',
    data: 'CRO delegation/clear action.',
    behavior: 'offline-sync',
    storage: 'indexeddb-draft',
    sync: 'api-reconnect',
    coverage: {
      unit: ['pwa/src/features/tasks/workflow/useDuringWorkflow.test.tsx'],
      browser: ['pwa/e2e/during-workflow-sync.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'k2.during.cro-photo',
    area: 'k2-during',
    data: 'CRO photo evidence.',
    behavior: 'offline-sync',
    storage: 'indexeddb-draft-and-blob',
    sync: 'api-reconnect',
    coverage: {
      unit: ['pwa/src/features/tasks/workflow/useDuringWorkflow.test.tsx'],
      browser: ['pwa/e2e/during-workflow-sync.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'k2.during.cro-quantity',
    area: 'k2-during',
    data: 'CRO quantity.',
    behavior: 'offline-sync',
    storage: 'indexeddb-draft',
    sync: 'api-reconnect',
    coverage: {
      unit: ['pwa/src/features/tasks/workflow/useDuringWorkflow.test.tsx'],
      browser: ['pwa/e2e/during-workflow-sync.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'k2.during.finalization',
    area: 'k2-during',
    data: 'During-work final submit.',
    behavior: 'offline-blocked',
    storage: 'none',
    sync: 'none',
    coverage: {
      unit: ['pwa/src/features/tasks/workflow/useDuringWorkflow.test.tsx'],
      browser: ['pwa/e2e/during-workflow-sync.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'k2.during.note',
    area: 'k2-during',
    data: 'Additional foreman notes.',
    behavior: 'offline-sync',
    storage: 'indexeddb-draft',
    sync: 'api-reconnect',
    coverage: {
      unit: ['pwa/src/features/tasks/workflow/useDuringWorkflow.test.tsx'],
      browser: ['pwa/e2e/during-workflow-sync.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'k2.during.object-delete-cancel-restore',
    area: 'k2-during',
    data: 'Object tombstone/delete/cancel/restore mutations.',
    behavior: 'offline-sync',
    storage: 'indexeddb-draft',
    sync: 'api-reconnect',
    coverage: {
      unit: ['pwa/src/features/tasks/workflow/useDuringWorkflow.test.tsx'],
      browser: ['pwa/e2e/during-workflow-sync.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'k2.during.object-extra-photo',
    area: 'k2-during',
    data: 'Additional object photos.',
    behavior: 'offline-sync',
    storage: 'indexeddb-draft-and-blob',
    sync: 'api-reconnect',
    coverage: {
      unit: ['pwa/src/features/tasks/workflow/useDuringWorkflow.test.tsx'],
      browser: ['pwa/e2e/during-workflow-sync.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'k2.during.object-identity',
    area: 'k2-during',
    data: 'Object name, flags, and client warehouse identity.',
    behavior: 'offline-sync',
    storage: 'indexeddb-draft',
    sync: 'api-reconnect',
    coverage: {
      unit: ['pwa/src/features/tasks/workflow/useDuringWorkflow.test.tsx'],
      browser: ['pwa/e2e/during-workflow-sync.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'k2.during.required-photo',
    area: 'k2-during',
    data: 'Required during-work object shots.',
    behavior: 'offline-sync',
    storage: 'indexeddb-draft-and-blob',
    sync: 'api-reconnect',
    coverage: {
      unit: ['pwa/src/features/tasks/workflow/useDuringWorkflow.test.tsx'],
      browser: ['pwa/e2e/during-workflow-sync.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'k3.after-work.photo',
    area: 'k3-after-work',
    data: 'After-work required and extra photos.',
    behavior: 'offline-sync',
    storage: 'indexeddb-draft-and-blob',
    sync: 'api-reconnect',
    coverage: {
      unit: [
        'pwa/src/features/tasks/workflow/workflowOfflineStore.test.ts',
        'pwa/src/features/tasks/workflow/photoEvidence/photoEvidenceRuntime.behavior.test.ts',
      ],
      browser: ['pwa/e2e/after-work-workflow-sync.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'k3.after-work.submit',
    area: 'k3-after-work',
    data: 'After-work submit intent.',
    behavior: 'offline-sync',
    storage: 'indexeddb-draft',
    sync: 'api-reconnect',
    coverage: {
      unit: ['pwa/src/features/tasks/workflow/startWorkSession.pendingMutations.test.ts'],
      browser: ['pwa/e2e/after-work-workflow-sync.spec.ts'],
      serviceWorker: [],
    },
  },
  {
    id: 'partner.review-decision',
    area: 'partner',
    data: 'Partner before/after approval or rejection decision.',
    behavior: 'offline-blocked',
    storage: 'none',
    sync: 'none',
    coverage: {
      unit: ['pwa/src/features/partner-tasks/PartnerTasksRuntimeContext.test.tsx'],
      browser: [],
      serviceWorker: [],
    },
  },
  {
    id: 'partner.signed-protocol-upload',
    area: 'partner',
    data: 'Signed modernization protocol upload, including photo-mode draft submit.',
    behavior: 'offline-blocked',
    storage: 'none',
    sync: 'none',
    coverage: {
      unit: [
        'pwa/src/features/partner-tasks/PartnerTasksRuntimeContext.test.tsx',
        'pwa/src/features/partner-tasks/PartnerModernizationProtocolSection.test.tsx',
      ],
      browser: [],
      serviceWorker: [],
    },
  },
  {
    id: 'service-worker.app-shell-cache-update-push',
    area: 'service-worker',
    data: 'App shell, update notification, and push notification behavior.',
    behavior: 'local-draft',
    storage: 'none',
    sync: 'service-worker-cache',
    coverage: {
      unit: [],
      browser: ['pwa/e2e/local-auth-preview.spec.ts'],
      serviceWorker: ['pwa/e2e/pwa-service-worker-cdp.spec.ts'],
    },
  },
  {
    id: 'warehouseman.receipt-slot-photo',
    area: 'warehouseman',
    data: 'Warehouseman receipt slot photos and confirmations.',
    behavior: 'offline-sync',
    storage: 'indexeddb-draft-and-blob',
    sync: 'api-reconnect',
    coverage: {
      unit: [
        'pwa/src/features/warehouseman-tasks/useWarehousemanReceiptDraft.test.tsx',
        'pwa/src/features/warehouseman-tasks/warehousemanReceiptOfflineStore.test.ts',
      ],
      browser: ['pwa/e2e/warehouseman-receipt-preview.spec.ts'],
      serviceWorker: [],
    },
  },
] as const satisfies readonly OfflineUserWriteContractEntry[]
