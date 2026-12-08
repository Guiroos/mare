'use client'

import { SensitiveAmount } from '@/components/providers/PrivacyMode'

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
    <div
      className="relative overflow-hidden rounded-xl p-6 text-white shadow-md lg:px-9 lg:py-8"
      // Mesma exceção da Regra 3 do BalanceHero: gradiente fixo do accent claro, texto branco
      // nos dois temas.
      style={{
        background: 'linear-gradient(135deg, oklch(50% 0.14 230) 0%, oklch(45% 0.12 210) 100%)',
      }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background: 'radial-gradient(ellipse at 12% 0%, oklch(100% 0 0 / 0.14), transparent 55%)',
        }}
      />
      <div className="relative min-w-0">
        <p className="text-label text-white/80">Fatura {accountName}</p>
        <p className="mt-2.5 text-display tabular-nums lg:text-hero">
          <SensitiveAmount value={total} />
        </p>
        <p className="mt-2.5 text-small text-white/85">Ciclo {cycleLabel}</p>
      </div>
    </div>
  )
}
