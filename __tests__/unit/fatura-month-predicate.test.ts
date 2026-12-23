import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

vi.mock('@/lib/db', () => ({ db: {} }))
vi.mock('@/lib/crypto/keys', () => ({ getDekForUser: vi.fn() }))

import {
  buildFaturaContext,
  isCreditFixedExpenseViaFatura,
  isCreditTransactionViaFatura,
  isFaturaMonth,
} from '@/lib/queries/fatura'

const ctx = {
  creditMode: 'fatura' as const,
  faturaActiveFrom: '2025-06-01',
  creditAccountIds: ['x'],
  firstCycleStarts: {},
}

describe('isFaturaMonth', () => {
  it('mês anterior à ativação não é mês de fatura', () => {
    expect(isFaturaMonth('2025-05-01', ctx)).toBe(false)
  })
  it('mês da ativação e posteriores são mês de fatura', () => {
    expect(isFaturaMonth('2025-06-01', ctx)).toBe(true)
    expect(isFaturaMonth('2025-07-01', ctx)).toBe(true)
  })
  it('accrual, sem contexto ou sem faturaActiveFrom nunca é mês de fatura', () => {
    expect(isFaturaMonth('2025-07-01', { ...ctx, creditMode: 'accrual' })).toBe(false)
    expect(isFaturaMonth('2025-07-01')).toBe(false)
    expect(isFaturaMonth('2025-07-01', { ...ctx, faturaActiveFrom: null })).toBe(false)
  })
})

// Gate de fonte (sem infra de render): as pages não podem reexpressar o predicado.
// Toda prop `creditAccountIds=` tem de vir de `viaFaturaAccountIds`, e essa variável
// tem de nascer do predicado do mês — não de `isFaturaMode` nem de lista incondicional.
describe('pages não decidem regime de fatura por conta própria', () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
  const creditProps = (src: string) => src.match(/creditAccountIds=\{[^}]*\}/g) ?? []

  it('dashboard/page.tsx deriva as contas via fatura de creditFilteredFromBudget', () => {
    const src = read('app/(app)/dashboard/page.tsx')
    expect(src).toMatch(/viaFaturaAccountIds\s*=\s*data\.creditFilteredFromBudget\s*\?/)
    const props = creditProps(src)
    expect(props).toHaveLength(2)
    for (const prop of props) expect(prop).toBe('creditAccountIds={viaFaturaAccountIds}')
    expect(src).toMatch(
      /fixedForPendency\s*=\s*data\.fixedExpenses\.filter\(\(e\) => !viaFaturaIdSet\.has/
    )
  })

  it('configuracao-mes deriva as contas via fatura de isFaturaMonth', () => {
    const src = read('app/(app)/configuracao-mes/page.tsx')
    expect(src).toMatch(/viaFaturaAccountIds\s*=\s*isFaturaMonth\(referenceMonth,/)
    const props = creditProps(src)
    expect(props).toHaveLength(1)
    expect(props[0]).toBe('creditAccountIds={viaFaturaAccountIds}')
    expect(src).not.toContain("creditMode === 'fatura'")
  })
})

// ─── Primeiro ciclo faturado (#98) ───────────────────────────────────────────

describe('buildFaturaContext', () => {
  it('piso por conta: início do ciclo do mês de ativação (mês anterior, no closingDay)', () => {
    const c = buildFaturaContext({ creditMode: 'fatura', faturaActiveFrom: '2025-06-01' }, [
      { id: 'a', closingDay: 10 },
      { id: 'b', closingDay: 25 },
    ])
    expect(c.creditAccountIds).toEqual(['a', 'b'])
    expect(c.firstCycleStarts).toEqual({ a: '2025-05-10', b: '2025-05-25' })
  })

  it('sem ativação não há piso', () => {
    const c = buildFaturaContext({ creditMode: 'accrual', faturaActiveFrom: null }, [
      { id: 'a', closingDay: 10 },
    ])
    expect(c.firstCycleStarts).toEqual({})
  })
})

describe('isCreditTransactionViaFatura', () => {
  const c = buildFaturaContext({ creditMode: 'fatura', faturaActiveFrom: '2025-06-01' }, [
    { id: 'card', closingDay: 10 },
  ])
  const tx = (accountId: string, referenceMonth: string, date: string) => ({
    accountId,
    referenceMonth,
    date,
  })

  it('maio antes do início do ciclo (09/mai) segue accrual; a partir de 10/mai é da fatura', () => {
    expect(isCreditTransactionViaFatura(tx('card', '2025-05-01', '2025-05-09'), c)).toBe(false)
    expect(isCreditTransactionViaFatura(tx('card', '2025-05-01', '2025-05-10'), c)).toBe(true)
    expect(isCreditTransactionViaFatura(tx('card', '2025-05-01', '2025-05-31'), c)).toBe(true)
  })

  it('abril nunca é da fatura; junho em diante sempre é (mesmo antes do piso por data)', () => {
    expect(isCreditTransactionViaFatura(tx('card', '2025-04-01', '2025-04-20'), c)).toBe(false)
    expect(isCreditTransactionViaFatura(tx('card', '2025-06-01', '2025-06-02'), c)).toBe(true)
  })

  it('conta que não é de crédito, accrual e sem contexto nunca são da fatura', () => {
    expect(isCreditTransactionViaFatura(tx('debito', '2025-05-01', '2025-05-20'), c)).toBe(false)
    expect(
      isCreditTransactionViaFatura(tx('card', '2025-05-01', '2025-05-20'), {
        ...c,
        creditMode: 'accrual',
      })
    ).toBe(false)
    expect(isCreditTransactionViaFatura(tx('card', '2025-05-01', '2025-05-20'))).toBe(false)
  })
})

describe('isCreditFixedExpenseViaFatura', () => {
  const c = buildFaturaContext({ creditMode: 'fatura', faturaActiveFrom: '2025-06-01' }, [
    { id: 'card', closingDay: 10 },
  ])
  const fx = (referenceMonth: string, dueDay: number) => ({
    accountId: 'card',
    referenceMonth,
    dueDay,
  })

  it('mês anterior à ativação: dueDay >= closingDay é da primeira fatura', () => {
    expect(isCreditFixedExpenseViaFatura(fx('2025-05-01', 9), c)).toBe(false)
    expect(isCreditFixedExpenseViaFatura(fx('2025-05-01', 10), c)).toBe(true)
  })

  it('dois meses antes e meses ativos', () => {
    expect(isCreditFixedExpenseViaFatura(fx('2025-04-01', 28), c)).toBe(false)
    expect(isCreditFixedExpenseViaFatura(fx('2025-06-01', 1), c)).toBe(true)
  })
})
