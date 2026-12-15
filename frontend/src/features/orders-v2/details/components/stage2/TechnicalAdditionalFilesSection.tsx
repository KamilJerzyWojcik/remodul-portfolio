import { Download, FileText, Loader2, Trash2 } from 'lucide-react'
import type { OrdersV2TechnicalAdditionalAttachment } from '../../../ordersV2Api'
import { Button } from '../../../../../shared/ui/Button'
import { FileUploadZone } from '../../../../../shared/ui/FileUploadZone'
import { cn } from '../../../../../lib/utils'

const MAX_ADDITIONAL_TECHNICAL_FILES = 10
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024
const ACCEPTED_ADDITIONAL_TECHNICAL_FILE_TYPES = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png'

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / Math.pow(1024, index)).toFixed(index === 0 ? 0 : 1)} ${units[index]}`
}

export function TechnicalAdditionalFilesSection({
  attachments,
  isUploading,
  deletingAttachmentIds,
  disabled,
  onUpload,
  onDownload,
  onDelete,
  t,
}: {
  attachments: OrdersV2TechnicalAdditionalAttachment[]
  isUploading: boolean
  deletingAttachmentIds: Set<string>
  disabled: boolean
  onUpload: (files: File[]) => Promise<unknown>
  onDownload: (attachmentId: string, fileName: string) => Promise<void> | void
  onDelete: (attachmentId: string) => Promise<unknown>
  t: (key: string) => string
}) {
  const remainingSlots = Math.max(0, MAX_ADDITIONAL_TECHNICAL_FILES - attachments.length)
  const uploadDisabled = disabled || isUploading || remainingSlots <= 0

  return (
    <div className="space-y-4" data-testid="orders-v2-technical-additional-files">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">{t('ordersV2.technical.additionalFiles.description')}</p>
          <p className="mt-1 text-xs text-muted">{t('ordersV2.technical.additionalFiles.acceptedFormats')}</p>
        </div>
        <span className={cn(
          'inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold',
          remainingSlots <= 0 ? 'bg-warning/10 text-warning' : 'bg-primary/10 text-primary',
        )}>
          {attachments.length}/{MAX_ADDITIONAL_TECHNICAL_FILES}
        </span>
      </div>

      <FileUploadZone
        accept={ACCEPTED_ADDITIONAL_TECHNICAL_FILE_TYPES}
        maxSize={MAX_FILE_SIZE_BYTES}
        maxFiles={Math.max(1, remainingSlots)}
        multiple
        disabled={uploadDisabled}
        files={[]}
        inputTestId="orders-v2-technical-additional-files-input"
        label={isUploading
          ? t('ordersV2.technical.additionalFiles.uploading')
          : t('ordersV2.technical.additionalFiles.uploadLabel')}
        description={remainingSlots <= 0
          ? t('ordersV2.technical.additionalFiles.limitReached')
          : t('ordersV2.technical.additionalFiles.uploadDescription')}
        onFilesChange={(files) => {
          void onUpload(files)
        }}
      />

      {attachments.length === 0 ? (
        <p className="rounded-control border border-dashed border-border bg-surface-secondary px-3 py-2 text-sm text-muted">
          {t('ordersV2.technical.additionalFiles.empty')}
        </p>
      ) : (
        <ul className="space-y-2">
          {attachments.map((attachment) => {
            const isDeleting = deletingAttachmentIds.has(attachment.attachmentId)
            return (
              <li
                key={attachment.attachmentId}
                className="flex min-w-0 flex-wrap items-center gap-3 rounded-control border border-border bg-surface-secondary px-3 py-2"
              >
                <FileText className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{attachment.fileName}</p>
                  <p className="text-xs text-muted">{formatFileSize(attachment.sizeBytes)}</p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  testId={`orders-v2-technical-additional-files-download-${attachment.attachmentId}`}
                  disabled={disabled || isDeleting}
                  aria-label={`${t('ordersV2.technical.additionalFiles.download')} ${attachment.fileName}`}
                  onClick={() => void onDownload(attachment.attachmentId, attachment.fileName)}
                >
                  <Download className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  testId={`orders-v2-technical-additional-files-delete-${attachment.attachmentId}`}
                  disabled={disabled || isDeleting}
                  aria-label={`${t('ordersV2.technical.additionalFiles.delete')} ${attachment.fileName}`}
                  onClick={() => void onDelete(attachment.attachmentId)}
                >
                  {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
