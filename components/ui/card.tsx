import { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils/cn'

type Padding = 'none' | 'sm' | 'md' | 'lg'
type Bar = 'accent' | 'positive' | 'negative' | 'warning'

const pad: Record<Padding, string> = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
}

const barColor: Record<Bar, string> = {
  accent: 'before:bg-accent',
  positive: 'before:bg-positive',
  negative: 'before:bg-negative',
  warning: 'before:bg-warning',
}

interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: 'div' | 'section' | 'article'
  padding?: Padding
  /** Barra colorida no topo do card. */
  bar?: Bar
}

export function Card({ as: Tag = 'div', padding = 'none', bar, className, ...props }: CardProps) {
  return (
    <Tag
      className={cn(
        'rounded-lg border border-border bg-bg-surface shadow-sm',
        pad[padding],
        bar && 'relative overflow-hidden before:absolute before:inset-x-0 before:top-0 before:h-1',
        bar && barColor[bar],
        className
      )}
      {...props}
    />
  )
}
