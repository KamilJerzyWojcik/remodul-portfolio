export { WorkDocumentationProgressStepper, WorkDocumentationProgressStepperCompact } from './WorkDocumentationProgressStepper'
export type { WorkDocumentationStep, WorkDocumentationStepStatus } from './WorkDocumentationProgressStepper'

export { WorkDocumentationStatusBanner } from './WorkDocumentationStatusBanner'
export type { BannerVariant, BannerAction } from './WorkDocumentationStatusBanner'

export { WorkDocumentationSectionWrapper } from './WorkDocumentationSectionWrapper'

export { WorkDocumentationEmptyState, WorkDocumentationPhotoPlaceholder } from './WorkDocumentationEmptyState'

export { WorkDocumentationObjectCard } from './WorkDocumentationObjectCard'
export { WorkDocumentationPhotoCard } from './WorkDocumentationPhotoCard'
export { AttemptsTimeline, DraftSection, WorkDocumentationSection } from './WorkDocumentationEvidenceSections'
export { getCroUploadStatus } from '../work-documentationCroPresentation'
export type { CroUploadStatus } from '../work-documentationCroPresentation'
export { WorkDocumentationCroSection } from './WorkDocumentationCroSection'
export { WorkDocumentationBackToTopButton } from './WorkDocumentationBackToTopButton'
export { WorkDocumentationDecisionPanel } from './WorkDocumentationDecisionPanel'

// Mobile WorkDocumentation Components (new redesign)
export { MobileWorkDocumentationSection, convertToMobilePhotos } from './MobileWorkDocumentationSection'
export type { MobileWorkDocumentationSectionProps, MobileWorkDocumentationPhoto, MobilePhotoStatus } from './MobileWorkDocumentationSection'

export { MobileWorkDocumentationHeader, MobileWorkDocumentationSubheader } from './MobileWorkDocumentationHeader'
export type { MobileWorkDocumentationHeaderProps, MobileWorkDocumentationSubheaderProps, SyncStatus } from './MobileWorkDocumentationHeader'

export { MobileWorkDocumentationBottomBar, MobileWorkDocumentationBottomBarSpacer } from './MobileWorkDocumentationBottomBar'
export type { MobileWorkDocumentationBottomBarProps, BottomBarAction } from './MobileWorkDocumentationBottomBar'

export { MobileWorkDocumentationObjectCard } from './MobileWorkDocumentationObjectCard'
export type { MobileWorkDocumentationObjectCardProps, ObjectPhotoSlot, ObjectCompleteness, ObjectPhotoSlotStatus } from './MobileWorkDocumentationObjectCard'

export { MobileWorkDocumentationCROSection } from './MobileWorkDocumentationCROSection'
export type { MobileWorkDocumentationCROSectionProps, CROPhotoSlot, CROStatus } from './MobileWorkDocumentationCROSection'

export { MobileWorkDocumentationCameraView } from './MobileWorkDocumentationCameraView'
export type { MobileWorkDocumentationCameraViewProps } from './MobileWorkDocumentationCameraView'
