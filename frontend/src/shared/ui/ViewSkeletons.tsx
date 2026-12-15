import { cn } from '../../lib/utils'
import { Skeleton, SkeletonCard, SkeletonTable } from './Skeleton'

/**
 * Skeleton for dashboard/list views with cards.
 */
export function DashboardSkeleton({
  cards = 6,
  columns = 3,
  className,
}: {
  cards?: number
  columns?: 1 | 2 | 3 | 4
  className?: string
}) {
  const gridCols = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
  }

  return (
    <div
      className={cn('space-y-6', className)}
      role="status"
      aria-label="Loading dashboard"
      aria-busy="true"
    >
      {/* Header skeleton */}
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-48" />
        <div className="flex gap-2">
          <Skeleton className="h-10 w-24" />
          <Skeleton className="h-10 w-32" />
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonCard key={i} lines={2} />
        ))}
      </div>

      {/* Cards grid */}
      <div className={cn('grid gap-4', gridCols[columns])}>
        {Array.from({ length: cards }).map((_, i) => (
          <SkeletonCard key={i} lines={3} />
        ))}
      </div>
    </div>
  )
}

/**
 * Skeleton for detail/form views.
 */
export function DetailsSkeleton({
  sections = 4,
  className,
}: {
  sections?: number
  className?: string
}) {
  return (
    <div
      className={cn('space-y-6', className)}
      role="status"
      aria-label="Loading details"
      aria-busy="true"
    >
      {/* Header with status */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-5 w-48" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-32" />
          <Skeleton className="h-10 w-24" />
        </div>
      </div>

      {/* Stepper */}
      <div className="flex items-center justify-between">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center gap-2">
            <Skeleton className="h-8 w-8 rounded-full" />
            <Skeleton className="h-4 w-20" />
          </div>
        ))}
      </div>

      {/* Sections */}
      {Array.from({ length: sections }).map((_, i) => (
        <div key={i} className="space-y-4 rounded-surface border border-border p-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-6 w-6 rounded-full" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, j) => (
              <div key={j} className="space-y-1">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-5 w-full" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/**
 * Skeleton for table/list views.
 */
export function TableViewSkeleton({
  rows = 10,
  columns = 5,
  className,
}: {
  rows?: number
  columns?: number
  className?: string
}) {
  return (
    <div
      className={cn('space-y-4', className)}
      role="status"
      aria-label="Loading table"
      aria-busy="true"
    >
      {/* Header with filters */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Skeleton className="h-8 w-48" />
        <div className="flex gap-2">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-10 w-32" />
          <Skeleton className="h-10 w-10" />
        </div>
      </div>

      {/* Table */}
      <SkeletonTable rows={rows} columns={columns} />

      {/* Pagination */}
      <div className="flex items-center justify-between">
        <Skeleton className="h-5 w-32" />
        <div className="flex gap-1">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-8" />
          ))}
        </div>
      </div>
    </div>
  )
}

/**
 * Skeleton for planner/calendar views.
 */
export function PlannerSkeleton({
  days = 7,
  rows = 4,
  className,
}: {
  days?: number
  rows?: number
  className?: string
}) {
  return (
    <div
      className={cn('space-y-4', className)}
      role="status"
      aria-label="Loading planner"
      aria-busy="true"
    >
      {/* Header with navigation */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-8" />
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-8 w-8" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-24" />
          <Skeleton className="h-10 w-10" />
        </div>
      </div>

      {/* Day headers */}
      <div className="flex gap-2">
        <Skeleton className="h-16 w-24 shrink-0" />
        {Array.from({ length: days }).map((_, i) => (
          <Skeleton key={i} className="h-16 flex-1" />
        ))}
      </div>

      {/* Grid rows */}
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <div key={rowIdx} className="flex gap-2">
          <Skeleton className="h-24 w-24 shrink-0" />
          {Array.from({ length: days }).map((_, i) => (
            <Skeleton key={i} className="h-24 flex-1" />
          ))}
        </div>
      ))}
    </div>
  )
}

/**
 * Skeleton for form views.
 */
export function FormSkeleton({
  fields = 6,
  className,
}: {
  fields?: number
  className?: string
}) {
  return (
    <div
      className={cn('space-y-6', className)}
      role="status"
      aria-label="Loading form"
      aria-busy="true"
    >
      {/* Title */}
      <Skeleton className="h-8 w-64" />

      {/* Form fields */}
      <div className="grid gap-6 sm:grid-cols-2">
        {Array.from({ length: fields }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-10 w-full" />
          </div>
        ))}
      </div>

      {/* Submit buttons */}
      <div className="flex justify-end gap-2">
        <Skeleton className="h-10 w-24" />
        <Skeleton className="h-10 w-32" />
      </div>
    </div>
  )
}

/**
 * Generic page skeleton with configurable layout.
 */
export function PageSkeleton({
  variant = 'default',
  className,
}: {
  variant?: 'default' | 'dashboard' | 'details' | 'table' | 'planner' | 'form'
  className?: string
}) {
  switch (variant) {
    case 'dashboard':
      return <DashboardSkeleton className={className} />
    case 'details':
      return <DetailsSkeleton className={className} />
    case 'table':
      return <TableViewSkeleton className={className} />
    case 'planner':
      return <PlannerSkeleton className={className} />
    case 'form':
      return <FormSkeleton className={className} />
    default:
      return <DashboardSkeleton className={className} />
  }
}
