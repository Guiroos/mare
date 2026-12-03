/**
 * Divide um total em `n` parcelas, em centavos inteiros: todas valem
 * `floor(total / n)` e a última absorve o resto. Garante por construção que a
 * soma das parcelas é exatamente o total — a divisão em float com `toFixed(2)`
 * perdia até (n − 1) centavos.
 *
 * Mesma regra para as parcelas da transação e para a parte de cada pessoa no
 * split de uma compra parcelada.
 */
export function splitIntoInstallmentCents(totalCents: number, n: number): number[] {
  if (n <= 0) return []
  const baseCents = Math.floor(totalCents / n)
  const remainderCents = totalCents - baseCents * n
  return Array.from({ length: n }, (_, i) => baseCents + (i === n - 1 ? remainderCents : 0))
}
