import type { HistoricoFeedItem } from '@/lib/queries/historico'
import { toAmount } from '@/lib/utils/currency'

export function isDebitKind(kind: HistoricoFeedItem['kind']) {
  return kind === 'saida_avulsa' || kind === 'saida_fixa' || kind === 'saida_parcelada'
}

/** Caixa novo de uma entrada: desconta o capital de rolagem de resgate. */
export function incomeCashAmount(amount: string | null, investmentReturnCapital: string | null) {
  return toAmount(amount) - toAmount(investmentReturnCapital)
}

type DayFeedItem =
  | { kind: 'tx'; tx: { amount: string } }
  | { kind: 'income'; income: { amount: string; investmentReturnCapital: string | null } }

/** Total líquido de um dia no feed do dashboard (saída −, entrada = caixa novo). */
export function dayNetAmount(items: DayFeedItem[]): number {
  return items.reduce(
    (sum, item) =>
      sum +
      (item.kind === 'tx'
        ? -toAmount(item.tx.amount)
        : incomeCashAmount(item.income.amount, item.income.investmentReturnCapital)),
    0
  )
}

/**
 * Quanto o lançamento move o caixa, com sinal — mesma definição de getDashboardData:
 * entrada desconta o capital de rolagem (`investmentReturnCapital`), aporte com
 * `excludeFromCashFlow` não sai do caixa e o resgate vale 0 (o caixa entra pela entrada
 * que ele cria; sem entrada — destino `transfer` — não há caixa nenhum).
 * Pagamento de fatura sai com `−` aqui; só `sumHistoricoItems` o deixa fora de `saidas`.
 */
export function cashAmount(item: HistoricoFeedItem): number {
  const value = toAmount(item.amount)
  if (item.kind === 'entrada') return incomeCashAmount(item.amount, item.investmentReturnCapital)
  if (item.kind === 'investimento') return item.excludeFromCashFlow ? 0 : -value
  if (item.kind === 'resgate') return 0
  return -value
}

/**
 * Pagamento de fatura fica fora de `saidas`: o gasto já foi contado nas compras
 * do cartão, somar o pagamento junto conta o mesmo dinheiro duas vezes.
 */
export function sumHistoricoItems(items: HistoricoFeedItem[]) {
  let entradas = 0
  let saidas = 0
  let investido = 0

  for (const item of items) {
    if (item.kind === 'entrada') entradas += cashAmount(item)
    else if (isDebitKind(item.kind)) {
      if (!item.isFaturaPayment) saidas += toAmount(item.amount)
    } else if (item.kind === 'investimento') investido += -cashAmount(item)
  }

  return { entradas, saidas, investido }
}
