import { describe, it, expect } from 'vitest'
import { projectGoalCompletion } from '@/lib/utils/goal-projection'

const NOW = '2026-10'

describe('projectGoalCompletion', () => {
  it('soma várias contribuições do mesmo mês (A): 4 linhas de 1.000 → 4.000 no mês', () => {
    // 4 linhas (>3) no mês atual: quem só filtra a janela e pega 3 linhas daria 2027-10
    const entries = [1, 2, 3, 4].map(() => ({ referenceMonth: '2026-10-01', amount: 1000 }))
    // média = 4.000 / 3 ≈ 1.333,33 → ceil(12.000 / 1.333,33) = 9 meses
    expect(projectGoalCompletion(12000, entries, NOW)).toBe('2027-07')
  })

  it('meta parada há 18 meses não projeta (B)', () => {
    const entries = [
      { referenceMonth: '2025-04-01', amount: 500 },
      { referenceMonth: '2025-03-01', amount: 500 },
      { referenceMonth: '2025-02-01', amount: 500 },
    ]
    expect(projectGoalCompletion(10000, entries, NOW)).toBeNull()
  })

  it('divide por 3 fixo: um mês com lançamento e dois sem', () => {
    const entries = [{ referenceMonth: '2026-08-01', amount: 900 }]
    // média 300 → 3 meses para 900
    expect(projectGoalCompletion(900, entries, NOW)).toBe('2027-01')
  })

  it('ignora lançamento fora da janela e meses futuros', () => {
    const entries = [
      { referenceMonth: '2026-07-01', amount: 9999 },
      { referenceMonth: '2026-11-01', amount: 9999 },
      { referenceMonth: '2026-09-01', amount: 300 },
    ]
    expect(projectGoalCompletion(100, entries, NOW)).toBe('2026-11')
  })

  it('meta atingida ou sem lançamentos → null', () => {
    expect(projectGoalCompletion(0, [{ referenceMonth: '2026-10-01', amount: 10 }], NOW)).toBeNull()
    expect(projectGoalCompletion(100, [], NOW)).toBeNull()
  })

  it('janela atravessa virada de ano', () => {
    const entries = [{ referenceMonth: '2025-12-01', amount: 300 }]
    expect(projectGoalCompletion(100, entries, '2026-01')).toBe('2026-02')
  })
})
