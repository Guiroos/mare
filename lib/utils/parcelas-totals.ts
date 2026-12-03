/**
 * Total de parcelas cobradas no mês `currentYM` (`YYYY-MM`), lido da mesma série
 * que alimenta o gráfico "Compromissos por mês" (`getInstallmentTimeline`).
 *
 * Mês sem parcela é descartado da série — daí o `?? 0`.
 */
export function committedThisMonth(
  timeline: ReadonlyArray<{ month: string; total: number }>,
  currentYM: string
): number {
  return timeline.find((e) => e.month === currentYM)?.total ?? 0
}
