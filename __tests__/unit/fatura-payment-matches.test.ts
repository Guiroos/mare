import { describe, it, expect } from 'vitest'
import { paymentMatchesTotal } from '@/lib/queries/fatura'

describe('paymentMatchesTotal', () => {
  it('iguais', () => expect(paymentMatchesTotal(100, 100)).toBe(true))
  it('compara em centavos: 0,10 + 0,20 ≈ 0,30 não acusa divergência', () => {
    expect(0.1 + 0.2).not.toBe(0.3)
    expect(paymentMatchesTotal(0.1 + 0.2, 0.3)).toBe(true)
  })
  it('compra lançada depois do pagamento diverge', () =>
    expect(paymentMatchesTotal(150, 100)).toBe(false))
  it('ciclo zerado com pagamento diverge', () => expect(paymentMatchesTotal(0, 100)).toBe(false))
})
