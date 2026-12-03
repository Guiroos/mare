// __tests__/unit/historico-merge.test.ts
import { describe, it, expect } from 'vitest'
import {
  mergeAndSortFeedItems,
  startIndexAfterCursor,
  fixedExpenseDate,
  referenceMonthsInRange,
} from '@/lib/queries/historico'
import type { HistoricoFeedItem } from '@/lib/queries/historico'

function makeItem(overrides: Partial<HistoricoFeedItem>): HistoricoFeedItem {
  return {
    id: 'id-1',
    kind: 'saida_avulsa',
    name: 'Item',
    amount: '100.00',
    date: '2025-06-10',
    categoryId: null,
    categoryName: null,
    categoryColor: null,
    categoryBgColor: null,
    accountId: null,
    accountName: null,
    installmentNumber: null,
    totalInstallments: null,
    investmentTypeName: null,
    isFaturaPayment: false,
    investmentReturnCapital: null,
    excludeFromCashFlow: false,
    ...overrides,
  }
}

describe('mergeAndSortFeedItems', () => {
  it('ordena por data descendente', () => {
    const items = [
      makeItem({ id: 'a', date: '2025-06-01' }),
      makeItem({ id: 'b', date: '2025-06-15' }),
      makeItem({ id: 'c', date: '2025-06-08' }),
    ]
    const result = mergeAndSortFeedItems([items])
    expect(result.map((i) => i.id)).toEqual(['b', 'c', 'a'])
  })

  it('empate de data é desempatado por id, independente da ordem de entrada', () => {
    const a = makeItem({ id: 'a', date: '2025-06-10' })
    const b = makeItem({ id: 'b', date: '2025-06-10' })
    const c = makeItem({ id: 'c', date: '2025-06-10' })
    const forward = mergeAndSortFeedItems([[a, b, c]]).map((i) => i.id)
    const reversed = mergeAndSortFeedItems([[c], [b, a]]).map((i) => i.id)
    expect(forward).toEqual(['a', 'b', 'c'])
    expect(reversed).toEqual(forward)
  })

  it('merge de múltiplos arrays', () => {
    const a = [makeItem({ id: 'a', date: '2025-06-15' })]
    const b = [makeItem({ id: 'b', date: '2025-06-12' })]
    const c = [makeItem({ id: 'c', date: '2025-06-20' })]
    const result = mergeAndSortFeedItems([a, b, c])
    expect(result.map((i) => i.id)).toEqual(['c', 'a', 'b'])
  })

  it('retorna array vazio para inputs vazios', () => {
    expect(mergeAndSortFeedItems([[], [], []])).toEqual([])
  })
})

describe('startIndexAfterCursor', () => {
  const sorted = mergeAndSortFeedItems([
    ['a', 'b', 'c'].map((id) => makeItem({ id, date: '2025-06-10' })),
    [makeItem({ id: 'z', date: '2025-06-09' })],
  ])

  it('retoma logo depois do item do cursor', () => {
    expect(startIndexAfterCursor(sorted, '2025-06-10_b')).toBe(2)
  })

  it('cursor cujo item sumiu retoma do ponto certo, não do início', () => {
    expect(startIndexAfterCursor(sorted, '2025-06-10_bb')).toBe(2)
  })

  it('cursor do último item devolve sorted.length (página vazia)', () => {
    expect(startIndexAfterCursor(sorted, '2025-06-09_z')).toBe(4)
    expect(startIndexAfterCursor(sorted, '2025-06-09_zz')).toBe(4)
  })
})

describe('fixedExpenseDate', () => {
  it('dueDay=1 retorna o próprio referenceMonth', () => {
    expect(fixedExpenseDate('2025-06-01', 1)).toBe('2025-06-01')
  })

  it('dueDay=15 retorna o dia 15 do mês', () => {
    expect(fixedExpenseDate('2025-06-01', 15)).toBe('2025-06-15')
  })

  it('dueDay=31 em mês com 31 dias retorna o último dia', () => {
    expect(fixedExpenseDate('2025-01-01', 31)).toBe('2025-01-31')
  })

  it('dueDay=31 em fevereiro é preso ao último dia do mês (não transborda para março)', () => {
    expect(fixedExpenseDate('2025-02-01', 31)).toBe('2025-02-28')
    expect(fixedExpenseDate('2025-02-01', 30)).toBe('2025-02-28')
    expect(fixedExpenseDate('2024-02-01', 31)).toBe('2024-02-29')
  })

  it('dueDay=30 em mês de 31 dias não é afetado (controle)', () => {
    expect(fixedExpenseDate('2025-03-01', 30)).toBe('2025-03-30')
  })

  it('dueDay=31 em abril é preso ao dia 30', () => {
    expect(fixedExpenseDate('2025-04-01', 31)).toBe('2025-04-30')
  })

  it('dueDay=28 em fevereiro retorna 28/fev', () => {
    expect(fixedExpenseDate('2025-02-01', 28)).toBe('2025-02-28')
  })
})

describe('referenceMonthsInRange', () => {
  it('mesmo mês retorna um único elemento', () => {
    expect(referenceMonthsInRange('2025-06-10', '2025-06-20')).toEqual(['2025-06-01'])
  })

  it('dois meses consecutivos', () => {
    expect(referenceMonthsInRange('2025-05-15', '2025-06-10')).toEqual(['2025-05-01', '2025-06-01'])
  })

  it('três meses', () => {
    expect(referenceMonthsInRange('2025-05-01', '2025-07-31')).toEqual([
      '2025-05-01',
      '2025-06-01',
      '2025-07-01',
    ])
  })

  it('virada de ano', () => {
    expect(referenceMonthsInRange('2024-12-15', '2025-01-10')).toEqual(['2024-12-01', '2025-01-01'])
  })

  it('de e ate no mesmo dia retorna um mês', () => {
    expect(referenceMonthsInRange('2025-03-15', '2025-03-15')).toEqual(['2025-03-01'])
  })
})
