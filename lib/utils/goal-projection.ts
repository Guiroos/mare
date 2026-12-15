import { addMonthsToYearMonth } from '@/lib/utils/date'

export const PROJECTION_WINDOW_MONTHS = 3

/**
 * Projeta o mês (YYYY-MM) em que uma meta é atingida.
 *
 * `entries` são lançamentos com `referenceMonth` (YYYY-MM-01) e valor. A média é a soma dos
 * lançamentos dos 3 meses-calendário que terminam em `currentYearMonth`, dividida por 3 fixo
 * (mês sem lançamento vale 0). Lançamento fora da janela não entra. Média <= 0 → `null`.
 */
export function projectGoalCompletion(
  remaining: number,
  entries: ReadonlyArray<{ referenceMonth: string; amount: number }>,
  currentYearMonth: string
): string | null {
  if (!(remaining > 0)) return null
  const window = new Set<string>()
  for (let i = 0; i < PROJECTION_WINDOW_MONTHS; i++) {
    window.add(addMonthsToYearMonth(currentYearMonth, -i))
  }
  let total = 0
  for (const e of entries) {
    if (window.has(e.referenceMonth.slice(0, 7))) total += e.amount
  }
  const avgMonthly = total / PROJECTION_WINDOW_MONTHS
  if (!(avgMonthly > 0)) return null
  return addMonthsToYearMonth(currentYearMonth, Math.ceil(remaining / avgMonthly))
}
