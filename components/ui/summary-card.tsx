import { ReactNode } from 'react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils/cn'

type SummaryVariant = 'balance' | 'positive' | 'negative'

interface SummaryCardProps {
  variant: SummaryVariant
  label: string
  amount: ReactNode
  footer?: ReactNode
  icon?: ReactNode
  className?: string
}

const amountColor: Record<SummaryVariant, string> = {
  balance: 'text-text-primary',
  positive: 'text-positive',
  negative: 'text-negative',
}

export function SummaryCard({ variant, label, amount, footer, icon, className }: SummaryCardProps) {
  return (
    <Card
      padding="md"
      bar={variant === 'balance' ? 'accent' : variant}
      className={cn('flex flex-col gap-3', className)}
    >
      <div className="flex items-center justify-between">
        <span className="text-caption font-medium text-text-secondary">{label}</span>
        {icon && <div className="flex h-8 w-8 items-center justify-center rounded-sm">{icon}</div>}
      </div>
      <div className={cn('text-amount tabular-nums leading-none', amountColor[variant])}>
        {amount}
      </div>
      {footer && <div className="text-caption text-text-tertiary">{footer}</div>}
    </Card>
  )
}
