import type { WorkDocumentationStep, BannerVariant } from './components'
import type { StatusType } from './styles/work-documentationSectionColors'
import type { buildWorkDocumentationPageVm } from './work-documentationPageVm'

type WorkDocumentationPageVm = ReturnType<typeof buildWorkDocumentationPageVm>
type Translate = (key: string) => string

export function isCroCompletedStatus(status: WorkDocumentationPageVm['croSection']['status']) {
  return status === 'confirmed_by_coordinator' || status === 'measured'
}

export function buildWorkDocumentationProgressSteps(vm: WorkDocumentationPageVm, t: Translate): WorkDocumentationStep[] {
  const beforeStatus: WorkDocumentationStep['status'] = vm.beforeApprovalState === 'approved' ? 'completed'
    : vm.beforeApprovalState === 'pending' ? 'current'
    : vm.beforeApprovalState === 'rejected' ? 'error'
    : 'pending'

  const beforeSublabel = vm.currentBefore.photos.length > 0
    ? `${vm.currentBefore.photos.length} ${t('ordersV2.workDocumentation.progress.photos')}`
    : t('ordersV2.workDocumentation.progress.awaiting')

  const duringCompleted = vm.duringSection.objects.filter(o => o.completeness === 'complete').length
  const duringTotal = vm.duringSection.objects.length
  const duringStatus: WorkDocumentationStep['status'] = duringTotal > 0 && duringCompleted === duringTotal ? 'completed'
    : duringCompleted > 0 ? 'current'
    : 'pending'
  const duringSublabel = duringTotal > 0
    ? `${duringCompleted}/${duringTotal} obj.`
    : t('ordersV2.workDocumentation.progress.awaiting')

  const afterStatus: WorkDocumentationStep['status'] = vm.afterReviewState === 'confirmed' ? 'completed'
    : vm.afterReviewState === 'pending' ? 'current'
    : vm.afterReviewState === 'rejected' ? 'error'
    : vm.afterSection.photos.length > 0 ? 'completed' : 'pending'
  const afterSublabel = vm.afterSection.photos.length > 0
    ? `${vm.afterSection.photos.length} ${t('ordersV2.workDocumentation.progress.photos')}`
    : t('ordersV2.workDocumentation.progress.awaiting')

  const croStatus: WorkDocumentationStep['status'] = isCroCompletedStatus(vm.croSection.status) ? 'completed'
    : vm.croSection.canCoordinatorComplete ? 'current'
    : 'pending'
  const croSublabel = vm.croSection.quantityKg
    ? `${vm.croSection.quantityKg} kg`
    : t('ordersV2.workDocumentation.progress.awaiting')

  return [
    { id: 'before', label: t('ordersV2.workDocumentation.sections.before'), status: beforeStatus, sublabel: beforeSublabel },
    { id: 'during', label: t('ordersV2.workDocumentation.sections.during'), status: duringStatus, sublabel: duringSublabel },
    ...(vm.croSection.required ? [{ id: 'cro' as const, label: 'CRO', status: croStatus, sublabel: croSublabel }] : []),
    { id: 'after', label: t('ordersV2.workDocumentation.sections.after'), status: afterStatus, sublabel: afterSublabel },
  ]
}

export function buildWorkDocumentationStatusBanner({
  canDecideAfter,
  canDecideBefore,
  t,
  vm,
}: {
  canDecideAfter: boolean
  canDecideBefore: boolean
  t: Translate
  vm: WorkDocumentationPageVm
}): { variant: BannerVariant; title: string; description?: string; items: string[] } | null {
  if (vm.isSealed) {
    return null
  }

  const actionItems: string[] = []

  if (canDecideBefore) {
    actionItems.push(t('ordersV2.workDocumentation.statusBanner.acceptBefore'))
  }
  if (canDecideAfter) {
    actionItems.push(t('ordersV2.workDocumentation.statusBanner.acceptAfter'))
  }
  if (vm.croSection.canCoordinatorComplete) {
    actionItems.push(t('ordersV2.workDocumentation.statusBanner.confirmCro'))
  }

  if (vm.completeness === 'complete' && vm.canApprove) {
    return {
      variant: 'success',
      title: t('ordersV2.workDocumentation.statusBanner.readyTitle'),
      description: t('ordersV2.workDocumentation.statusBanner.readyDescription'),
      items: [],
    }
  }

  if (actionItems.length > 0) {
    return {
      variant: 'warning',
      title: t('ordersV2.workDocumentation.statusBanner.actionTitle'),
      items: actionItems,
    }
  }

  if (vm.completeness === 'partial') {
    return {
      variant: 'info',
      title: t('ordersV2.workDocumentation.statusBanner.waitingTitle'),
      description: t('ordersV2.workDocumentation.statusBanner.waitingDescription'),
      items: [],
    }
  }

  return null
}

export function getWorkDocumentationSectionStatusType(
  vm: WorkDocumentationPageVm,
  sectionKey: 'before' | 'during' | 'after' | 'cro',
): StatusType {
  switch (sectionKey) {
    case 'before':
      return vm.beforeApprovalState === 'approved' ? 'complete'
        : vm.beforeApprovalState === 'rejected' ? 'error'
        : vm.currentBefore.photos.length > 0 ? 'partial' : 'pending'
    case 'during': {
      const duringCompleted = vm.duringSection.objects.filter(o => o.completeness === 'complete').length
      const duringTotal = vm.duringSection.objects.length
      return duringTotal > 0 && duringCompleted === duringTotal ? 'complete'
        : duringCompleted > 0 ? 'partial' : 'pending'
    }
    case 'after':
      return vm.afterReviewState === 'confirmed' ? 'complete'
        : vm.afterReviewState === 'rejected' ? 'error'
        : vm.afterSection.photos.length > 0 ? 'partial' : 'pending'
    case 'cro':
      return isCroCompletedStatus(vm.croSection.status) ? 'complete'
        : vm.croSection.quantityKg ? 'partial' : 'pending'
  }
}
