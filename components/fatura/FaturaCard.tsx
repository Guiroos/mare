'use client'

import { useState } from 'react'
import { AlertTriangle, CreditCard } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FaturaPaymentDialog } from './FaturaPaymentDialog'
import { OverdueCycleCard } from './OverdueCycleCard'
import { PaymentMismatchCard } from './PaymentMismatchCard'
import { SensitiveAmount } from '@/components/providers/PrivacyMode'
import { formatCycleRange, formatDate, formatMonthLabel } from '@/lib/utils/date'
import { cn } from '@/lib/utils/cn'
import type { OpenFatura } from '@/lib/queries/fatura'
import { Card } from '@/components/ui/card'

type DebitAccount = { id: string; name: string; type: string }

type CardState = 'alert' | 'open' | 'paid'

function deriveState(data: OpenFatura): CardState {
  if (data.closedCycle.payment === null && data.closedCycle.total > 0) return 'alert'
  if (data.openCycle.total > 0) return 'open'
  return 'paid'
}

interface FaturaCardProps {
  data: OpenFatura
  debitAccounts: DebitAccount[]
}

export function FaturaCard({ data, debitAccounts }: FaturaCardProps) {
  const state = deriveState(data)
  const isAlert = state === 'alert'
  const [dialogOpen, setDialogOpen] = useState(false)

  const cycle = isAlert ? data.closedCycle : data.openCycle
  const cycleRange = formatCycleRange(cycle.cycleStart, cycle.cycleEnd)

  return (
    <>
      {data.overdueCycles.map((overdue) => (
        <OverdueCycleCard
          key={overdue.cycleMonth}
          account={data.account}
          cycle={overdue}
          debitAccounts={debitAccounts}
        />
      ))}

      {data.paymentMismatches.map((mismatch) => (
        <PaymentMismatchCard key={mismatch.cycleMonth} account={data.account} cycle={mismatch} />
      ))}

      <Card
        padding="md"
        bar={isAlert ? 'warning' : 'accent'}
        className={cn('flex flex-col gap-3', isAlert && 'border-warning bg-warning-subtle')}
      >
        {/* Header */}
        <div className="flex items-center gap-2">
          {isAlert ? (
            <AlertTriangle className="h-4 w-4 flex-shrink-0 text-warning" />
          ) : (
            <CreditCard className="h-4 w-4 flex-shrink-0 text-text-tertiary" />
          )}
          <span className="text-caption font-medium text-text-secondary">{data.account.name}</span>
          <span className="ml-auto text-caption text-text-tertiary">
            {formatMonthLabel(cycle.cycleMonth)}
          </span>
        </div>

        {/* Cycle + amount */}
        <div className="flex items-end justify-between gap-4">
          <span className="text-small text-text-secondary">{cycleRange}</span>
          <span
            className={cn(
              'text-amount tabular-nums leading-none',
              isAlert ? 'text-warning' : 'text-text-primary'
            )}
          >
            <SensitiveAmount value={cycle.total} />
          </span>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-4">
          <span className="text-caption text-text-tertiary">
            {state === 'alert' && 'Vence em breve · não pago'}
            {state === 'open' &&
              `Vence após ${cycle.cycleEnd.slice(8, 10)}/${cycle.cycleEnd.slice(5, 7)}`}
            {state === 'paid' && data.closedCycle.payment && (
              <>Pago em {formatDate(data.closedCycle.payment.date)}</>
            )}
          </span>

          {isAlert && (
            <Button size="sm" variant="warning" onClick={() => setDialogOpen(true)}>
              Registrar pagamento
            </Button>
          )}
        </div>
      </Card>

      {isAlert && (
        <FaturaPaymentDialog
          accountId={data.account.id}
          accountName={data.account.name}
          cycle={data.closedCycle}
          debitAccounts={debitAccounts}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
        />
      )}
    </>
  )
}
