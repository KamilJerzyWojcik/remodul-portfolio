import type {
  PartnerReviewDecision,
  PartnerReviewFlow,
  PartnerTaskBuckets,
  PartnerTaskDetails,
  PartnerTaskListItem,
} from './partnerTaskTypes'

export type PartnerTasksSyncState = 'preparing' | 'offline' | 'reconnecting' | 'synced' | 'error'

export type PartnerTasksRuntimeState = {
  isHydrated: boolean
  hasOfflineSnapshot: boolean
  canPersistOffline: boolean
  taskBuckets: PartnerTaskBuckets
  detailsByOrderId: Record<string, PartnerTaskDetails>
  syncState: PartnerTasksSyncState
  lastSuccessfulSyncAt: string | null
  lastSeenRealtimeEventId: number | null
}

export type PartnerTasksRuntimeValue = {
  isHydrated: boolean
  hasOfflineSnapshot: boolean
  canPersistOffline: boolean
  taskBuckets: PartnerTaskBuckets
  detailsByOrderId: Record<string, PartnerTaskDetails>
  syncState: PartnerTasksSyncState
  lastSuccessfulSyncAt: string | null
  refreshTasks: () => Promise<void>
  refreshTaskDetails: (orderId: string) => Promise<void>
  decidePartnerReview: (orderId: string, flow: PartnerReviewFlow, input: PartnerReviewDecision) => Promise<void>
  uploadSignedModernizationProtocol: (orderId: string, files: File | File[]) => Promise<void>
}

export type PartnerTasksSnapshotShape = {
  taskBuckets?: PartnerTaskBuckets | null
  tasks?: PartnerTaskListItem[] | null
  detailsByOrderId?: Record<string, PartnerTaskDetails> | null
  lastSuccessfulSyncAt: string | null
  lastSeenRealtimeEventId?: number | null
}

export function createEmptyPartnerTaskBuckets(): PartnerTaskBuckets {
  return {
    active: [],
    completed: [],
  }
}

export function normalizePartnerTaskBuckets(input?: Partial<PartnerTaskBuckets> | null): PartnerTaskBuckets {
  return {
    active: [...(input?.active ?? [])],
    completed: [...(input?.completed ?? [])],
  }
}

export function normalizePartnerTasksSnapshot(snapshot: PartnerTasksSnapshotShape): {
  taskBuckets: PartnerTaskBuckets
  detailsByOrderId: Record<string, PartnerTaskDetails>
  lastSuccessfulSyncAt: string | null
  lastSeenRealtimeEventId: number | null
} {
  return {
    taskBuckets: snapshot.taskBuckets
      ? normalizePartnerTaskBuckets(snapshot.taskBuckets)
      : normalizePartnerTaskBuckets({ active: snapshot.tasks ?? [], completed: [] }),
    detailsByOrderId: { ...(snapshot.detailsByOrderId ?? {}) },
    lastSuccessfulSyncAt: snapshot.lastSuccessfulSyncAt,
    lastSeenRealtimeEventId: snapshot.lastSeenRealtimeEventId ?? null,
  }
}

export function flattenPartnerTaskBuckets(taskBuckets: PartnerTaskBuckets): PartnerTaskListItem[] {
  return [...taskBuckets.active, ...taskBuckets.completed]
}

export function hasPartnerTasks(taskBuckets: PartnerTaskBuckets): boolean {
  return taskBuckets.active.length > 0 || taskBuckets.completed.length > 0
}

export function keepDetailsForTaskBuckets(
  detailsByOrderId: Record<string, PartnerTaskDetails>,
  taskBuckets: PartnerTaskBuckets,
): Record<string, PartnerTaskDetails> {
  const taskIds = new Set(flattenPartnerTaskBuckets(taskBuckets).map((task) => task.orderId))
  return Object.fromEntries(Object.entries(detailsByOrderId).filter(([orderId]) => taskIds.has(orderId)))
}

export function createEmptyRuntimeState(isOnline: boolean): PartnerTasksRuntimeState {
  return {
    isHydrated: false,
    hasOfflineSnapshot: false,
    canPersistOffline: true,
    taskBuckets: createEmptyPartnerTaskBuckets(),
    detailsByOrderId: {},
    syncState: isOnline ? 'preparing' : 'offline',
    lastSuccessfulSyncAt: null,
    lastSeenRealtimeEventId: null,
  }
}

export function createPartnerTasksSnapshotFromState(
  state: PartnerTasksRuntimeState,
  lastSuccessfulSyncAt: string,
  lastSeenRealtimeEventId: number | null,
) {
  return {
    taskBuckets: normalizePartnerTaskBuckets(state.taskBuckets),
    detailsByOrderId: { ...state.detailsByOrderId },
    lastSuccessfulSyncAt,
    lastSeenRealtimeEventId,
  }
}
