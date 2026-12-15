import { describe, it, expect } from 'vitest'
import { compareGroupOrder } from '@/lib/utils/group-order'

describe('compareGroupOrder', () => {
  it('sortOrder vence o nome: Zebra (0) antes de Alimentação (1)', () => {
    const groups = [
      { sortOrder: 1, name: 'Alimentação' },
      { sortOrder: 0, name: 'Zebra' },
    ]
    expect(groups.sort(compareGroupOrder).map((g) => g.name)).toEqual(['Zebra', 'Alimentação'])
  })

  it('empate de sortOrder desempata por nome em pt-BR', () => {
    const groups = [
      { sortOrder: 0, name: 'Zebra' },
      { sortOrder: 0, name: 'Álcool' },
      { sortOrder: 0, name: 'Casa' },
    ]
    expect(groups.sort(compareGroupOrder).map((g) => g.name)).toEqual(['Álcool', 'Casa', 'Zebra'])
  })
})
