import { useRef } from 'react'
import { Download, FileText, Upload, X } from 'lucide-react'
import { Button } from '../../../../../shared/ui/Button'
import { TextareaAutoGrow } from '../../../../../shared/ui/TextareaAutoGrow'
import { cn } from '../../../../../lib/utils'

type TechnicalTextAttachmentInputProps = {
  id: string
  testId: string
  label: string
  hint: string
  uploadLabel: string
  value: string
  fileName?: string
  disabled?: boolean
  isUploading?: boolean
  isDeleting?: boolean
  minRows?: number
  onTextChange: (value: string) => void
  onUpload: (file: File) => Promise<unknown> | unknown
  onDownload: (fileName?: string) => Promise<unknown> | unknown
  onRemove: () => Promise<unknown> | unknown
}

const ACCEPTED_TYPES = 'application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png'

export function TechnicalTextAttachmentInput({
  id,
  testId,
  label,
  hint,
  uploadLabel,
  value,
  fileName,
  disabled = false,
  isUploading = false,
  isDeleting = false,
  minRows = 3,
  onTextChange,
  onUpload,
  onDownload,
  onRemove,
}: TechnicalTextAttachmentInputProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const busy = isUploading || isDeleting
  const hasFile = Boolean(fileName)

  return (
    <div className="rounded-lg border border-border bg-surface p-3" data-testid={`${testId}-field`}>
      <div className="space-y-3">
        <TextareaAutoGrow
          id={id}
          testId={testId}
          label={label}
          hint={hint}
          value={value}
          minRows={minRows}
          disabled={disabled}
          onChange={(event) => onTextChange(event.target.value)}
        />

        <div className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
          <input
            ref={inputRef}
            data-testid={`${testId}-file`}
            className="sr-only"
            type="file"
            accept={ACCEPTED_TYPES}
            disabled={disabled || busy}
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.currentTarget.value = ''
              if (file) void onUpload(file)
            }}
          />

          {hasFile ? (
            <div
              data-testid={`${testId}-uploaded`}
              className="flex min-w-0 flex-1 items-center gap-2 rounded-control bg-surface-secondary px-3 py-2 text-sm text-ink"
            >
              <FileText className="h-4 w-4 shrink-0 text-muted" />
              <span className="min-w-0 flex-1 truncate">{fileName}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                testId={`${testId}-download`}
                aria-label={`Pobierz ${fileName}`}
                title={`Pobierz ${fileName}`}
                disabled={disabled || busy}
                onClick={() => void onDownload(fileName)}
              >
                <Download className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                testId={`${testId}-remove`}
                aria-label={`Usun ${fileName}`}
                title={`Usun ${fileName}`}
                disabled={disabled || busy}
                loading={isDeleting}
                onClick={() => void onRemove()}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <div className="hidden flex-1 sm:block" aria-hidden="true" />
          )}

          <Button
            type="button"
            variant={hasFile ? 'secondary' : 'primary'}
            size="sm"
            disabled={disabled || busy}
            loading={isUploading}
            className={cn('shrink-0', hasFile ? '' : 'sm:self-end')}
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="mr-2 h-4 w-4" />
            {uploadLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
