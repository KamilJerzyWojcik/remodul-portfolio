import { ArrowLeft, Settings, Wifi, WifiOff, Cloud, CloudOff } from 'lucide-react'
import { Link } from 'react-router-dom'

export type SyncStatus = 'online' | 'offline' | 'syncing' | 'error'

export interface MobileWorkDocumentationHeaderProps {
  title: string
  subtitle?: string
  backHref: string
  syncStatus: SyncStatus
  syncLabel?: string
  onSettingsClick?: () => void
}

const syncStatusConfig: Record<SyncStatus, {
  icon: typeof Wifi
  className: string
  defaultLabel: string
}> = {
  online: {
    icon: Wifi,
    className: 'bg-emerald-100 text-emerald-700 border-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-700',
    defaultLabel: 'Online',
  },
  offline: {
    icon: WifiOff,
    className: 'bg-amber-100 text-amber-700 border-amber-300 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-700',
    defaultLabel: 'Offline',
  },
  syncing: {
    icon: Cloud,
    className: 'bg-blue-100 text-blue-700 border-blue-300 dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700 animate-pulse',
    defaultLabel: 'Synchronizacja...',
  },
  error: {
    icon: CloudOff,
    className: 'bg-red-100 text-red-700 border-red-300 dark:bg-red-900/40 dark:text-red-300 dark:border-red-700',
    defaultLabel: 'Blad synchronizacji',
  },
}

export function MobileWorkDocumentationHeader({
  title,
  subtitle,
  backHref,
  syncStatus,
  syncLabel,
  onSettingsClick,
}: MobileWorkDocumentationHeaderProps) {
  const StatusIcon = syncStatusConfig[syncStatus].icon
  const statusClass = syncStatusConfig[syncStatus].className
  const statusLabel = syncLabel ?? syncStatusConfig[syncStatus].defaultLabel

  return (
    <header className="mobile-header sticky top-0 z-40 border-b-2 border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-700 dark:bg-slate-900/95 safe-area-top">
      <div className="flex h-14 items-center justify-between gap-3 px-4">
        {/* Left: Back button */}
        <Link
          to={backHref}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition-colors active:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:active:bg-slate-700"
          aria-label="Powrot"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>

        {/* Center: Title */}
        <div className="flex-1 min-w-0 text-center">
          <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{subtitle}</p>
          )}
        </div>

        {/* Right: Sync status and settings */}
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusClass}`}
          >
            <StatusIcon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{statusLabel}</span>
          </span>

          {onSettingsClick && (
            <button
              type="button"
              onClick={onSettingsClick}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition-colors active:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:active:bg-slate-700"
              aria-label="Ustawienia"
            >
              <Settings className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>
    </header>
  )
}

// Subheader for order context
export interface MobileWorkDocumentationSubheaderProps {
  orderNumber: string
  location: string
  date: string
  statusLabel: string
  statusType: 'success' | 'warning' | 'info' | 'neutral'
}

const subheaderStatusStyles = {
  success: 'bg-emerald-500 text-white',
  warning: 'bg-amber-500 text-white',
  info: 'bg-blue-500 text-white',
  neutral: 'bg-slate-500 text-white',
}

export function MobileWorkDocumentationSubheader({
  orderNumber,
  location,
  date,
  statusLabel,
  statusType,
}: MobileWorkDocumentationSubheaderProps) {
  return (
    <div className="border-b-2 border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/50">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            {orderNumber}
          </p>
          <div className="mt-1 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="truncate">{location}</span>
            <span className="text-slate-400">•</span>
            <span className="shrink-0">{date}</span>
          </div>
        </div>
        <span
          className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${subheaderStatusStyles[statusType]}`}
        >
          {statusLabel}
        </span>
      </div>
    </div>
  )
}
