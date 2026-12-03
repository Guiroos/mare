import { describe, it, expect } from 'vitest'
import { committedThisMonth } from '@/lib/utils/parcelas-totals'

describe('committedThisMonth', () => {
  it('lê o total do mês corrente da série do gráfico', () => {
    const timeline = [
      { month: '2026-10', total: 133.34 },
      { month: '2026-11', total: 100 },
    ]
    expect(committedThisMonth(timeline, '2026-10')).toBe(133.34)
  })

  it('devolve 0 quando o mês corrente não tem parcela (1ª parcela só no mês seguinte)', () => {
    // Compra após o fechamento: o grupo está "ativo", mas a série só começa em nov.
    // Somar installmentAmount dos grupos ativos devolveria 100 aqui.
    const timeline = [{ month: '2026-11', total: 100 }]
    expect(committedThisMonth(timeline, '2026-10')).toBe(0)
  })

  it('devolve 0 para série vazia', () => {
    expect(committedThisMonth([], '2026-10')).toBe(0)
  })
})
