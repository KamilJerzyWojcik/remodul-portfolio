import type { ReactNode } from 'react'
import { cn } from '../../lib/utils'
import { useIsPdfMode } from '../contexts/PdfModeContext'

/**
 * PDF-Safe Components
 * 
 * These components automatically detect PDF mode and apply appropriate styles.
 * Use these in workDocumentation pages and other printable content.
 */

// =============================================================================
// PDF-Safe Section
// =============================================================================

interface PdfSectionProps {
  children: ReactNode
  className?: string
  testId?: string
  /** Force page break before this section */
  pageBreakBefore?: boolean
  /** Force page break after this section */
  pageBreakAfter?: boolean
  /** Prevent page break inside this section */
  keepTogether?: boolean
}

export function PdfSection({
  children,
  className,
  testId,
  pageBreakBefore = false,
  pageBreakAfter = false,
  keepTogether = false,
}: PdfSectionProps) {
  const isPdfMode = useIsPdfMode()

  return (
    <section
      data-testid={testId}
      className={cn(
        'rounded-surface border border-border bg-surface p-5',
        isPdfMode && 'bg-white border-[var(--pdf-border)]',
        pageBreakBefore && 'pdf-page-break-before',
        pageBreakAfter && 'pdf-page-break-after',
        keepTogether && 'pdf-keep-together',
        className
      )}
    >
      {children}
    </section>
  )
}

// =============================================================================
// PDF-Safe Card
// =============================================================================

interface PdfCardProps {
  children: ReactNode
  className?: string
  testId?: string
  /** Variant for visual styling */
  variant?: 'default' | 'muted' | 'warning' | 'success' | 'danger' | 'info' | 'brand'
  /** Prevent page break inside */
  keepTogether?: boolean
}

const pdfCardVariants: Record<NonNullable<PdfCardProps['variant']>, string> = {
  default: 'pdf-chip-muted',
  muted: 'pdf-chip-muted',
  warning: 'pdf-tone-warning',
  success: 'pdf-tone-success',
  danger: 'pdf-tone-danger',
  info: 'pdf-tone-info',
  brand: 'pdf-tone-brand',
}

const normalCardVariants: Record<NonNullable<PdfCardProps['variant']>, string> = {
  default: 'border-border bg-surface',
  muted: 'border-border bg-surface-2',
  warning: 'border-warning-border bg-warning-surface',
  success: 'border-success-border bg-success-surface',
  danger: 'border-red-300 bg-red-50',
  info: 'border-blue-300 bg-blue-50',
  brand: 'border-primary/30 bg-primary/10',
}

export function PdfCard({
  children,
  className,
  testId,
  variant = 'default',
  keepTogether = true,
}: PdfCardProps) {
  const isPdfMode = useIsPdfMode()
  const variantClass = isPdfMode ? pdfCardVariants[variant] : normalCardVariants[variant]

  return (
    <div
      data-testid={testId}
      className={cn(
        'rounded-control border p-4',
        variantClass,
        keepTogether && 'pdf-keep-together',
        className
      )}
    >
      {children}
    </div>
  )
}

// =============================================================================
// PDF-Safe Badge/Chip
// =============================================================================

interface PdfBadgeProps {
  children: ReactNode
  className?: string
  variant?: 'default' | 'muted' | 'warning' | 'success' | 'danger' | 'info' | 'brand'
  size?: 'sm' | 'md'
}

const pdfBadgeVariants: Record<NonNullable<PdfBadgeProps['variant']>, string> = {
  default: 'pdf-chip-muted',
  muted: 'pdf-chip-muted',
  warning: 'pdf-tone-warning',
  success: 'pdf-tone-success',
  danger: 'pdf-tone-danger',
  info: 'pdf-tone-info',
  brand: 'pdf-tone-brand',
}

const normalBadgeVariants: Record<NonNullable<PdfBadgeProps['variant']>, string> = {
  default: 'border-border bg-surface text-ink',
  muted: 'border-border bg-surface-2 text-muted',
  warning: 'border-warning-border bg-warning-surface text-warning-ink',
  success: 'border-success-border bg-success-surface text-success-ink',
  danger: 'border-red-300 bg-red-50 text-red-800',
  info: 'border-blue-300 bg-blue-50 text-blue-800',
  brand: 'border-primary/30 bg-primary/10 text-primary',
}

const badgeSizes = {
  sm: 'px-2 py-0.5 text-xs',
  md: 'px-2.5 py-1 text-xs',
}

export function PdfBadge({
  children,
  className,
  variant = 'default',
  size = 'md',
}: PdfBadgeProps) {
  const isPdfMode = useIsPdfMode()
  const variantClass = isPdfMode ? pdfBadgeVariants[variant] : normalBadgeVariants[variant]

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border font-semibold',
        variantClass,
        badgeSizes[size],
        className
      )}
    >
      {children}
    </span>
  )
}

// =============================================================================
// PDF-Safe Table
// =============================================================================

interface PdfTableProps {
  children: ReactNode
  className?: string
  /** Header row content */
  header?: ReactNode
}

export function PdfTable({ children, className, header }: PdfTableProps) {
  const isPdfMode = useIsPdfMode()

  return (
    <div
      className={cn(
        'overflow-hidden rounded-control border',
        isPdfMode ? 'border-[var(--pdf-border)]' : 'border-border',
        className
      )}
    >
      <table className="w-full text-sm">
        {header && (
          <thead
            className={cn(
              'border-b',
              isPdfMode
                ? 'border-[var(--pdf-border)] bg-[#f5f8ff]'
                : 'border-border bg-surface-2'
            )}
          >
            {header}
          </thead>
        )}
        <tbody
          className={cn(
            '[&>tr:not(:last-child)]:border-b',
            isPdfMode
              ? '[&>tr:not(:last-child)]:border-[var(--pdf-border)]'
              : '[&>tr:not(:last-child)]:border-border'
          )}
        >
          {children}
        </tbody>
      </table>
    </div>
  )
}

export function PdfTableRow({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  const isPdfMode = useIsPdfMode()

  return (
    <tr
      className={cn(
        isPdfMode ? 'bg-white' : 'bg-surface',
        'pdf-keep-together',
        className
      )}
    >
      {children}
    </tr>
  )
}

export function PdfTableCell({
  children,
  className,
  header = false,
}: {
  children: ReactNode
  className?: string
  header?: boolean
}) {
  const Component = header ? 'th' : 'td'

  return (
    <Component
      className={cn(
        'px-3 py-2 text-left',
        header && 'font-semibold',
        className
      )}
    >
      {children}
    </Component>
  )
}

// =============================================================================
// PDF Page Break
// =============================================================================

export function PdfPageBreak() {
  return <div className="pdf-page-break-after" aria-hidden="true" />
}

// =============================================================================
// PDF-Safe Image
// =============================================================================

interface PdfImageProps {
  src: string
  alt: string
  className?: string
  /** Prevent breaking image across pages */
  keepTogether?: boolean
}

export function PdfImage({
  src,
  alt,
  className,
  keepTogether = true,
}: PdfImageProps) {
  return (
    <img
      src={src}
      alt={alt}
      loading="eager"
      decoding="sync"
      className={cn(
        'max-w-full',
        keepTogether && 'pdf-keep-together',
        className
      )}
    />
  )
}

// =============================================================================
// PDF Header (for document title/metadata)
// =============================================================================

interface PdfHeaderProps {
  title: string
  subtitle?: string
  metadata?: Array<{ label: string; value: string }>
  className?: string
}

export function PdfHeader({
  title,
  subtitle,
  metadata,
  className,
}: PdfHeaderProps) {
  const isPdfMode = useIsPdfMode()

  return (
    <header
      className={cn(
        'rounded-surface border p-6 pdf-keep-together',
        isPdfMode
          ? 'border-[var(--pdf-border)] bg-white'
          : 'border-border bg-surface',
        className
      )}
    >
      <h1 className="text-2xl font-bold text-ink">{title}</h1>
      {subtitle && (
        <p className="mt-1 text-base text-muted">{subtitle}</p>
      )}
      {metadata && metadata.length > 0 && (
        <dl className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {metadata.map(({ label, value }) => (
            <div key={label} className="flex flex-col">
              <dt className="text-xs font-medium text-muted">{label}</dt>
              <dd className="text-sm font-semibold text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </header>
  )
}
