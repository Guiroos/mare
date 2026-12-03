'use client'

import { SensitiveAmount } from '@/components/providers/PrivacyMode'
import { Badge } from '@/components/ui/badge'
import { DeleteButton } from '@/components/ui/delete-button'
import { WithdrawalEditButton } from '@/components/investimentos/WithdrawalEditButton'
import { deleteWithdrawal } from '@/lib/actions/investments'
import { formatDate } from '@/lib/utils/date'

type Withdrawal = {
  id: string
  investmentTypeId: string
  typeName: string
  date: string
  amount: number
  taxAmount: number | null
  destination: string
  notes: string | null
  tripId: string | null
}

type InvestmentTypeOption = { id: string; name: string }

function DestinationBadge({ destination }: { destination: string }) {
  return <Badge variant="muted">{destination === 'income' ? 'Caixa' : 'Transferência'}</Badge>
}

function NetAmount({ amount }: { amount: number }) {
  return (
    <span className="whitespace-nowrap text-small font-semibold tabular-nums text-negative">
      − <SensitiveAmount value={amount} />
    </span>
  )
}

function TaxBreakdown({ amount, taxAmount }: { amount: number; taxAmount: number }) {
  return (
    <span className="block text-caption tabular-nums text-text-tertiary">
      Bruto <SensitiveAmount value={amount + taxAmount} /> · IR{' '}
      <SensitiveAmount value={taxAmount} />
    </span>
  )
}

export function WithdrawalTable({
  withdrawals,
  investmentTypeOptions,
}: {
  withdrawals: Withdrawal[]
  investmentTypeOptions: InvestmentTypeOption[]
}) {
  if (withdrawals.length === 0) return null

  return (
    <>
      {/* Desktop: tabela */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[480px] border-collapse">
          <thead>
            <tr className="border-b border-border bg-bg-subtle">
              <th className="px-5 py-2 text-left text-label uppercase text-text-tertiary">Tipo</th>
              <th className="px-5 py-2 text-left text-label uppercase text-text-tertiary">Data</th>
              <th className="px-5 py-2 text-right text-label uppercase text-text-tertiary">
                Valor
              </th>
              <th className="px-5 py-2 text-left text-label uppercase text-text-tertiary">
                Destino
              </th>
              <th className="px-5 py-2 text-left text-label uppercase text-text-tertiary">Notas</th>
              <th className="px-5 py-2" />
            </tr>
          </thead>
          <tbody>
            {withdrawals.map((w) => (
              <tr key={w.id} className="border-t border-border hover:bg-bg-subtle">
                <td className="px-5 py-2.5 text-small">{w.typeName}</td>
                <td className="px-5 py-2.5 text-small text-text-secondary">{formatDate(w.date)}</td>
                <td className="px-5 py-2.5 text-right">
                  <NetAmount amount={w.amount} />
                  {w.taxAmount !== null && (
                    <TaxBreakdown amount={w.amount} taxAmount={w.taxAmount} />
                  )}
                </td>
                <td className="px-5 py-2.5">
                  <DestinationBadge destination={w.destination} />
                </td>
                <td className="max-w-32 truncate px-5 py-2.5 text-caption text-text-secondary">
                  {w.notes ?? ''}
                </td>
                <td className="px-5 py-2.5">
                  <div className="flex items-center gap-1">
                    <WithdrawalEditButton withdrawal={w} investmentTypes={investmentTypeOptions} />
                    <DeleteButton onDelete={() => deleteWithdrawal(w.id)} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile: lista empilhada — editar/excluir sempre visíveis, sem rolagem horizontal */}
      <ul className="divide-y divide-border border-t border-border md:hidden">
        {withdrawals.map((w) => (
          <li key={w.id} className="flex items-start gap-2 py-3 pl-5 pr-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate text-small font-medium">{w.typeName}</span>
                <NetAmount amount={w.amount} />
              </div>
              <div className="mt-1 flex items-center gap-2 text-caption text-text-secondary">
                <span>{formatDate(w.date)}</span>
                <DestinationBadge destination={w.destination} />
              </div>
              {w.taxAmount !== null && (
                <div className="mt-1">
                  <TaxBreakdown amount={w.amount} taxAmount={w.taxAmount} />
                </div>
              )}
              {w.notes && (
                <p className="mt-1 truncate text-caption text-text-secondary">{w.notes}</p>
              )}
            </div>
            <div className="flex flex-shrink-0 items-center gap-1">
              <WithdrawalEditButton withdrawal={w} investmentTypes={investmentTypeOptions} />
              <DeleteButton onDelete={() => deleteWithdrawal(w.id)} />
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
