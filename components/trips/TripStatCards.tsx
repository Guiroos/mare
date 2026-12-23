import type { ComponentProps, ReactNode } from 'react'
import { SensitiveAmount } from '@/components/providers/PrivacyMode'
import { SummaryCard } from '@/components/ui/summary-card'

type StatCardProps = {
  label: string
  value: number
  variant: ComponentProps<typeof SummaryCard>['variant']
  hint?: ReactNode
}

function StatCard({ label, value, variant, hint }: StatCardProps) {
  return (
    <SummaryCard
      variant={variant}
      label={label}
      amount={<SensitiveAmount value={value} className="text-text-primary" />}
      footer={hint}
    />
  )
}

export function TripStatCards({
  totalSpent,
  totalIncome,
  totalWithdrawn,
  withdrawnTax,
  goalSaved,
  goalBalance,
}: {
  totalSpent: number
  totalIncome: number
  totalWithdrawn: number
  withdrawnTax: number
  goalSaved: number | null
  goalBalance: number | null
}) {
  const hasWithdrawals = totalWithdrawn > 0
  // Sem resgate da caixinha, "guardado para a viagem" e "ainda na caixinha" são o mesmo número
  const showRemaining =
    goalSaved !== null &&
    goalBalance !== null &&
    Math.round(goalSaved * 100) !== Math.round(goalBalance * 100)

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <StatCard label="Total gasto" value={totalSpent} variant="negative" />
      {goalSaved !== null && (
        <StatCard label="Guardado para a viagem" value={goalSaved} variant="balance" />
      )}
      {hasWithdrawals && (
        <StatCard
          label="Resgatado"
          value={totalWithdrawn}
          variant="positive"
          hint={
            withdrawnTax > 0 ? (
              <>
                IR/IOF: <SensitiveAmount value={withdrawnTax} />
              </>
            ) : undefined
          }
        />
      )}
      {showRemaining && (
        <StatCard label="Ainda na caixinha" value={goalBalance} variant="balance" />
      )}
      {totalIncome > 0 && (
        <StatCard
          label={hasWithdrawals ? 'Outras entradas' : 'Total em entradas'}
          value={totalIncome}
          variant="positive"
        />
      )}
    </div>
  )
}
