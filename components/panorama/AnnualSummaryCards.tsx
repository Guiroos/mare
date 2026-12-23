'use client'

import type { ComponentProps } from 'react'
import { ChevronUp } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils/cn'
import { formatCurrencyShort } from '@/lib/utils/currency'
import { SensitiveAmount, usePrivacyMode } from '@/components/providers/PrivacyMode'
import { OverviewMonth } from '@/lib/queries/panorama'
import { annualTotals, AnnualTotalsToDate } from '@/lib/utils/panorama-totals'
import { HeroPanel } from '@/components/ui/hero-panel'
import { SummaryCard } from '@/components/ui/summary-card'

interface Props {
  prevOverview: OverviewMonth[]
  year: number
  /** YTD (annualTotalsToDate): receita, despesa e aporte dos mesmos meses já ocorridos. */
  totals: AnnualTotalsToDate<OverviewMonth>
}

interface MetricCardProps {
  label: string
  value: number
  pct: number | null
  badge: 'positive' | 'negative' | 'warning'
  variant: ComponentProps<typeof SummaryCard>['variant']
  year: number
  footer: string
}

function MetricCard({ label, value, pct, badge, variant, year, footer }: MetricCardProps) {
  const { isPrivate } = usePrivacyMode()
  return (
    <SummaryCard
      variant={variant}
      label={label}
      amount={<SensitiveAmount value={value} className="text-text-primary" />}
      footer={
        <>
          {pct !== null && (
            <div className="mb-3 flex items-center gap-2">
              <Badge variant={badge} size="sm" className="tabular-nums">
                <ChevronUp className={cn('h-3 w-3', pct < 0 && 'rotate-180')} strokeWidth={3} />
                {Math.abs(Math.round(pct))}%
              </Badge>
              <span>vs. {year - 1}</span>
            </div>
          )}
          <p className="tabular-nums">{isPrivate ? '—' : footer}</p>
        </>
      }
    />
  )
}

function changePct(curr: number, prev: number, usePrevAbs = false): number | null {
  if (prev === 0) return null
  return ((curr - prev) / (usePrevAbs ? Math.abs(prev) : prev)) * 100
}

export function AnnualSummaryCards({ prevOverview, year, totals }: Props) {
  const { isPrivate } = usePrivacyMode()

  const {
    totalIncomes,
    totalExpenses: totalExpensesYTD,
    totalInvested,
    balance,
    activeMonths,
    monthsElapsed,
    monthsWithInvestment,
  } = totals
  const activeMonthKeys = new Set(activeMonths.map((m) => m.month.slice(5)))

  const prev = annualTotals(prevOverview.filter((m) => activeMonthKeys.has(m.month.slice(5))))
  const {
    totalIncomes: prevIncomes,
    totalExpenses: prevExpenses,
    totalInvested: prevInvested,
    balance: prevBalance,
  } = prev

  const avgExpense = monthsElapsed > 0 ? totalExpensesYTD / monthsElapsed : 0
  const projectedIncome = monthsElapsed > 0 ? (totalIncomes / monthsElapsed) * 12 : 0
  const taxaPoupanca = totalIncomes > 0 ? Math.round((balance / totalIncomes) * 100) : 0
  const taxaInvestimento = totalIncomes > 0 ? Math.round((totalInvested / totalIncomes) * 100) : 0

  const incomeChangePct = changePct(totalIncomes, prevIncomes)
  const expenseChangePct = changePct(totalExpensesYTD, prevExpenses)
  const balanceChangePct = changePct(balance, prevBalance, true)
  const investedChangePct = changePct(totalInvested, prevInvested)

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <HeroPanel variant="navy" className="p-5">
        <p className="text-label uppercase opacity-90">Saldo do Ano</p>
        <p className="mt-2 text-hero tabular-nums">
          <SensitiveAmount value={balance} />
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {balanceChangePct !== null && (
            <span
              className="inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-label font-semibold tabular-nums"
              style={{ background: 'oklch(100% 0 0 / 0.16)' }}
            >
              <ChevronUp
                className={cn('h-3 w-3', balanceChangePct < 0 && 'rotate-180')}
                strokeWidth={3}
              />
              {Math.abs(Math.round(balanceChangePct))}% vs. {year - 1}
            </span>
          )}
          <span className="text-label tabular-nums opacity-90">
            {isPrivate ? '—' : `${taxaPoupanca}% poupado`}
          </span>
        </div>
      </HeroPanel>

      <MetricCard
        label="Receita Acumulada"
        value={totalIncomes}
        pct={incomeChangePct}
        badge={incomeChangePct !== null && incomeChangePct >= 0 ? 'positive' : 'negative'}
        variant="positive"
        year={year}
        footer={
          monthsElapsed > 0
            ? `proj. ${formatCurrencyShort(projectedIncome)} · média ${formatCurrencyShort(totalIncomes / monthsElapsed)}/mês`
            : 'sem dados ainda'
        }
      />

      <MetricCard
        label="Despesa Acumulada"
        value={totalExpensesYTD}
        pct={expenseChangePct}
        badge={expenseChangePct !== null && expenseChangePct > 0 ? 'warning' : 'positive'}
        variant="negative"
        year={year}
        footer={
          monthsElapsed > 0
            ? `proj. ${formatCurrencyShort(avgExpense * 12)} · média ${formatCurrencyShort(avgExpense)}/mês`
            : 'sem dados ainda'
        }
      />

      <MetricCard
        label="Investimentos"
        value={totalInvested}
        pct={investedChangePct}
        badge={investedChangePct !== null && investedChangePct >= 0 ? 'positive' : 'negative'}
        variant="balance"
        year={year}
        footer={
          monthsWithInvestment > 0
            ? `média/mês ${formatCurrencyShort(totalInvested / monthsWithInvestment)} · ${taxaInvestimento}% da receita`
            : 'sem aportes registrados'
        }
      />
    </div>
  )
}
