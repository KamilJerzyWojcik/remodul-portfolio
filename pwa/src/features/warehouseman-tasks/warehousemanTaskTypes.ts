export type WarehousemanTaskSummary = {
  status: 'open' | 'completed' | string
  canComplete: boolean
  completedAt: string | null
  completedObjects: number
  totalObjects: number
}

export type WarehousemanReceiptReadiness = {
  readyObjects: number
  inProgressObjects: number
  blockedObjects: number
  blockers: string[]
}

export type WarehousemanTaskListItem = {
  orderId: string
  orderNumber: string
  executionDate: string
  location: string
  warehousemanTask: WarehousemanTaskSummary
  warehouseReceiptReadiness?: WarehousemanReceiptReadiness | null
}

export type WarehousemanObjectListItem = {
  objectId: string
  name: string
  tag: string
  status: string
  receiptSeriesStatus: 'empty' | 'in_progress' | 'complete' | string
  warehouseReceiptGateStatus?: 'blocked' | 'ready' | string
}

export type WarehousemanTaskDetails = WarehousemanTaskListItem & {
  objects: WarehousemanObjectListItem[]
}

export type WarehousemanObjectPhoto = {
  mediaId: string
  previewUrl: string | null
  shotKey: string | null
  completedAt: string
}

export type WarehousemanReceiptGate = {
  status: 'blocked' | 'ready' | string
  blockers: string[]
  foremanRequiredPhotos: {
    completed: number
    total: number
    missingShotKeys: string[]
  }
  k3Approval: {
    status: 'pending' | 'confirmed' | 'rejected' | 'not_submitted' | string
    confirmedAt: string | null
    approvedByRole: string | null
  }
}

export type WarehousemanReceiptSeries = {
  status: 'empty' | 'in_progress' | 'complete' | string
  completedSlots: number
  totalSlots: number
}

export type WarehousemanReceiptSlot = {
  slotKey: 'front' | 'left' | 'right' | 'back' | 'nameplate' | string
  mediaId: string | null
  previewUrl: string | null
  status: 'empty' | 'complete' | string
  completedAt: string | null
}

export type WarehousemanObjectDetail = {
  orderId: string
  objectId: string
  name: string
  tag: string
  status: string
  warehousemanTask: WarehousemanTaskSummary
  foremanDemolitionPhotos: WarehousemanObjectPhoto[]
  warehouseReceiptGate: WarehousemanReceiptGate
  warehouseReceiptSeries: WarehousemanReceiptSeries
  warehouseReceiptSlots: WarehousemanReceiptSlot[]
}
