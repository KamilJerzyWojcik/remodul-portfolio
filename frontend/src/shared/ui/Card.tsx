import React from 'react'
import {
  Card as SharedCard,
  CardContent,
  CardFooter,
  CardHeader,
  ClickableCard as SharedClickableCard,
} from '@remodul/ui-web'
import type {
  CardHeaderProps,
  CardProps as SharedCardProps,
  CardVariant,
  ClickableCardProps as SharedClickableCardProps,
} from '@remodul/ui-web'
import { cn } from '../../lib/utils'

export interface CardProps extends SharedCardProps {
  isPdfMode?: boolean
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(function Card(
  { className, isPdfMode, ...props },
  ref,
) {
  return <SharedCard ref={ref} className={cn(isPdfMode && 'pdf-panel-soft', className)} {...props} />
})

export { CardContent, CardFooter, CardHeader }
export type { CardHeaderProps, CardVariant }

export interface ClickableCardProps extends SharedClickableCardProps {
  isPdfMode?: boolean
}

export const ClickableCard = React.forwardRef<HTMLDivElement, ClickableCardProps>(
  function ClickableCard({ className, isPdfMode, ...props }, ref) {
    return (
      <SharedClickableCard
        ref={ref}
        className={cn(isPdfMode && 'pdf-panel-soft', className)}
        {...props}
      />
    )
  },
)
