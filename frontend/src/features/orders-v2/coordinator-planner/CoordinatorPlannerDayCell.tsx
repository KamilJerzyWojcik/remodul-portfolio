import type { ReactNode } from 'react'

const PLANNER_ROW_HEIGHT_CLASS = 'h-[9rem]'

export function CoordinatorPlannerDayCell({
  isToday,
  children,
}: {
  isToday: boolean
  children: ReactNode
}) {
  return (
    <td className={`${PLANNER_ROW_HEIGHT_CLASS} border-b border-border px-2 py-2 align-top ${isToday ? 'bg-primary/5' : 'bg-surface'}`}>
      {children}
    </td>
  )
}
