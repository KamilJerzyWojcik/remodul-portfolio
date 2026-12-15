import { useCallback, useState, useRef, type DragEvent, type ChangeEvent } from 'react'
import { cn } from '../../lib/utils'
import { Upload, File, X, Check, AlertCircle, Loader2, FileText } from 'lucide-react'
import { Button } from './Button'

// ============================================================================
// Types
// ============================================================================

export interface UploadedFile {
  id: string
  name: string
  size: number
  type: string
  url?: string
  status: 'uploading' | 'success' | 'error'
  progress?: number
  error?: string
  inputTestId?: string
}

export interface FileUploadZoneProps {
  accept?: string
  maxSize?: number // in bytes
  maxFiles?: number
  multiple?: boolean
  disabled?: boolean
  files?: UploadedFile[]
  inputTestId?: string
  onFilesChange?: (files: File[]) => void
  onFileRemove?: (fileId: string) => void
  onUpload?: (files: File[]) => Promise<void>
  className?: string
  label?: string
  description?: string
  error?: string
}

// ============================================================================
// Utils
// ============================================================================

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`
}

function getFileIcon(type: string) {
  if (type.includes('pdf')) return <FileText className="h-5 w-5 text-red-500" />
  if (type.includes('image')) return <File className="h-5 w-5 text-blue-500" />
  return <File className="h-5 w-5 text-muted" />
}

// ============================================================================
// FileUploadZone
// ============================================================================

export function FileUploadZone({
  accept = '*',
  maxSize = 10 * 1024 * 1024, // 10MB default
  maxFiles = 1,
  multiple = false,
  disabled = false,
  files = [],
  onFilesChange,
  onFileRemove,
  onUpload,
  className,
  label = 'Przeciagnij plik tutaj',
  description,
  error,
  inputTestId,
}: FileUploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const validateFiles = useCallback((fileList: File[]): { valid: File[]; errors: string[] } => {
    const valid: File[] = []
    const errors: string[] = []

    for (const file of fileList) {
      // Check file size
      if (file.size > maxSize) {
        errors.push(`${file.name}: Plik jest za duzy (max ${formatFileSize(maxSize)})`)
        continue
      }

      // Check file type
      if (accept !== '*') {
        const acceptedTypes = accept.split(',').map(t => t.trim())
        const isAccepted = acceptedTypes.some(type => {
          if (type.startsWith('.')) {
            return file.name.toLowerCase().endsWith(type.toLowerCase())
          }
          if (type.endsWith('/*')) {
            return file.type.startsWith(type.replace('/*', '/'))
          }
          return file.type === type
        })
        
        if (!isAccepted) {
          errors.push(`${file.name}: Nieobslugiwany format pliku`)
          continue
        }
      }

      valid.push(file)
    }

    // Check max files
    const totalFiles = files.length + valid.length
    if (totalFiles > maxFiles) {
      const allowed = maxFiles - files.length
      if (allowed > 0) {
        valid.splice(allowed)
        errors.push(`Mozna dodac maksymalnie ${maxFiles} ${maxFiles === 1 ? 'plik' : 'plikow'}`)
      } else {
        errors.push(`Osiagnieto limit ${maxFiles} ${maxFiles === 1 ? 'pliku' : 'plikow'}`)
        return { valid: [], errors }
      }
    }

    return { valid, errors }
  }, [accept, maxSize, maxFiles, files.length])

  const handleFiles = useCallback(async (fileList: File[]) => {
    const { valid, errors } = validateFiles(fileList)
    
    if (errors.length > 0) {
      setLocalError(errors[0])
      setTimeout(() => setLocalError(null), 5000)
    }

    if (valid.length > 0) {
      setLocalError(null)
      onFilesChange?.(valid)
      
      if (onUpload) {
        await onUpload(valid)
      }
    }
  }, [validateFiles, onFilesChange, onUpload])

  const handleDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (!disabled) {
      setIsDragging(true)
    }
  }, [disabled])

  const handleDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)

    if (disabled) return

    const droppedFiles = Array.from(e.dataTransfer.files)
    handleFiles(droppedFiles)
  }, [disabled, handleFiles])

  const handleInputChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || [])
    handleFiles(selectedFiles)
    
    // Reset input
    if (inputRef.current) {
      inputRef.current.value = ''
    }
  }, [handleFiles])

  const handleClick = useCallback(() => {
    if (!disabled) {
      inputRef.current?.click()
    }
  }, [disabled])

  const displayError = error || localError
  const hasFiles = files.length > 0
  const canAddMore = files.length < maxFiles

  return (
    <div className={cn('space-y-3', className)}>
      {/* Drop zone */}
      {canAddMore && (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          onClick={handleClick}
          onKeyDown={(e) => e.key === 'Enter' && handleClick()}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            'relative flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-8 text-center transition-colors',
            isDragging
              ? 'border-primary bg-primary/5'
              : 'border-border bg-surface hover:border-primary/50 hover:bg-surface-secondary',
            disabled && 'cursor-not-allowed opacity-50',
            displayError && 'border-error',
            !disabled && 'cursor-pointer'
          )}
        >
          <input
            ref={inputRef}
            type="file"
            accept={accept}
            multiple={multiple}
            disabled={disabled}
            onChange={handleInputChange}
            className="sr-only"
            data-testid={inputTestId}
          />

          <div className={cn(
            'mb-3 flex h-12 w-12 items-center justify-center rounded-full',
            isDragging ? 'bg-primary/10' : 'bg-surface-secondary'
          )}>
            <Upload className={cn(
              'h-6 w-6',
              isDragging ? 'text-primary' : 'text-muted'
            )} />
          </div>

          <p className="text-sm font-medium text-ink">{label}</p>
          <p className="mt-1 text-xs text-muted">
            {description || `lub kliknij aby wybrac (max ${formatFileSize(maxSize)})`}
          </p>
        </div>
      )}

      {/* Error message */}
      {displayError && (
        <div className="flex items-center gap-2 text-sm text-error">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{displayError}</span>
        </div>
      )}

      {/* File list */}
      {hasFiles && (
        <ul className="space-y-2">
          {files.map((file) => (
            <li
              key={file.id}
              className={cn(
                'flex items-center gap-3 rounded-lg border p-3',
                file.status === 'error'
                  ? 'border-error/30 bg-error/5'
                  : 'border-border bg-surface-secondary'
              )}
            >
              {/* File icon */}
              {getFileIcon(file.type)}

              {/* File info */}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{file.name}</p>
                <p className="text-xs text-muted">{formatFileSize(file.size)}</p>
                
                {/* Progress bar */}
                {file.status === 'uploading' && file.progress !== undefined && (
                  <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-border">
                    <div
                      className="h-full bg-primary transition-all"
                      style={{ width: `${file.progress}%` }}
                    />
                  </div>
                )}

                {/* Error message */}
                {file.status === 'error' && file.error && (
                  <p className="mt-1 text-xs text-error">{file.error}</p>
                )}
              </div>

              {/* Status indicator */}
              <div className="shrink-0">
                {file.status === 'uploading' && (
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                )}
                {file.status === 'success' && (
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-success/10">
                    <Check className="h-4 w-4 text-success" />
                  </div>
                )}
                {file.status === 'error' && (
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-error/10">
                    <AlertCircle className="h-4 w-4 text-error" />
                  </div>
                )}
              </div>

              {/* Remove button */}
              {onFileRemove && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onFileRemove(file.id)}
                  className="h-8 w-8 p-0 text-muted hover:text-error"
                >
                  <X className="h-4 w-4" />
                  <span className="sr-only">Usun plik</span>
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ============================================================================
// Simple File Input (for existing uploaded files)
// ============================================================================

interface SimpleFileDisplayProps {
  fileName: string
  fileUrl?: string
  onDownload?: () => void
  onRemove?: () => void
  onReplace?: () => void
  className?: string
}

export function SimpleFileDisplay({
  fileName,
  fileUrl,
  onDownload,
  onRemove,
  onReplace,
  className,
}: SimpleFileDisplayProps) {
  return (
    <div className={cn(
      'flex items-center gap-3 rounded-lg border border-border bg-surface-secondary p-3',
      className
    )}>
      <FileText className="h-5 w-5 shrink-0 text-red-500" />
      
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink" title={fileUrl ?? fileName}>{fileName}</p>
      </div>

      <div className="flex items-center gap-1">
        {onDownload && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onDownload}
          >
            Pobierz
          </Button>
        )}
        {onReplace && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onReplace}
          >
            Zmien
          </Button>
        )}
        {onRemove && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onRemove}
            className="text-muted hover:text-error"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  )
}
