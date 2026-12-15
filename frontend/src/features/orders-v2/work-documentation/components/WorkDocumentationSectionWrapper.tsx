import { ChevronDown, ChevronUp } from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { sectionColors, statusColors, type SectionId, type StatusType } from '../styles/work-documentationSectionColors'

interface WorkDocumentationSectionWrapperProps {
  id: SectionId
  title: string
  status: string
  statusType?: StatusType
  children: ReactNode
  collapsible?: boolean
  defaultCollapsed?: boolean
  testId?: string
  badge?: ReactNode
  headerActions?: ReactNode
}

export function WorkDocumentationSectionWrapper({
  id,
  title,
  status,
  statusType = 'pending',
  children,
  collapsible = false,
  defaultCollapsed = false,
  testId,
  badge,
  headerActions,
}: WorkDocumentationSectionWrapperProps) {
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed)
  const colors = sectionColors[id]

  return (
    <section
      data-testid={testId}
      className={`rounded-xl border-2 overflow-hidden ${colors.container}`}
    >
      {/* Accent bar at top */}
      <div className={`h-1.5 ${colors.accent}`} />
      
      {/* Header */}
      <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <h2 className={`text-lg font-bold ${colors.header}`}>{title}</h2>
          {badge}
        </div>
        
        <div className="flex items-center gap-3">
          <span className={`rounded-full border px-3 py-1.5 text-xs ${statusColors[statusType]}`}>
            {status}
          </span>
          {headerActions}
          {collapsible && (
            <button
              type="button"
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="rounded-lg p-1.5 text-slate-600 transition hover:bg-white/50 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              {isCollapsed ? <ChevronDown className="h-5 w-5" /> : <ChevronUp className="h-5 w-5" />}
            </button>
          )}
        </div>
      </div>
      
      {/* Content */}
      {!isCollapsed && (
        <div className="px-4 pb-5 sm:px-5">
          {children}
        </div>
      )}
    </section>
  )
}
