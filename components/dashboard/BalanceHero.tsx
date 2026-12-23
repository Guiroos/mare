'use client'

import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { SensitiveAmount } from '@/components/providers/PrivacyMode'
import { Progress } from '@/components/ui/progress'
import { HeroPanel } from '@/components/ui/hero-panel'

interface Props {
  label: string
  totalIncomes: number
  totalOutflows: number
  balance: number
  /** Dias até o fim do mês; `null` fora do mês corrente. */
  daysLeft: number | null
}

function pct(part: number, whole: number) {
  return Math.round((part / whole) * 100)
}

function availabilityLine(totalIncomes: number, balance: number, daysLeft: number | null) {
  const parts: string[] = []
  if (balance < 0) parts.push('Saídas acima das entradas')
  else if (totalIncomes > 0) parts.push(`${pct(balance, totalIncomes)}% da renda ainda disponível`)
  if (daysLeft !== null) {
    parts.push(
      daysLeft === 0
        ? 'último dia do mês'
        : `falta${daysLeft > 1 ? 'm' : ''} ${daysLeft} dia${daysLeft > 1 ? 's' : ''}`
    )
  }
  return parts.join(' · ')
}

export function BalanceHero({ label, totalIncomes, totalOutflows, balance, daysLeft }: Props) {
  const spentRatio =
    totalIncomes > 0 ? Math.min(totalOutflows / totalIncomes, 1) : totalOutflows > 0 ? 1 : 0
  const line = availabilityLine(totalIncomes, balance, daysLeft)

  return (
    <HeroPanel
      variant="blue"
      className="flex flex-wrap items-end gap-x-12 gap-y-6 p-6 lg:px-9 lg:py-8"
    >
      <div className="min-w-0 flex-1 basis-72">
        <p className="text-label uppercase">{label}</p>
        <p className="mt-2.5 text-display tabular-nums lg:text-hero">
          {balance < 0 && '− '}
          <SensitiveAmount value={Math.abs(balance)} />
        </p>
        {line && <p className="mt-2.5 text-small">{line}</p>}
      </div>

      <div className="flex min-w-0 flex-1 basis-72 flex-col gap-3">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <span className="flex items-center gap-1.5 text-caption">
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
              Entradas
            </span>
            <p className="mt-1 text-h2 tabular-nums">
              <SensitiveAmount value={totalIncomes} />
            </p>
          </div>
          <div>
            <span className="flex items-center gap-1.5 text-caption">
              <ArrowDownLeft className="h-3.5 w-3.5" strokeWidth={2} />
              Saídas
            </span>
            <p className="mt-1 text-h2 tabular-nums">
              <SensitiveAmount value={totalOutflows} />
            </p>
          </div>
        </div>

        <div>
          <Progress
            value={spentRatio}
            max={1}
            aria-label="Parte das entradas que já saiu"
            className="h-1.5 bg-white/20"
            indicatorClassName="bg-white duration-base"
          />
          {totalIncomes > 0 && (
            <p className="mt-1.5 text-caption tabular-nums">
              {pct(totalOutflows, totalIncomes)}% das entradas já saiu
            </p>
          )}
        </div>
      </div>
    </HeroPanel>
  )
}
