/* Saldo é a verdade; a lista de cobranças é o detalhe. Quando as duas somas
   divergem, `settledAmount` explica a diferença: negativo = "Pagamentos já
   recebidos"; positivo = restante de cobranças já quitadas (nunca "pagamento") — soma em centavos para não herdar resíduo
   de float. Mora fora de `SharedChargeList` porque a page (Server Component)
   chama esta função: export de arquivo `'use client'` vira referência de
   cliente e lança ao ser chamado no servidor. */
export function statementSummary(
  balance: number,
  charges: { amount: number }[]
): { settledAmount: number; isSettled: boolean } {
  const openCents = charges.reduce((sum, c) => sum + Math.round(c.amount * 100), 0)
  const balanceCents = Math.round(balance * 100)
  return { settledAmount: (balanceCents - openCents) / 100, isSettled: balanceCents <= 0 }
}
