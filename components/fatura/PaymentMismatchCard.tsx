'use client'

import { useTransition } from 'react'
import { AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { syncFaturaPayment } from '@/lib/actions/fatura'
import { formatCurrency } from '@/lib/utils/currency'
import { formatCycleRange, formatMonthLabel } from '@/lib/utils/date'
import type { OpenFatura, PaymentMismatchCycle } from '@/lib/queries/fatura'

interface PaymentMismatchCardProps {
  account: OpenFatura['account']
  cycle: PaymentMismatchCycle
}

export function PaymentMismatchCard({ account, cycle }: PaymentMismatchCardProps) {
  const [isPending, startTransition] = useTransition()
  const isEmpty = cycle.total <= 0

  function handleSync() {
    if (isPending) return
    startTransition(async () => {
      try {
        const result = await syncFaturaPayment({
          faturaAccountId: account.id,
          faturaCycleMonth: cycle.cycleMonth,
        })
        if (result.ok) {
          toast.success('Pagamento atualizado')
        } else {
          toast.error(result.message)
        }
      } catch (error) {
        console.error(error)
        toast.error('Não foi possível atualizar o pagamento')
      }
    })
  }

  return (
    <div className="relative flex flex-col gap-3 overflow-hidden rounded-lg border border-warning bg-warning-subtle p-5 shadow-sm before:absolute before:left-0 before:right-0 before:top-0 before:h-1 before:rounded-t-lg before:bg-warning before:content-['']">
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 flex-shrink-0 text-warning" />
        <span className="text-caption font-medium text-text-secondary">{account.name}</span>
        <span className="ml-auto text-caption text-text-tertiary">
          {formatMonthLabel(cycle.cycleMonth)}
        </span>
      </div>

      <div className="flex items-end justify-between gap-4">
        <span className="text-small text-text-secondary">
          {formatCycleRange(cycle.cycleStart, cycle.cycleEnd)}
        </span>
        <span className="text-amount tabular-nums leading-none text-warning">
          {formatCurrency(cycle.total)}
        </span>
      </div>

      <div className="flex items-center justify-between gap-4">
        <span className="text-caption text-text-tertiary">
          {isEmpty
            ? `Pago ${formatCurrency(cycle.paymentAmount)}, mas o ciclo não tem mais lançamentos — exclua o pagamento`
            : `Pago ${formatCurrency(cycle.paymentAmount)} · valor mudou depois do pagamento`}
        </span>
        {!isEmpty && (
          <Button
            size="sm"
            variant="ghost"
            className="!bg-warning !text-text-inverse"
            aria-disabled={isPending}
            aria-busy={isPending}
            onClick={handleSync}
          >
            Atualizar pagamento
          </Button>
        )}
      </div>
    </div>
  )
}
