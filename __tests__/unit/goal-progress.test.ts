import { describe, it, expect } from 'vitest'
import { goalProgress } from '@/lib/utils/goal-progress'

describe('goalProgress', () => {
  it('soma em float que cai 1e-14 abaixo do alvo conta como atingida', () => {
    const balance = 199.9 + 299.9
    expect(balance).toBeLessThan(499.8)
    expect(goalProgress(balance, 499.8)).toEqual({ progress: 100, remaining: 0, isComplete: true })
  })

  it('aportes 100,10 + 200,20 + 300,30 contra 600,60', () => {
    expect(goalProgress(100.1 + 200.2 + 300.3, 600.6).isComplete).toBe(true)
  })

  it('R$ 0,20 abaixo do alvo não é atingida (rejeita Math.round(progress) >= 100)', () => {
    const r = goalProgress(499.6, 499.8)
    expect(r.isComplete).toBe(false)
    expect(r.progress).toBeLessThan(100)
    expect(r.remaining).toBeCloseTo(0.2, 10)
  })

  it('saldo acima do alvo limita o progresso a 100', () => {
    expect(goalProgress(600, 500)).toEqual({ progress: 100, remaining: 0, isComplete: true })
  })

  it('alvo zero não divide por zero nem é atingida', () => {
    expect(goalProgress(0, 0)).toEqual({ progress: 0, remaining: 0, isComplete: false })
  })
})
