'use client'

import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FaturaPaymentDialog } from './FaturaPaymentDialog'
import { SensitiveAmount } from '@/components/providers/PrivacyMode'
import { formatCycleRange, formatMonthLabel } from '@/lib/utils/date'
import type { HistoricalUnpaidCycle, OpenFatura } from '@/lib/queries/fatura'
import { Card } from '@/components/ui/card'

type DebitAccount = { id: string; name: string; type: string }

interface OverdueCycleCardProps {
  account: OpenFatura['account']
  cycle: HistoricalUnpaidCycle
  debitAccounts: DebitAccount[]
}

export function OverdueCycleCard({ account, cycle, debitAccounts }: OverdueCycleCardProps) {
  const [dialogOpen, setDialogOpen] = useState(false)

  return (
    <>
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
          <span className="text-caption text-text-tertiary">Fatura em atraso</span>
          <Button size="sm" variant="warning" onClick={() => setDialogOpen(true)}>
            Registrar pagamento
          </Button>
        </div>
      </Card>

      <FaturaPaymentDialog
        accountId={account.id}
        accountName={account.name}
        cycle={cycle}
        debitAccounts={debitAccounts}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      />
    </>
  )
}
