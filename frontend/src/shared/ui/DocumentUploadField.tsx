import { useRef, useState } from 'react'
import { Button } from './Button'

export type DocumentUploadCommitMode = 'instant' | 'explicit'
export type DocumentUploadFieldMode = 'full' | 'simple'

type DocumentUploadFieldProps = {
  label: string
  valueFileName: string
  hasFile: boolean
  isUploading: boolean
  isEditable: boolean
  mode?: DocumentUploadFieldMode
  commitMode?: DocumentUploadCommitMode
  isEditing?: boolean
  disabled?: boolean
  error?: boolean
  fileTypeLabel?: string
  addLabel?: string
  replaceLabel?: string
  downloadLabel?: string
  editLabel?: string
  saveLabel?: string
  cancelLabel?: string
  emptySelectionLabel?: string
  accept?: string
  multiple?: boolean
  testIdPrefix: string
  onUpload: (file: File) => Promise<unknown>
  onUploadMany?: (files: File[]) => Promise<unknown>
  onDownload: () => Promise<void> | void
  onEditToggle?: (next: boolean) => void
}

export function DocumentUploadField({
  label,
  valueFileName,
  hasFile,
  isUploading,
  isEditable,
  mode = 'full',
  commitMode = 'instant',
  isEditing,
  disabled = false,
  error = false,
  fileTypeLabel = 'PDF',
  addLabel = 'Dodaj',
  replaceLabel = 'Zmien',
  downloadLabel = 'Pobierz',
  editLabel = 'Edytuj',
  saveLabel = 'Zapisz',
  cancelLabel = 'Anuluj',
  emptySelectionLabel = 'Brak wybranego pliku',
  accept = 'application/pdf,.pdf',
  multiple = false,
  testIdPrefix,
  onUpload,
  onUploadMany,
  onDownload,
  onEditToggle,
}: DocumentUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [internalEditing, setInternalEditing] = useState(!hasFile)
  const isSimpleMode = mode === 'simple'
  const editing = typeof isEditing === 'boolean' ? isEditing : internalEditing
  const canSelectFile = isEditable && (editing || !hasFile)
  const controlsDisabled = disabled || isUploading
  const hasSelectedFile = selectedFiles.length > 0
  const selectedFilesLabel = selectedFiles.map((file) => file.name).join(', ')

  function setEditing(next: boolean) {
    if (typeof isEditing !== 'boolean') {
      setInternalEditing(next)
    }
    onEditToggle?.(next)
  }

  async function commitUpload(files: File[]) {
    if (files.length === 0) return
    if (multiple && onUploadMany) {
      await onUploadMany(files)
    } else {
      await onUpload(files[0])
    }
    setSelectedFiles([])
  }

  async function handleFileSelection(files: File[]) {
    setSelectedFiles(files)
    if (files.length === 0) return
    if (isSimpleMode || commitMode === 'instant') {
      await commitUpload(files)
    }
  }

  async function handleSave() {
    if (selectedFiles.length === 0) return
    await commitUpload(selectedFiles)
  }

  const displayFileName = valueFileName || '-'
  const showSave = canSelectFile && commitMode === 'explicit'
  const showCancel = canSelectFile && hasFile
  const compactButtonClass = 'px-3 py-1.5 text-xs'

  if (isSimpleMode) {
    const showSelectionInfo = selectedFiles.length > 0 || !hasFile

    const containerClass = [
      'rounded-control border bg-surface px-3 py-3 text-sm text-ink',
      error ? 'ui-upload-error' : 'border-border',
    ].join(' ')

    return (
      <div className="space-y-2">
        <label className="block text-sm font-medium text-ink">{label}</label>
        <div data-testid={`${testIdPrefix}-uploaded`} className={containerClass}>
          {hasFile ? (
            <div className="text-xs text-muted">{fileTypeLabel}</div>
          ) : null}
          {hasFile ? (
            <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
              <span
                data-testid={`${testIdPrefix}-file-icon`}
                aria-hidden="true"
                className="inline-flex h-6 w-6 items-center justify-center rounded border border-border bg-surface2 text-[10px] font-bold text-muted"
              >
                PDF
              </span>
              <span
                data-testid={`${testIdPrefix}-name`}
                className="min-w-[140px] max-w-[260px] truncate font-semibold text-ink"
                title={displayFileName}
              >
                {displayFileName}
              </span>
              <Button
                type="button"
                variant="secondary"
                testId={`${testIdPrefix}-download`}
                className={compactButtonClass}
                disabled={controlsDisabled}
                onClick={() => void onDownload()}
              >
                {downloadLabel}
              </Button>
            </div>
          ) : (
            <div data-testid={`${testIdPrefix}-empty`} className="text-sm text-muted">
              Brak wgranego pliku PDF
            </div>
          )}
          {isEditable ? (
            <div className={`${hasFile ? 'mt-3 border-t border-border/70 pt-3' : 'mt-3'} flex flex-wrap items-center gap-2`}>
              <input
                ref={inputRef}
                id={`${testIdPrefix}-file`}
                data-testid={`${testIdPrefix}-file`}
                type="file"
                accept={accept}
                multiple={multiple}
                disabled={controlsDisabled}
                onChange={(event) => {
                  const files = Array.from(event.target.files ?? [])
                  void handleFileSelection(files)
                  event.currentTarget.value = ''
                }}
                className="sr-only"
              />
              <Button
                type="button"
                variant="secondary"
                testId={`${testIdPrefix}-select`}
                className={compactButtonClass}
                disabled={controlsDisabled}
                onClick={() => inputRef.current?.click()}
              >
                {hasFile ? replaceLabel : addLabel}
              </Button>
              {showSelectionInfo ? (
                <span
                  data-testid={`${testIdPrefix}-selected-file`}
                  className="max-w-[260px] truncate text-sm text-muted"
                  title={selectedFilesLabel}
                >
                  {selectedFilesLabel || emptySelectionLabel}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-ink">{label}</label>
      {canSelectFile ? (
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            id={`${testIdPrefix}-file`}
            data-testid={`${testIdPrefix}-file`}
            type="file"
            accept={accept}
            multiple={multiple}
            disabled={controlsDisabled}
            onChange={(event) => {
              const files = Array.from(event.target.files ?? [])
              void handleFileSelection(files)
              event.currentTarget.value = ''
            }}
            className="sr-only"
          />
          <Button
            type="button"
            variant="secondary"
            testId={`${testIdPrefix}-select`}
            disabled={controlsDisabled}
            onClick={() => inputRef.current?.click()}
          >
            {hasFile ? replaceLabel : addLabel}
          </Button>
          <span
            data-testid={`${testIdPrefix}-selected-file`}
            className="max-w-[260px] truncate text-sm text-muted"
            title={selectedFilesLabel}
          >
            {selectedFilesLabel || emptySelectionLabel}
          </span>
        </div>
      ) : null}

      {hasFile ? (
        <div
          data-testid={`${testIdPrefix}-uploaded`}
          className="rounded-control border border-border bg-surface px-3 py-2 text-sm text-ink"
        >
          <div className="text-xs text-muted">{fileTypeLabel}</div>
          <div className="mt-1 flex min-w-0 items-center gap-2">
            <span
              data-testid={`${testIdPrefix}-name`}
              className="max-w-[260px] truncate font-semibold text-ink"
              title={displayFileName}
            >
              {displayFileName}
            </span>
            {!canSelectFile ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  testId={`${testIdPrefix}-download`}
                  onClick={() => void onDownload()}
                >
                  {downloadLabel}
                </Button>
                {isEditable ? (
                  <Button
                    type="button"
                    variant="secondary"
                    testId={`${testIdPrefix}-edit`}
                    disabled={controlsDisabled}
                    onClick={() => {
                      setSelectedFiles([])
                      setEditing(true)
                    }}
                  >
                    {editLabel}
                  </Button>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      {showSave || showCancel ? (
        <div className="flex flex-wrap gap-2">
          {showSave ? (
            <Button
              type="button"
              variant="secondary"
              testId={`${testIdPrefix}-save`}
              disabled={controlsDisabled || !hasSelectedFile}
              onClick={() => void handleSave()}
            >
              {saveLabel}
            </Button>
          ) : null}
          {showCancel ? (
            <Button
              type="button"
              variant="ghost"
              testId={`${testIdPrefix}-cancel-edit`}
              disabled={controlsDisabled}
                  onClick={() => {
                    setSelectedFiles([])
                    setEditing(false)
                  }}
                >
              {cancelLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
