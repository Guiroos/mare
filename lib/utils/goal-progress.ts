/**
 * Progresso de uma meta decidido em centavos inteiros.
 *
 * O saldo chega somado em float (`199.90 + 299.90 = 499.79999999999995`), então comparar
 * `saldo >= alvo` direto diz "não atingiu" quando os centavos são iguais (#262). Arredondar o
 * saldo e o alvo para centavos antes de comparar é a mesma forma de `sumSignedDebtCents` e
 * `archiveInvestmentType`. Alvo <= 0 devolve progresso 0 e nunca "atingida".
 */
export function goalProgress(
  balance: number,
  target: number
): { progress: number; remaining: number; isComplete: boolean } {
  const balanceCents = Math.round(balance * 100)
  const targetCents = Math.round(target * 100)
  if (!(targetCents > 0)) {
    return { progress: 0, remaining: (targetCents - balanceCents) / 100, isComplete: false }
  }
  return {
    progress: Math.min(100, (balanceCents / targetCents) * 100),
    remaining: Math.max(0, targetCents - balanceCents) / 100,
    isComplete: balanceCents >= targetCents,
  }
}
