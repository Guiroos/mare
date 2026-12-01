import { describe, it, expect } from 'vitest'
import { dayNetAmount, sumHistoricoItems } from '@/lib/utils/historico-totals'
import type { HistoricoFeedItem } from '@/lib/queries/historico'

function item(overrides: Partial<HistoricoFeedItem>): HistoricoFeedItem {
  return {
    id: 'id',
    kind: 'saida_avulsa',
    name: 'Item',
    amount: '0',
    date: '2026-06-10',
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

describe('sumHistoricoItems', () => {
  it('não conta pagamento de fatura como saída', () => {
    const r = sumHistoricoItems([
      item({ amount: '500.00' }),
      item({ amount: '800.00', isFaturaPayment: true }),
    ])
    expect(r.saidas).toBe(500)
  })

  it('soma entradas, saídas e investido', () => {
    const r = sumHistoricoItems([
      item({ kind: 'entrada', amount: '1000' }),
      item({ kind: 'saida_fixa', amount: '200' }),
      item({ kind: 'investimento', amount: '50' }),
    ])
    expect(r).toEqual({ entradas: 1000, saidas: 200, investido: 50 })
  })
})

describe('rolagem de resgate', () => {
  it('não conta capital de rolagem como entrada nem aporte excluído como investido', () => {
    const r = sumHistoricoItems([
      item({ kind: 'entrada', amount: '15000', investmentReturnCapital: '10000' }),
      item({ kind: 'resgate', amount: '10000' }),
      item({ kind: 'investimento', amount: '10000', excludeFromCashFlow: true }),
    ])
    expect(r).toEqual({ entradas: 5000, saidas: 0, investido: 0 })
  })
})

describe('dayNetAmount (net do dia 1º do dashboard)', () => {
  it('salário 5.000 + rolagem 10.000 (capital 10.000) = 5.000', () => {
    const net = dayNetAmount([
      { kind: 'income', income: { amount: '5000', investmentReturnCapital: null } },
      { kind: 'income', income: { amount: '10000', investmentReturnCapital: '10000' } },
    ])
    expect(net).toBe(5000)
  })

  it('desconta saídas do dia', () => {
    const net = dayNetAmount([
      { kind: 'income', income: { amount: '5000', investmentReturnCapital: null } },
      { kind: 'tx', tx: { amount: '200' } },
    ])
    expect(net).toBe(4800)
  })
})
