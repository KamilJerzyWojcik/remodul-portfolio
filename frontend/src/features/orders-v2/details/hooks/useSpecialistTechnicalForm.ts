import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { saveBlobAsFile } from '../../../../shared/api/fileDownload'
import { isApiError } from '../../../auth/authErrors'
import type { TechnicalSnapshot } from '../../detailsPresentation'
import * as ordersV2Api from '../../ordersV2Api'
import {
  buildSpecialistTechnicalValues,
  collectRequiredSpecialistTechnicalMissingFields,
  EMPTY_SPECIALIST_TECHNICAL_VALUES,
  isSpecialistTechnicalComplete,
  type SpecialistTechnicalFormValues,
} from '../model/specialistTechnicalFormModel'
import { workDocumentationFileNameFromPath } from '../utils/detailsFiles'
import {
  type SpecialistTechnicalMissingField,
} from '../utils/detailsTechnicalValidation'

export type { SpecialistTechnicalFormValues } from '../model/specialistTechnicalFormModel'

export type SpecialistTechnicalSaveFeedbackState = 'COMPLETE' | 'MISSING'

type OrdersV2SpecialistTechnicalApi = Pick<
  typeof ordersV2Api,
  | 'downloadOrderV2TechnicalPdf'
  | 'downloadOrderV2AggregatesLocationEvidence'
  | 'listWarehouseDeliveryObjectCatalog'
  | 'listWarehousemen'
  | 'updateOrderV2Stage'
  | 'uploadOrderV2AggregatesLocationEvidence'
  | 'uploadOrderV2TechnicalAdditionalAttachment'
  | 'uploadOrderV2TechnicalPdf'
  | 'deleteOrderV2AggregatesLocationEvidence'
  | 'downloadOrderV2TechnicalAdditionalAttachment'
  | 'deleteOrderV2TechnicalAdditionalAttachment'
>

const EMPTY_TECHNICAL_VALUES: SpecialistTechnicalFormValues = {
  ...EMPTY_SPECIALIST_TECHNICAL_VALUES,
}

function buildTechnicalPayload(values: SpecialistTechnicalFormValues) {
  const { oldTechnologyPdf, newTechnologyPdf, transportNotes } = values
  const rest: Omit<
    SpecialistTechnicalFormValues,
    'oldTechnologyPdf' | 'newTechnologyPdf' | 'transportNotes' | 'additionalTechnicalAttachments'
  > = {
    activityDescription: values.activityDescription,
    keysLocation: values.keysLocation,
    workGuidelines: values.workGuidelines,
    copperInstallationScope: values.copperInstallationScope,
    aggregatesLocation: values.aggregatesLocation,
    aggregatesLocationAttachmentStoredPath: values.aggregatesLocationAttachmentStoredPath,
    aggregatesLocationAttachmentFileName: values.aggregatesLocationAttachmentFileName,
    aggregatesLocationAttachmentContentType: values.aggregatesLocationAttachmentContentType,
    crewWorkLimitations: values.crewWorkLimitations,
    warehousemanId: values.warehousemanId,
    warehousemanName: values.warehousemanName,
    warehouseRequestedObjects: values.warehouseRequestedObjects,
    additionalInformation: values.additionalInformation,
  }
  const documentReferences = {
    ...(isHttpOrHttpsUrl(oldTechnologyPdf) ? { oldTechnologyPdf } : {}),
    ...(isHttpOrHttpsUrl(newTechnologyPdf) ? { newTechnologyPdf } : {}),
  }

  const sanitizedItems = values.warehouseRequestedObjects
    .filter((item) => item.name.trim().length > 0)
    .map((item) => ({
      name: item.name.trim(),
      quantity: Math.max(1, Number.isFinite(item.quantity) ? Math.trunc(item.quantity) : 1),
      transportToWarehouse: item.transportToWarehouse,
    }))

  const anyWarehouseBound = sanitizedItems.some((item) => item.transportToWarehouse)

  return {
    ...rest,
    ...documentReferences,
    warehouseTransportRequired: anyWarehouseBound,
    itemsToWarehouse: anyWarehouseBound ? transportNotes : '',
    warehousemanId: anyWarehouseBound ? values.warehousemanId : '',
    warehousemanName: anyWarehouseBound ? values.warehousemanName : '',
    warehouseRequestedObjects: sanitizedItems,
    // Legacy field - po redesignie zawsze pusty (utylizacja jest per-item flaga
    // transportToWarehouse=false). Backend nie wymaga juz tego pola po Slice 4.
    itemsToTake: '',
  }
}

function isHttpOrHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.href.startsWith('http://') || url.href.startsWith('https://')
  } catch {
    return false
  }
}

function mergeTechnicalUploadValues(
  currentValues: SpecialistTechnicalFormValues,
  uploadedTechnical: ordersV2Api.OrdersV2TechnicalStageData | null | undefined,
): SpecialistTechnicalFormValues {
  const uploadedValues = buildSpecialistTechnicalValues(uploadedTechnical)
  return {
    ...currentValues,
    oldTechnologyPdf: uploadedValues.oldTechnologyPdf || currentValues.oldTechnologyPdf,
    newTechnologyPdf: uploadedValues.newTechnologyPdf || currentValues.newTechnologyPdf,
    aggregatesLocationAttachmentStoredPath:
      uploadedValues.aggregatesLocationAttachmentStoredPath || currentValues.aggregatesLocationAttachmentStoredPath,
    aggregatesLocationAttachmentFileName:
      uploadedValues.aggregatesLocationAttachmentFileName || currentValues.aggregatesLocationAttachmentFileName,
    aggregatesLocationAttachmentContentType:
      uploadedValues.aggregatesLocationAttachmentContentType || currentValues.aggregatesLocationAttachmentContentType,
    additionalTechnicalAttachments: uploadedValues.additionalTechnicalAttachments,
  }
}

function mergeTechnicalUploadDetails(
  updated: ordersV2Api.OrdersV2State,
  nextValues: SpecialistTechnicalFormValues,
): ordersV2Api.OrdersV2State {
  const stageData = updated.stageData
  const dataCollection = stageData?.dataCollection
  const specialistTechnical = dataCollection?.specialistTechnical

  if (!stageData || !dataCollection || !specialistTechnical) return updated

  return {
    ...updated,
    stageData: {
      ...stageData,
      dataCollection: {
        ...dataCollection,
        specialistTechnical: {
          ...specialistTechnical,
          ...nextValues,
          complete: specialistTechnical.complete,
        },
      },
    },
  }
}

export function useSpecialistTechnicalForm({
  orderId,
  isSpecialist,
  details,
  technicalSnapshot,
  setDetails,
  refreshDetailsAndHistory,
  api = ordersV2Api,
}: {  orderId: string
  isSpecialist: boolean
  details: ordersV2Api.OrdersV2State | null
  technicalSnapshot: TechnicalSnapshot
  setDetails: Dispatch<SetStateAction<ordersV2Api.OrdersV2State | null>>
  refreshDetailsAndHistory: () => Promise<void>
  api?: OrdersV2SpecialistTechnicalApi
}) {
  const [values, setValuesState] = useState<SpecialistTechnicalFormValues>(EMPTY_TECHNICAL_VALUES)
  const valuesRef = useRef<SpecialistTechnicalFormValues>(EMPTY_TECHNICAL_VALUES)
  const [oldTechnologyFileName, setOldTechnologyFileName] = useState('')
  const [newTechnologyFileName, setNewTechnologyFileName] = useState('')
  const [aggregatesLocationAttachmentFileName, setAggregatesLocationAttachmentFileName] = useState('')
  const [isUploadingOldTechnology, setIsUploadingOldTechnology] = useState(false)
  const [isUploadingNewTechnology, setIsUploadingNewTechnology] = useState(false)
  const [isUploadingAggregatesLocationAttachment, setIsUploadingAggregatesLocationAttachment] = useState(false)
  const [isDeletingAggregatesLocationAttachment, setIsDeletingAggregatesLocationAttachment] = useState(false)
  const [isUploadingAdditionalTechnicalAttachment, setIsUploadingAdditionalTechnicalAttachment] = useState(false)
  const [deletingAdditionalTechnicalAttachmentIds, setDeletingAdditionalTechnicalAttachmentIds] = useState<Set<string>>(
    () => new Set(),
  )
  const [isEditing, setIsEditing] = useState(true)
  const [isModeInitialized, setIsModeInitialized] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [missingFields, setMissingFields] = useState<SpecialistTechnicalMissingField[]>([])
  const [saveFeedback, setSaveFeedback] = useState<SpecialistTechnicalSaveFeedbackState | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [warehousemen, setWarehousemen] = useState<ordersV2Api.OrdersV2Warehouseman[]>([])
  const [warehouseObjectCatalog, setWarehouseObjectCatalog] = useState<ordersV2Api.OrdersV2WarehouseDeliveryObjectCatalogItem[]>([])
  const [isLoadingWarehousemen, setIsLoadingWarehousemen] = useState(false)

  const specialistTechnicalData = details?.stageData?.dataCollection?.specialistTechnical ?? null
  const completionSourceValues = specialistTechnicalData
    ? buildSpecialistTechnicalValues(specialistTechnicalData)
    : buildSpecialistTechnicalValues(technicalSnapshot)
  const isComplete = specialistTechnicalData?.complete ?? isSpecialistTechnicalComplete(completionSourceValues)

  function setValues(next: SetStateAction<SpecialistTechnicalFormValues>) {
    const nextValues = typeof next === 'function'
      ? (next as (current: SpecialistTechnicalFormValues) => SpecialistTechnicalFormValues)(valuesRef.current)
      : next
    valuesRef.current = nextValues
    setValuesState(nextValues)
  }

  useEffect(() => {
    setIsEditing(true)
    setIsModeInitialized(false)
    setError(null)
    setMissingFields([])
    setSaveFeedback(null)
  }, [orderId])

  useEffect(() => {
    if (!isSpecialist) {
      setWarehousemen([])
      return
    }

    let ignore = false
    setIsLoadingWarehousemen(true)

    void api.listWarehousemen()
      .then((items) => {
        if (ignore) return
        setWarehousemen(items)
      })
      .catch(() => {
        if (ignore) return
        setWarehousemen([])
      })
      .finally(() => {
        if (ignore) return
        setIsLoadingWarehousemen(false)
      })

    return () => {
      ignore = true
    }
  }, [api, isSpecialist])

  useEffect(() => {
    if (!isSpecialist) {
      setWarehouseObjectCatalog([])
      return
    }

    let ignore = false

    void api.listWarehouseDeliveryObjectCatalog()
      .then((items) => {
        if (ignore) return
        setWarehouseObjectCatalog(items)
      })
      .catch(() => {
        if (ignore) return
        setWarehouseObjectCatalog([])
      })

    return () => {
      ignore = true
    }
  }, [api, isSpecialist])

  useEffect(() => {
    if (!details) return

    const nextValues = specialistTechnicalData
      ? buildSpecialistTechnicalValues(specialistTechnicalData)
      : buildSpecialistTechnicalValues(technicalSnapshot)

    setValues(nextValues)
    setOldTechnologyFileName(workDocumentationFileNameFromPath(nextValues.oldTechnologyPdf))
    setNewTechnologyFileName(workDocumentationFileNameFromPath(nextValues.newTechnologyPdf))
    setAggregatesLocationAttachmentFileName(
      nextValues.aggregatesLocationAttachmentFileName
        || workDocumentationFileNameFromPath(nextValues.aggregatesLocationAttachmentStoredPath),
    )

    if (isSpecialist && details.formStage === 'ZbieranieInformacji') {
      if (!isModeInitialized) {
        setIsEditing(!isComplete)
        setIsModeInitialized(true)
      } else if (!isComplete) {
        setIsEditing(true)
      }

      if (isComplete) {
        setMissingFields([])
      }
    }
  }, [details, isComplete, isModeInitialized, isSpecialist, specialistTechnicalData, technicalSnapshot])

  function clearError() {
    setError(null)
  }

  function setErrorFromUnknown(err: unknown) {
    if (isApiError(err)) setError(err.code ?? 'UNKNOWN_ERROR')
    else setError('UNKNOWN_ERROR')
  }

  function setField(
    field: keyof SpecialistTechnicalFormValues,
    value: SpecialistTechnicalFormValues[keyof SpecialistTechnicalFormValues],
  ) {
    if (field === 'warehousemanId') {
      setValues((current) => {
        const nextWarehousemanId = String(value)
        const nextWarehouseman = warehousemen.find((item) => item.warehousemanId === nextWarehousemanId)
        return {
          ...current,
          warehousemanId: nextWarehousemanId,
          warehousemanName: nextWarehouseman ? `${nextWarehouseman.firstName} ${nextWarehouseman.lastName}`.trim() : '',
        }
      })
      setMissingFields((current) => current.filter((item) => item !== 'warehousemanId'))
      return
    }

    setValues((current) => ({ ...current, [field]: value }))
    setMissingFields((current) => current.filter((item) => item !== field))
  }

  function enterEditMode() {
    setSaveFeedback(null)
    setIsModeInitialized(true)
    setIsEditing(true)
  }

  function isFieldMissing(field: SpecialistTechnicalMissingField): boolean {
    return missingFields.includes(field)
  }

  async function saveTechnicalStage(): Promise<{ saved: boolean; missingCount: number }> {
    clearError()
    setSaveFeedback(null)
    const nextMissingFields = collectRequiredSpecialistTechnicalMissingFields(values)
    const technicalPayload = buildTechnicalPayload(values)

    setMissingFields(nextMissingFields)
    setIsSaving(true)

    try {
      const updated = await api.updateOrderV2Stage(orderId, 'ZbieranieInformacji', technicalPayload)
      setDetails(updated)
      await refreshDetailsAndHistory()
      setMissingFields(nextMissingFields)
      setSaveFeedback(nextMissingFields.length > 0 ? 'MISSING' : 'COMPLETE')

      setIsModeInitialized(true)
      setIsEditing(nextMissingFields.length > 0)

      return { saved: true, missingCount: nextMissingFields.length }
    } catch (err: unknown) {
      setErrorFromUnknown(err)
      return { saved: false, missingCount: 0 }
    } finally {
      setIsSaving(false)
    }
  }

  async function uploadTechnicalPdf(technology: 'old' | 'new', file: File): Promise<boolean> {
    clearError()
    setSaveFeedback(null)

    if (technology === 'old') setIsUploadingOldTechnology(true)
    else setIsUploadingNewTechnology(true)

    try {
      const updated = await api.uploadOrderV2TechnicalPdf(orderId, technology, file)
      const nextValues = mergeTechnicalUploadValues(
        valuesRef.current,
        updated.stageData?.dataCollection?.specialistTechnical ?? null,
      )
      await refreshDetailsAndHistory()
      setDetails(mergeTechnicalUploadDetails(updated, nextValues))
      setValues(nextValues)
      setOldTechnologyFileName(workDocumentationFileNameFromPath(nextValues.oldTechnologyPdf))
      setNewTechnologyFileName(workDocumentationFileNameFromPath(nextValues.newTechnologyPdf))
      setAggregatesLocationAttachmentFileName(
        nextValues.aggregatesLocationAttachmentFileName
          || workDocumentationFileNameFromPath(nextValues.aggregatesLocationAttachmentStoredPath),
      )

      if (isSpecialist && updated.formStage === 'ZbieranieInformacji') {
        setIsEditing(true)
        setIsModeInitialized(true)
      }

      if (technology === 'old') {
        setMissingFields((current) => current.filter((field) => field !== 'oldTechnologyPdf'))
      } else {
        setMissingFields((current) => current.filter((field) => field !== 'newTechnologyPdf'))
      }

      return true
    } catch (err: unknown) {
      setErrorFromUnknown(err)
      return false
    } finally {
      if (technology === 'old') setIsUploadingOldTechnology(false)
      else setIsUploadingNewTechnology(false)
    }
  }

  async function downloadTechnicalPdf(technology: 'old' | 'new', preferredFileName?: string): Promise<boolean> {
    clearError()

    try {
      const { blob, fileName } = await api.downloadOrderV2TechnicalPdf(orderId, technology)
      saveBlobAsFile(blob, fileName || preferredFileName || `${technology}-technology.pdf`)
      return true
    } catch (err: unknown) {
      setErrorFromUnknown(err)
      return false
    }
  }

  async function uploadAggregatesLocationAttachment(file: File): Promise<boolean> {
    clearError()
    setSaveFeedback(null)
    setIsUploadingAggregatesLocationAttachment(true)

    try {
      const updated = await api.uploadOrderV2AggregatesLocationEvidence(orderId, file)
      const nextValues = mergeTechnicalUploadValues(
        valuesRef.current,
        updated.stageData?.dataCollection?.specialistTechnical ?? null,
      )
      await refreshDetailsAndHistory()
      setDetails(mergeTechnicalUploadDetails(updated, nextValues))
      setValues(nextValues)
      setAggregatesLocationAttachmentFileName(
        nextValues.aggregatesLocationAttachmentFileName
          || workDocumentationFileNameFromPath(nextValues.aggregatesLocationAttachmentStoredPath),
      )

      if (isSpecialist && updated.formStage === 'ZbieranieInformacji') {
        setIsEditing(true)
        setIsModeInitialized(true)
      }

      return true
    } catch (err: unknown) {
      setErrorFromUnknown(err)
      return false
    } finally {
      setIsUploadingAggregatesLocationAttachment(false)
    }
  }

  async function downloadAggregatesLocationAttachment(preferredFileName?: string): Promise<boolean> {
    clearError()

    try {
      const { blob, fileName } = await api.downloadOrderV2AggregatesLocationEvidence(orderId)
      saveBlobAsFile(blob, fileName || preferredFileName || 'aggregates-location')
      return true
    } catch (err: unknown) {
      setErrorFromUnknown(err)
      return false
    }
  }

  async function deleteAggregatesLocationAttachment(): Promise<boolean> {
    clearError()
    setSaveFeedback(null)
    setIsDeletingAggregatesLocationAttachment(true)

    try {
      const updated = await api.deleteOrderV2AggregatesLocationEvidence(orderId)
      const nextValues = buildSpecialistTechnicalValues(
        updated.stageData?.dataCollection?.specialistTechnical ?? null,
      )
      await refreshDetailsAndHistory()
      setDetails(mergeTechnicalUploadDetails(updated, nextValues))
      setValues(nextValues)
      setAggregatesLocationAttachmentFileName('')
      return true
    } catch (err: unknown) {
      setErrorFromUnknown(err)
      return false
    } finally {
      setIsDeletingAggregatesLocationAttachment(false)
    }
  }

  async function uploadAdditionalTechnicalAttachments(files: File[]): Promise<boolean> {
    clearError()
    setSaveFeedback(null)
    setIsUploadingAdditionalTechnicalAttachment(true)

    try {
      let latestValues = valuesRef.current
      let latestDetails: ordersV2Api.OrdersV2State | null = null

      for (const file of files) {
        const updated = await api.uploadOrderV2TechnicalAdditionalAttachment(orderId, file)
        latestDetails = updated
        latestValues = mergeTechnicalUploadValues(
          latestValues,
          updated.stageData?.dataCollection?.specialistTechnical ?? null,
        )
      }

      if (latestDetails) {
        await refreshDetailsAndHistory()
        setDetails(mergeTechnicalUploadDetails(latestDetails, latestValues))
        setValues(latestValues)
      }

      if (isSpecialist && latestDetails?.formStage === 'ZbieranieInformacji') {
        setIsEditing(true)
        setIsModeInitialized(true)
      }

      return true
    } catch (err: unknown) {
      setErrorFromUnknown(err)
      return false
    } finally {
      setIsUploadingAdditionalTechnicalAttachment(false)
    }
  }

  async function downloadAdditionalTechnicalAttachment(
    attachmentId: string,
    preferredFileName?: string,
  ): Promise<boolean> {
    clearError()

    try {
      const { blob, fileName } = await api.downloadOrderV2TechnicalAdditionalAttachment(orderId, attachmentId)
      saveBlobAsFile(blob, fileName || preferredFileName || 'technical-additional-attachment')
      return true
    } catch (err: unknown) {
      setErrorFromUnknown(err)
      return false
    }
  }

  async function deleteAdditionalTechnicalAttachment(attachmentId: string): Promise<boolean> {
    clearError()
    setSaveFeedback(null)
    setDeletingAdditionalTechnicalAttachmentIds((current) => new Set(current).add(attachmentId))

    try {
      const updated = await api.deleteOrderV2TechnicalAdditionalAttachment(orderId, attachmentId)
      const nextValues = buildSpecialistTechnicalValues(
        updated.stageData?.dataCollection?.specialistTechnical ?? null,
      )
      await refreshDetailsAndHistory()
      setDetails(mergeTechnicalUploadDetails(updated, nextValues))
      setValues(nextValues)
      return true
    } catch (err: unknown) {
      setErrorFromUnknown(err)
      return false
    } finally {
      setDeletingAdditionalTechnicalAttachmentIds((current) => {
        const next = new Set(current)
        next.delete(attachmentId)
        return next
      })
    }
  }

  return {
    values,
    oldTechnologyFileName,
    newTechnologyFileName,
    aggregatesLocationAttachmentFileName,
    isUploadingOldTechnology,
    isUploadingNewTechnology,
    isUploadingAggregatesLocationAttachment,
    isDeletingAggregatesLocationAttachment,
    isUploadingAdditionalTechnicalAttachment,
    deletingAdditionalTechnicalAttachmentIds,
    isEditing,
    error,
    missingFields,
    warehousemen,
    warehouseObjectCatalog,
    isLoadingWarehousemen,
    saveFeedback,
    isSaving,
    isComplete,
    clearError,
    setErrorFromUnknown,
    setField,
    enterEditMode,
    isFieldMissing,
    saveTechnicalStage,
    uploadTechnicalPdf,
    downloadTechnicalPdf,
    uploadAggregatesLocationAttachment,
    downloadAggregatesLocationAttachment,
    deleteAggregatesLocationAttachment,
    uploadAdditionalTechnicalAttachments,
    downloadAdditionalTechnicalAttachment,
    deleteAdditionalTechnicalAttachment,
  }
}
