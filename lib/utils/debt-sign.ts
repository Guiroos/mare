/**
 * Sinal do lançamento no saldo (balance > 0 = a pessoa deve a você): pagamento
 * abate, cobrança e ajuste somam — o ajuste já vem com sinal próprio. Fonte
 * única da regra para a lista, o detalhe, o gráfico e o export de devedores.
 * Vive em `utils` (sem `db`) para que Client Components possam importá-la;
 * `lib/queries/debtors` a reexporta.
 */
export function signedDebtAmount(entry: { type: string; amount: number }): number {
  return entry.type === 'payment' ? -entry.amount : entry.amount
}

/**
 * Efeito do lançamento na perspectiva de caixa/exibição de `/devedores/[id]`:
 * positivo = reduz a dívida (verde), negativo = aumenta (vermelho). É
 * `-signedDebtAmount`, e serve à linha e ao total do mês — as duas precisam
 * sair daqui para não divergirem (#194).
 */
export function debtDisplayDelta(entry: { type: string; amount: number }): number {
  return 0 - signedDebtAmount(entry)
}
