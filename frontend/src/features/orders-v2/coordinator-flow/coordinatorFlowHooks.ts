import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError } from '../../../shared/api/apiClient'
import { saveBlobAsFile } from '../../../shared/api/fileDownload'
import {
  approveOrderV2SignedModernizationProtocol,
  approveOrderV2WorkDocumentation,
  requestOrderV2ModernizationProtocolRevision,
  assignOrderV2Subcontractor,
  decideOrderV2ForemanAfterDecision,
  decideOrderV2ForemanBeforeDecision,
  downloadOrderV2GeneratedWorkDocumentationPdf,
  generateOrderV2GeneratedWorkDocumentationPdf,
  generateOrderV2ModernizationProtocol,
  listWarehouseDeliveryObjectCatalog,
  listSubcontractors,
  listWorkers,
  replaceOrderV2WarehouseDeliveryObjects,
  transitionOrderV2,
  updateOrderV2Stage,
  type OrdersV2CoordinatorTimeline,
  type OrdersV2Subcontractor,
  type OrdersV2WarehouseDeliveryObjectCatalogItem,
  type OrdersV2WarehouseDeliveryObjectInput,
  type OrdersV2Worker,
} from '../ordersV2Api'
import {
  validateCrewAssignmentStep,
  validateEstimateStep,
  validateForemanDecisionStep,
  validateWarehouseObjectsStep,
  type CoordinatorFlowValidation,
} from './coordinatorFlowModel'

type SaveState = {
  isSaving: boolean
  errorKey: string | null
}

export type WorkDocumentationReviewPendingAction =
  | 'beforeDecision'
  | 'afterDecision'
  | 'generate'
  | 'download'
  | 'approve'
  | 'markDone'

const emptySaveState: SaveState = {
  isSaving: false,
  errorKey: null,
}

export function useWarehouseObjectsStep(
  orderId: string,
  timeline: OrdersV2CoordinatorTimeline,
  onSaved: () => Promise<void>,
) {
  const [items, setItems] = useState<OrdersV2WarehouseDeliveryObjectInput[]>([])
  const [catalog, setCatalog] = useState<OrdersV2WarehouseDeliveryObjectCatalogItem[]>([])
  const [validation, setValidation] = useState<CoordinatorFlowValidation | null>(null)
  const [saveState, setSaveState] = useState<SaveState>(emptySaveState)
  const [loadErrorKey, setLoadErrorKey] = useState<string | null>(null)

  useEffect(() => {
    const nextItems: OrdersV2WarehouseDeliveryObjectInput[] = timeline.coordinatorSnapshot.warehouseDeliveryObjects.length > 0
      ? timeline.coordinatorSnapshot.warehouseDeliveryObjects.map((item) => ({
          objectId: item.objectId,
          name: item.name,
          quantity: 1,
          transportToWarehouse: item.transportToWarehouse ?? true,
        }))
      : (timeline.specialistSnapshot.warehouseRequestedObjects ?? []).length > 0
        ? (timeline.specialistSnapshot.warehouseRequestedObjects ?? []).map((item) => ({
            name: item.name,
            quantity: item.quantity,
            transportToWarehouse: item.transportToWarehouse ?? true,
          }))
        : []
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the local draft when the active order snapshot changes.
    setItems(nextItems)
    setValidation(null)
    setSaveState(emptySaveState)
  }, [
    timeline.orderId,
    timeline.coordinatorSnapshot.warehouseDeliveryObjects,
    timeline.specialistSnapshot.warehouseRequestedObjects,
  ])

  useEffect(() => {
    let cancelled = false

    void listWarehouseDeliveryObjectCatalog()
      .then((items) => {
        if (!cancelled) setCatalog(items)
      })
      .catch((error) => {
        if (!cancelled) setLoadErrorKey(resolveApiErrorKey(error))
      })

    return () => {
      cancelled = true
    }
  }, [])

  const updateName = useCallback((index: number, name: string) => {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, name } : item))
  }, [])

  const updateQuantity = useCallback((index: number, quantity: number) => {
    setItems((current) => current.map((item, itemIndex) => (
      itemIndex === index
        ? { ...item, quantity: Math.max(1, Math.min(50, Math.trunc(quantity) || 1)) }
        : item
    )))
  }, [])

  const addItem = useCallback((transportToWarehouse: boolean = true) => {
    setItems((current) => [...current, { name: '', quantity: 1, transportToWarehouse }])
  }, [])

  const removeItem = useCallback((index: number) => {
    setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))
  }, [])

  const updateDestination = useCallback((index: number, destination: 'warehouse' | 'disposal') => {
    setItems((current) => current.map((item, itemIndex) => (
      itemIndex === index ? { ...item, transportToWarehouse: destination === 'warehouse' } : item
    )))
  }, [])

  const addCatalogItem = useCallback((name: string, transportToWarehouse: boolean = true) => {
    const normalizedName = name.trim()
    if (!normalizedName) return

    const catalogItem = catalog.find((item) => sameWarehouseObjectName(item.name, normalizedName))
    const increment = catalogItem?.defaultQuantity ?? 1
    setItems((current) => {
      const existingIndex = current.findIndex((item) => (
        sameWarehouseObjectName(item.name, normalizedName)
        && (item.transportToWarehouse ?? true) === transportToWarehouse
      ))
      if (existingIndex >= 0) {
        return current.map((item, index) => (
          index === existingIndex
            ? { ...item, quantity: Math.min(50, (item.quantity ?? 1) + increment) }
            : item
        ))
      }

      const emptyIndex = current.findIndex((item) => item.name.trim().length === 0)
      const nextItem = { name: normalizedName, quantity: increment, transportToWarehouse }
      if (emptyIndex >= 0) {
        return current.map((item, index) => index === emptyIndex ? nextItem : item)
      }
      return [...current, nextItem]
    })
  }, [catalog])

  const generatedCount = useMemo(
    () => items.reduce((sum, item) => sum + (item.name.trim().length > 0 ? item.quantity ?? 1 : 0), 0),
    [items],
  )

  const isDraftFromSpecialist = useMemo(() => {
    if (timeline.coordinatorSnapshot.warehouseDeliveryObjects.length > 0) return false
    const proposed = timeline.specialistSnapshot.warehouseRequestedObjects ?? []
    if (proposed.length === 0) return false
    if (proposed.length !== items.length) return false
    return proposed.every((proposedItem, index) => {
      const draftItem = items[index]
      const proposedTransport = proposedItem.transportToWarehouse ?? true
      return (
        sameWarehouseObjectName(proposedItem.name, draftItem.name)
        && proposedItem.quantity === (draftItem.quantity ?? 1)
        && proposedTransport === (draftItem.transportToWarehouse ?? true)
      )
    })
  }, [
    items,
    timeline.coordinatorSnapshot.warehouseDeliveryObjects,
    timeline.specialistSnapshot.warehouseRequestedObjects,
  ])

  const save = useCallback(async () => {
    const nextValidation = validateWarehouseObjectsStep(items)
    setValidation(nextValidation)
    if (hasErrors(nextValidation)) return

    setSaveState({ isSaving: true, errorKey: null })
    try {
      await replaceOrderV2WarehouseDeliveryObjects(orderId, items)
      await onSaved()
      setSaveState(emptySaveState)
    } catch (error) {
      setSaveState({ isSaving: false, errorKey: resolveApiErrorKey(error) })
    }
  }, [items, onSaved, orderId])

  return {
    items,
    catalog,
    updateName,
    updateQuantity,
    updateDestination,
    addItem,
    addCatalogItem,
    removeItem,
    generatedCount,
    isDraftFromSpecialist,
    save,
    validation,
    loadErrorKey,
    ...saveState,
  }
}

export function useEstimateStep(
  orderId: string,
  timeline: OrdersV2CoordinatorTimeline,
  onSaved: () => Promise<void>,
) {
  const [estimatedAmount, setEstimatedAmount] = useState('')
  const [collectGasForCro, setCollectGasForCro] = useState(timeline.coordinatorSnapshot.croRequired)
  const [validation, setValidation] = useState<CoordinatorFlowValidation | null>(null)
  const [saveState, setSaveState] = useState<SaveState>(emptySaveState)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the local draft when the active order snapshot changes.
    setEstimatedAmount(timeline.coordinatorSnapshot.estimatedAmount)
    setCollectGasForCro(timeline.coordinatorSnapshot.croRequired)
    setValidation(null)
    setSaveState(emptySaveState)
  }, [timeline.orderId, timeline.coordinatorSnapshot.croRequired, timeline.coordinatorSnapshot.estimatedAmount])

  const save = useCallback(async () => {
    const nextValidation = validateEstimateStep(estimatedAmount)
    setValidation(nextValidation)
    if (hasErrors(nextValidation)) return

    setSaveState({ isSaving: true, errorKey: null })
    try {
      await updateOrderV2Stage(orderId, 'ZbieranieInformacji', {
        estimatedAmount,
        collectGasForCro,
      })
      await onSaved()
      setSaveState(emptySaveState)
    } catch (error) {
      setSaveState({ isSaving: false, errorKey: resolveApiErrorKey(error) })
    }
  }, [collectGasForCro, estimatedAmount, onSaved, orderId])

  return {
    estimatedAmount,
    setEstimatedAmount,
    collectGasForCro,
    setCollectGasForCro,
    save,
    validation,
    ...saveState,
  }
}

export function useCrewAssignmentStep(
  orderId: string,
  timeline: OrdersV2CoordinatorTimeline,
  onSaved: () => Promise<void>,
) {
  const [workers, setWorkers] = useState<OrdersV2Worker[]>([])
  const [subcontractors, setSubcontractors] = useState<OrdersV2Subcontractor[]>([])
  const [crewMode, setCrewMode] = useState<'own' | 'subcontractor'>(timeline.coordinatorSnapshot.crewMode)
  const [foremanWorkerId, setForemanWorkerId] = useState<string | null>(timeline.coordinatorSnapshot.foremanWorkerId)
  const [workerIds, setWorkerIds] = useState<string[]>(timeline.coordinatorSnapshot.workerIds)
  const [subcontractorId, setSubcontractorId] = useState<string | null>(timeline.coordinatorSnapshot.subcontractorId)
  const [validation, setValidation] = useState<CoordinatorFlowValidation | null>(null)
  const [saveState, setSaveState] = useState<SaveState>(emptySaveState)
  const [loadErrorKey, setLoadErrorKey] = useState<string | null>(null)
  const [isCrewFormDirty, setIsCrewFormDirty] = useState(false)
  const syncedCrewOrderIdRef = useRef(timeline.orderId)

  useEffect(() => {
    const orderChanged = syncedCrewOrderIdRef.current !== timeline.orderId
    if (isCrewFormDirty && !orderChanged) {
      return
    }

    const nextWorkerIds = timeline.coordinatorSnapshot.workerIds
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the local draft only when safe or when the order changes.
    setCrewMode(timeline.coordinatorSnapshot.crewMode)
    setForemanWorkerId(resolveCrewForemanId(timeline.coordinatorSnapshot.foremanWorkerId, nextWorkerIds))
    setWorkerIds(nextWorkerIds)
    setSubcontractorId(timeline.coordinatorSnapshot.subcontractorId)
    setValidation(null)
    setSaveState(emptySaveState)
    setIsCrewFormDirty(false)
    syncedCrewOrderIdRef.current = timeline.orderId
  }, [
    isCrewFormDirty,
    timeline.orderId,
    timeline.coordinatorSnapshot.crewMode,
    timeline.coordinatorSnapshot.foremanWorkerId,
    timeline.coordinatorSnapshot.subcontractorId,
    timeline.coordinatorSnapshot.workerIds,
  ])

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoadErrorKey(null)
      try {
        const [workerRows, subcontractorRows] = await Promise.all([
          listWorkers({ includeInactive: false }),
          listSubcontractors(false),
        ])
        if (cancelled) return
        setWorkers(workerRows)
        setSubcontractors(subcontractorRows)
      } catch (error) {
        if (!cancelled) setLoadErrorKey(resolveApiErrorKey(error))
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const selectedWorkers = useMemo(
    () => workers.filter((worker) => workerIds.includes(worker.workerId)),
    [workerIds, workers],
  )

  const foremanWorker = useMemo(
    () => selectedWorkers.find((worker) => worker.workerId === foremanWorkerId) ?? null,
    [foremanWorkerId, selectedWorkers],
  )

  const changeCrewMode = useCallback((nextCrewMode: 'own' | 'subcontractor') => {
    setIsCrewFormDirty(true)
    setCrewMode(nextCrewMode)
  }, [])

  const changeSubcontractorId = useCallback((nextSubcontractorId: string | null) => {
    setIsCrewFormDirty(true)
    setSubcontractorId(nextSubcontractorId)
  }, [])

  const toggleWorker = useCallback((workerId: string) => {
    setIsCrewFormDirty(true)
    const nextWorkerIds = workerIds.includes(workerId)
      ? workerIds.filter((id) => id !== workerId)
      : [...workerIds, workerId]

    setWorkerIds(nextWorkerIds)
    setForemanWorkerId((currentForemanId) => {
      if (nextWorkerIds.length === 0) {
        return null
      }
      if (currentForemanId && nextWorkerIds.includes(currentForemanId)) {
        return currentForemanId
      }
      return nextWorkerIds[0]
    })
  }, [workerIds])

  const selectForemanWorker = useCallback((workerId: string | null) => {
    setIsCrewFormDirty(true)
    if (!workerId) {
      setForemanWorkerId(null)
      return
    }
    setForemanWorkerId((current) => workerIds.includes(workerId) ? workerId : current)
  }, [workerIds])

  const chooseForemanWorker = useCallback((workerId: string) => {
    setIsCrewFormDirty(true)
    setWorkerIds((currentWorkerIds) => (
      currentWorkerIds.includes(workerId) ? currentWorkerIds : [...currentWorkerIds, workerId]
    ))
    setForemanWorkerId(workerId)
  }, [])

  const save = useCallback(async () => {
    const nextValidation = validateCrewAssignmentStep(
      crewMode === 'own'
        ? { crewMode, foremanWorkerId, workerIds }
        : { crewMode, subcontractorId },
    )
    setValidation(nextValidation)
    if (hasErrors(nextValidation)) return

    setSaveState({ isSaving: true, errorKey: null })
    try {
      if (crewMode === 'subcontractor' && subcontractorId) {
        await assignOrderV2Subcontractor(orderId, subcontractorId)
      } else {
        await updateOrderV2Stage(orderId, 'ZbieranieInformacji', {
          estimatedAmount: timeline.coordinatorSnapshot.estimatedAmount,
          collectGasForCro: timeline.coordinatorSnapshot.croRequired,
          foremanWorkerId: foremanWorkerId ?? undefined,
          workerIds,
          subcontractorId: '',
        })
      }
      await onSaved()
      setIsCrewFormDirty(false)
      setSaveState(emptySaveState)
    } catch (error) {
      setSaveState({ isSaving: false, errorKey: resolveApiErrorKey(error) })
    }
  }, [
    crewMode,
    foremanWorkerId,
    onSaved,
    orderId,
    subcontractorId,
    timeline.coordinatorSnapshot.croRequired,
    timeline.coordinatorSnapshot.estimatedAmount,
    workerIds,
  ])

  return {
    workers,
    subcontractors,
    selectedWorkers,
    foremanWorker,
    crewMode,
    setCrewMode: changeCrewMode,
    foremanWorkerId,
    setForemanWorkerId: selectForemanWorker,
    chooseForemanWorker,
    workerIds,
    toggleWorker,
    subcontractorId,
    setSubcontractorId: changeSubcontractorId,
    save,
    validation,
    loadErrorKey,
    ...saveState,
  }
}

export function useWorkDocumentationReviewStep(orderId: string, onSaved: () => Promise<void>) {
  const [beforeDecisionNote, setBeforeDecisionNote] = useState('')
  const [afterDecisionNote, setAfterDecisionNote] = useState('')
  const [validation, setValidation] = useState<CoordinatorFlowValidation | null>(null)
  const [saveState, setSaveState] = useState<SaveState>(emptySaveState)
  const [pendingAction, setPendingAction] = useState<WorkDocumentationReviewPendingAction | null>(null)

  const runAction = useCallback(async (action: 'generate' | 'approve' | 'markDone' | 'download') => {
    setSaveState({ isSaving: true, errorKey: null })
    setPendingAction(action)
    try {
      if (action === 'generate') {
        await generateOrderV2GeneratedWorkDocumentationPdf(orderId)
      } else if (action === 'approve') {
        await approveOrderV2WorkDocumentation(orderId)
      } else if (action === 'markDone') {
        await transitionOrderV2(orderId, 'MarkExecutionDone')
      } else {
        const { blob, fileName } = await downloadOrderV2GeneratedWorkDocumentationPdf(orderId)
        saveBlobAsFile(blob, fileName)
      }
      if (action !== 'download') {
        await onSaved()
      }
      setSaveState(emptySaveState)
    } catch (error) {
      setSaveState({ isSaving: false, errorKey: resolveApiErrorKey(error) })
    } finally {
      setPendingAction(null)
    }
  }, [onSaved, orderId])

  const decideBefore = useCallback(async (decision: 'approve' | 'requestRevision') => {
    const nextValidation = validateForemanDecisionStep({
      decision,
      note: beforeDecisionNote,
      field: 'foremanBeforeNote',
    })
    setValidation(nextValidation)
    if (hasErrors(nextValidation)) return

    setSaveState({ isSaving: true, errorKey: null })
    setPendingAction('beforeDecision')
    try {
      await decideOrderV2ForemanBeforeDecision(orderId, {
        decision: decision === 'approve' ? 'approved' : 'rejected',
        ...(decision === 'requestRevision' ? { note: beforeDecisionNote.trim() } : {}),
      })
      await onSaved()
      setBeforeDecisionNote('')
      setSaveState(emptySaveState)
    } catch (error) {
      setSaveState({ isSaving: false, errorKey: resolveApiErrorKey(error) })
    } finally {
      setPendingAction(null)
    }
  }, [beforeDecisionNote, onSaved, orderId])

  const decideAfter = useCallback(async (decision: 'approve' | 'requestRevision') => {
    const nextValidation = validateForemanDecisionStep({
      decision,
      note: afterDecisionNote,
      field: 'foremanAfterNote',
    })
    setValidation(nextValidation)
    if (hasErrors(nextValidation)) return

    setSaveState({ isSaving: true, errorKey: null })
    setPendingAction('afterDecision')
    try {
      await decideOrderV2ForemanAfterDecision(orderId, {
        decision: decision === 'approve' ? 'approved' : 'rejected',
        ...(decision === 'requestRevision' ? { note: afterDecisionNote.trim() } : {}),
      })
      await onSaved()
      setAfterDecisionNote('')
      setSaveState(emptySaveState)
    } catch (error) {
      setSaveState({ isSaving: false, errorKey: resolveApiErrorKey(error) })
    } finally {
      setPendingAction(null)
    }
  }, [afterDecisionNote, onSaved, orderId])

  return {
    beforeDecisionNote,
    setBeforeDecisionNote,
    afterDecisionNote,
    setAfterDecisionNote,
    decideBefore,
    decideAfter,
    generateWorkDocumentation: () => runAction('generate'),
    downloadCurrentPdf: () => runAction('download'),
    approveWorkDocumentation: () => runAction('approve'),
    markExecutionDone: () => runAction('markDone'),
    validation,
    pendingAction,
    ...saveState,
  }
}

export function useInvoiceStep(orderId: string, onSaved: () => Promise<void>) {
  const [saveState, setSaveState] = useState<SaveState>(emptySaveState)

  const markInvoiceIssued = useCallback(async () => {
    setSaveState({ isSaving: true, errorKey: null })
    try {
      await transitionOrderV2(orderId, 'MarkInvoiceIssued')
      await onSaved()
      setSaveState(emptySaveState)
    } catch (error) {
      setSaveState({ isSaving: false, errorKey: resolveApiErrorKey(error) })
    }
  }, [onSaved, orderId])

  const closeOrder = useCallback(async () => {
    setSaveState({ isSaving: true, errorKey: null })
    try {
      await transitionOrderV2(orderId, 'CloseOrder')
      await onSaved()
      setSaveState(emptySaveState)
    } catch (error) {
      setSaveState({ isSaving: false, errorKey: resolveApiErrorKey(error) })
    }
  }, [onSaved, orderId])

  return {
    markInvoiceIssued,
    closeOrder,
    ...saveState,
  }
}

// Slice 5 — coordinator-side modernization protocol step. Two actions:
// generate the PDF (Slice 1 endpoint), approve the signed submission
// uploaded by partner (Slice 3 endpoint). Status snapshot for the UI
// comes from the timeline read model in a later slice; for now the view
// computes "is approved" / "has signed" from CoordinatorTimeline fields
// once the projection is wired.
export type ModernizationProtocolPendingAction = 'generate' | 'approve' | 'requestRevision' | null

export function useModernizationProtocolStep(orderId: string, onSaved: () => Promise<void>) {
  const [saveState, setSaveState] = useState<SaveState>(emptySaveState)
  const [pendingAction, setPendingAction] = useState<ModernizationProtocolPendingAction>(null)

  const generate = useCallback(async () => {
    setSaveState({ isSaving: true, errorKey: null })
    setPendingAction('generate')
    try {
      await generateOrderV2ModernizationProtocol(orderId)
      await onSaved()
      setSaveState(emptySaveState)
    } catch (error) {
      setSaveState({ isSaving: false, errorKey: resolveApiErrorKey(error) })
    } finally {
      setPendingAction(null)
    }
  }, [onSaved, orderId])

  const approveSigned = useCallback(async () => {
    setSaveState({ isSaving: true, errorKey: null })
    setPendingAction('approve')
    try {
      await approveOrderV2SignedModernizationProtocol(orderId)
      await onSaved()
      setSaveState(emptySaveState)
    } catch (error) {
      setSaveState({ isSaving: false, errorKey: resolveApiErrorKey(error) })
    } finally {
      setPendingAction(null)
    }
  }, [onSaved, orderId])

  // Slice 3b — coordinator sends the signed submission back with a comment.
  const requestRevision = useCallback(async (coordinatorComment: string) => {
    const trimmed = coordinatorComment.trim()
    if (!trimmed) {
      setSaveState({ isSaving: false, errorKey: 'ordersV2.coordinatorFlow.modernizationProtocol.errors.commentRequired' })
      return
    }

    setSaveState({ isSaving: true, errorKey: null })
    setPendingAction('requestRevision')
    try {
      await requestOrderV2ModernizationProtocolRevision(orderId, trimmed)
      await onSaved()
      setSaveState(emptySaveState)
    } catch (error) {
      setSaveState({ isSaving: false, errorKey: resolveApiErrorKey(error) })
    } finally {
      setPendingAction(null)
    }
  }, [onSaved, orderId])

  return {
    generate,
    approveSigned,
    requestRevision,
    pendingAction,
    ...saveState,
  }
}

function hasErrors(validation: CoordinatorFlowValidation): boolean {
  return Object.keys(validation.fieldErrors).length > 0
}

function resolveCrewForemanId(foremanWorkerId: string | null, workerIds: string[]): string | null {
  if (foremanWorkerId && workerIds.includes(foremanWorkerId)) {
    return foremanWorkerId
  }
  return workerIds[0] ?? null
}

function sameWarehouseObjectName(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase()
}

function resolveApiErrorKey(error: unknown): string {
  if (error instanceof ApiError && error.code) {
    return `ordersV2.coordinatorFlow.errors.${error.code}`
  }
  return 'ordersV2.coordinatorFlow.errors.generic'
}
