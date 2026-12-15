import { Camera, Clock, FileQuestion, ImageOff } from 'lucide-react'

type EmptyStateVariant = 'waiting' | 'no-data' | 'no-photos' | 'pending'

interface WorkDocumentationEmptyStateProps {
  variant: EmptyStateVariant
  title: string
  description?: string
  hint?: string
  className?: string
}

const variantIcons = {
  waiting: Clock,
  'no-data': FileQuestion,
  'no-photos': ImageOff,
  pending: Camera,
}

const variantColors = {
  waiting: 'text-sky-500 dark:text-sky-400',
  'no-data': 'text-slate-500 dark:text-slate-400',
  'no-photos': 'text-slate-500 dark:text-slate-400',
  pending: 'text-amber-500 dark:text-amber-400',
}

export function WorkDocumentationEmptyState({
  variant,
  title,
  description,
  hint,
  className = '',
}: WorkDocumentationEmptyStateProps) {
  const Icon = variantIcons[variant]
  const iconColor = variantColors[variant]

  return (
    <div
      className={`
        flex flex-col items-center justify-center rounded-xl border-2 border-dashed 
        border-slate-300 bg-white px-6 py-10 text-center
        dark:border-slate-600 dark:bg-slate-800
        ${className}
      `}
    >
      <div className={`rounded-full bg-slate-100 p-4 dark:bg-slate-700 ${iconColor}`}>
        <Icon className="h-8 w-8" />
      </div>
      <h4 className="mt-4 font-semibold text-slate-800 dark:text-slate-100">
        {title}
      </h4>
      {description && (
        <p className="mt-1 max-w-xs text-sm text-slate-600 dark:text-slate-300">
          {description}
        </p>
      )}
      {hint && (
        <p className="mt-3 rounded-lg bg-slate-100 px-3 py-1.5 text-xs text-slate-700 dark:bg-slate-700 dark:text-slate-300">
          {hint}
        </p>
      )}
    </div>
  )
}

// Image placeholder for photo slots
export function WorkDocumentationPhotoPlaceholder({ className = '' }: { className?: string }) {
  return (
    <div
      className={`
        flex aspect-[4/3] flex-col items-center justify-center rounded-lg 
        border-2 border-dashed border-slate-300 bg-white
        dark:border-slate-600 dark:bg-slate-800
        ${className}
      `}
    >
      <ImageOff className="h-8 w-8 text-slate-400 dark:text-slate-500" />
      <span className="mt-2 text-xs text-slate-500 dark:text-slate-400">Brak zdjecia</span>
    </div>
  )
}
