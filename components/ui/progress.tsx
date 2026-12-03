'use client'

import * as React from 'react'
import { cn } from '@/lib/utils/cn'

interface ProgressProps extends React.HTMLAttributes<HTMLDivElement> {
  value?: number
  max?: number
  indicatorClassName?: string
}

const Progress = React.forwardRef<HTMLDivElement, ProgressProps>(
  ({ className, value = 0, max = 100, indicatorClassName, ...props }, ref) => {
    const percentage = Math.min(Math.max((value / max) * 100, 0), 100)
    // Widget só quando há nome: `progressbar` sem nome é ruído na árvore de a11y (#138).
    const named = Boolean(props['aria-label'] || props['aria-labelledby'])
    const widgetProps = named
      ? {
          role: 'progressbar' as const,
          'aria-valuemin': 0,
          'aria-valuemax': max,
          'aria-valuenow': Math.min(Math.max(value, 0), max),
        }
      : { 'aria-hidden': true }

    return (
      <div
        ref={ref}
        {...widgetProps}
        className={cn('relative h-2 w-full overflow-hidden rounded-full bg-bg-muted', className)}
        {...props}
      >
        <div
          className={cn('h-full rounded-full bg-accent transition-all', indicatorClassName)}
          style={{ width: `${percentage}%` }}
        />
      </div>
    )
  }
)
Progress.displayName = 'Progress'

export { Progress }
