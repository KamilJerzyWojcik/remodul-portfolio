export const MODERNIZATION_PROTOCOL_PDF_INPUT_ACCEPT = '.pdf,application/pdf'
export const MODERNIZATION_PROTOCOL_PHOTO_INPUT_ACCEPT = 'image/jpeg,image/jpg,image/png,.jpg,.jpeg,.png'
export const MODERNIZATION_PROTOCOL_MAX_PHOTOS = 50
export const MODERNIZATION_PROTOCOL_MAX_FILE_BYTES = 5 * 1024 * 1024

export type ModernizationProtocolPackageKind = 'pdf' | 'photos'

export type ModernizationProtocolValidationError =
  | 'empty'
  | 'unsupported'
  | 'mixed'
  | 'onePdf'
  | 'tooManyPhotos'
  | 'tooLarge'

export type ModernizationProtocolValidationResult =
  | {
    ok: true
    kind: ModernizationProtocolPackageKind
    files: File[]
  }
  | {
    ok: false
    error: ModernizationProtocolValidationError
    files: File[]
  }

function extensionOf(fileName: string): string {
  const dotIndex = fileName.lastIndexOf('.')
  return dotIndex >= 0 ? fileName.slice(dotIndex).toLowerCase() : ''
}

export function isModernizationProtocolPdf(file: File): boolean {
  return file.type === 'application/pdf' || extensionOf(file.name) === '.pdf'
}

export function isModernizationProtocolPhoto(file: File): boolean {
  const extension = extensionOf(file.name)
  return (
    file.type === 'image/jpeg'
    || file.type === 'image/jpg'
    || file.type === 'image/png'
    || extension === '.jpg'
    || extension === '.jpeg'
    || extension === '.png'
  )
}

export function validateModernizationProtocolFiles(inputFiles: File[]): ModernizationProtocolValidationResult {
  const files = inputFiles.filter((file) => file.size > 0 || file.name)
  if (files.length === 0) {
    return { ok: false, error: 'empty', files }
  }

  if (files.some((file) => file.size > MODERNIZATION_PROTOCOL_MAX_FILE_BYTES)) {
    return { ok: false, error: 'tooLarge', files }
  }

  const pdfFiles = files.filter(isModernizationProtocolPdf)
  const photoFiles = files.filter(isModernizationProtocolPhoto)
  if (pdfFiles.length + photoFiles.length !== files.length) {
    return { ok: false, error: 'unsupported', files }
  }

  if (pdfFiles.length > 0 && photoFiles.length > 0) {
    return { ok: false, error: 'mixed', files }
  }

  if (pdfFiles.length > 1) {
    return { ok: false, error: 'onePdf', files }
  }

  if (photoFiles.length > MODERNIZATION_PROTOCOL_MAX_PHOTOS) {
    return { ok: false, error: 'tooManyPhotos', files }
  }

  return {
    ok: true,
    kind: pdfFiles.length === 1 ? 'pdf' : 'photos',
    files,
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
