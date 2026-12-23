import { ALL_TIPOS, buildHistoricoUrl, type TipoKind } from '@/lib/utils/historico-params'

// Recorte que o dashboard exporta e linka no Histórico. Na visão de ciclo a tela lista só os
// gastos do cartão (transações + gastos fixos da conta; entrada, aporte e resgate ficam de
// fora, #215) — o recorte tem de dizer o mesmo, senão o arquivo traz o que a tela não mostra (#152).
export type DashboardRecorte = {
  de: string
  ate: string
  tipos: TipoKind[]
  contas: string[]
}

export const CYCLE_TIPOS: TipoKind[] = ['saida_avulsa', 'saida_fixa', 'saida_parcelada']

export function dashboardRecorte(opts: {
  month: string
  lastDay: string
  cycle: { start: string; end: string } | null
  accountId: string | null
}): DashboardRecorte {
  const { month, lastDay, cycle, accountId } = opts
  if (cycle && accountId) {
    return { de: cycle.start, ate: cycle.end, tipos: [...CYCLE_TIPOS], contas: [accountId] }
  }
  return { de: `${month}-01`, ate: lastDay, tipos: [...ALL_TIPOS], contas: [] }
}

export function dashboardExportHref(recorte: DashboardRecorte, format?: 'csv'): string {
  const p = new URLSearchParams({ de: recorte.de, ate: recorte.ate })
  if (recorte.tipos.length !== ALL_TIPOS.length) p.set('tipos', recorte.tipos.join(','))
  if (recorte.contas.length > 0) p.set('contas', recorte.contas.join(','))
  if (format) p.set('format', format)
  return `/api/export/extrato?${p.toString()}`
}

// `tipos` sobrescreve o do recorte (link "Entradas" é sempre do mês, sem conta).
export function dashboardHistoricoHref(recorte: DashboardRecorte, tipos?: TipoKind[]): string {
  if (tipos) {
    return buildHistoricoUrl({
      de: recorte.de,
      ate: recorte.ate,
      tipos,
      categorias: [],
      contas: [],
      q: '',
      cursor: null,
    })
  }
  return buildHistoricoUrl({ ...recorte, categorias: [], q: '', cursor: null })
}
