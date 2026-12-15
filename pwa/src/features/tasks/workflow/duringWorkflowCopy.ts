import { createCatalogTranslator, type CatalogTranslator } from '../../../i18n/catalogTranslator'
import { DEFAULT_LANGUAGE } from '../../../i18n/messages'
import type { DuringCroPhotoKey, DuringShotKey } from './duringWorkflowTypes'

type DuringCopyTranslator = Pick<CatalogTranslator, 't' | 'tx'>

export type DuringWorkflowCopy = {
  requiredShots: ReadonlyArray<{ key: DuringShotKey; label: string }>
  croPhotos: ReadonlyArray<{ key: DuringCroPhotoKey; label: string }>
  clientWarehouseBadge: string
  missingOnStoreBadge: string
  cancelledWithReasonBadge: string
  formatExtraPhotoLabel: (index: number) => string
}

export function buildDuringWorkflowCopy({ t, tx }: DuringCopyTranslator): DuringWorkflowCopy {
  return {
    requiredShots: [
      { key: 'front', label: t('workflow.during.model.shots.front') },
      { key: 'right', label: t('workflow.during.model.shots.right') },
      { key: 'left', label: t('workflow.during.model.shots.left') },
      { key: 'back', label: t('workflow.during.model.shots.back') },
    ],
    croPhotos: [
      { key: 'nameplate', label: t('workflow.during.model.croPhotos.nameplate') },
      { key: 'scaleWithCylinder', label: t('workflow.during.model.croPhotos.scaleWithCylinder') },
    ],
    clientWarehouseBadge: t('workflow.during.object.clientWarehouse'),
    missingOnStoreBadge: t('workflow.during.object.missingOnStore.badge'),
    cancelledWithReasonBadge: t('workflow.during.object.cancelled.badge'),
    formatExtraPhotoLabel: (index) => tx('workflow.photoEvidence.extraLabel', { index }),
  }
}

export const DEFAULT_DURING_WORKFLOW_COPY = buildDuringWorkflowCopy(createCatalogTranslator(DEFAULT_LANGUAGE))
