'use client'

import { SensitiveAmount } from '@/components/providers/PrivacyMode'
import { HeroPanel } from '@/components/ui/hero-panel'

interface Props {
  /** Nome da conta (cartão) cujo ciclo está na tela. */
  accountName: string
  /** Janela do ciclo, ex.: "08/out → 07/nov". */
  cycleLabel: string
  /** Soma exata das linhas listadas na tela para o ciclo do cartão. */
  total: number
}

/**
 * Herói da visão de ciclo de fatura (`?cycleAccount=`). Mostra só o total do cartão: não existe
 * "entrada do ciclo" (`incomes` não tem conta), então saldo e "% da renda" misturariam a renda
 * do mês inteiro com os gastos de um cartão só (#215).
 */
export function CycleHero({ accountName, cycleLabel, total }: Props) {
  return (
    <HeroPanel variant="blue" className="p-6 lg:px-9 lg:py-8">
      <p className="text-label">Fatura {accountName}</p>
      <p className="mt-2.5 text-display tabular-nums lg:text-hero">
        <SensitiveAmount value={total} />
      </p>
      <p className="mt-2.5 text-small">Ciclo {cycleLabel}</p>
    </HeroPanel>
  )
}
