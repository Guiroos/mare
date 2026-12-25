'use client'

import { useTransition } from 'react'
import { AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DeleteButton } from '@/components/ui/delete-button'
import { syncFaturaPayment } from '@/lib/actions/fatura'
import { deleteTransaction } from '@/lib/actions/transactions'
import { SensitiveAmount } from '@/components/providers/PrivacyMode'
import { formatCycleRange, formatMonthLabel } from '@/lib/utils/date'
import type { OpenFatura, PaymentMismatchCycle } from '@/lib/queries/fatura'
import { Card } from '@/components/ui/card'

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
    <Card
      padding="md"
      bar="warning"
      className="flex flex-col gap-3 border-warning bg-warning-subtle"
    >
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
          <SensitiveAmount value={cycle.total} />
        </span>
      </div>

      <div className="flex items-center justify-between gap-4">
        <span className="text-caption text-text-tertiary">
          Pago <SensitiveAmount value={cycle.paymentAmount} />
          {isEmpty
            ? ', mas o ciclo não tem mais lançamentos'
            : ' · valor mudou depois do pagamento'}
        </span>
        {isEmpty ? (
          <DeleteButton
            title="Excluir pagamento da fatura"
            description="O ciclo não tem mais lançamentos. O pagamento será removido do caixa do mês em que foi registrado."
            onDelete={() => deleteTransaction(cycle.paymentId)}
          />
        ) : (
          <Button
            size="sm"
            variant="warning"
            aria-disabled={isPending}
            aria-busy={isPending}
            onClick={handleSync}
          >
            Atualizar pagamento
          </Button>
        )}
      </div>
    </Card>
  )
}
