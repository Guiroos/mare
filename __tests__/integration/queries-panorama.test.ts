import { vi, describe, it, expect, beforeAll } from 'vitest'
import { neonTestingSetup } from './setup'
import { createTestDb, type TestDb } from './helpers/db'
import { currentYear, pastNMonths } from '@/lib/utils/date'
import {
  createUser,
  createCategoryGroup,
  createCategory,
  createAccount,
  createTransaction,
  createFixedExpense,
} from './helpers/factories'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

neonTestingSetup()

let db: TestDb

beforeAll(() => {
  db = createTestDb()
})

// ─── getAnnualOverview — definição de "conta de crédito" em modo fatura ──────
// Regressão da issue #36: `getAnnualOverview` excluía qualquer conta
// `type='credit'`, enquanto a definição canônica (usada por `getDashboardData`
// via `getCreditAccounts`) só exclui as que também têm `closingDay > 1`. Um
// cartão sem dia de fechamento configurado ficava fora de `creditAccountIds`
// mas ainda assim desaparecia do total anual do Panorama.

describe('getAnnualOverview — conta de crédito sem closingDay não é excluída em modo fatura', () => {
  it('despesa em cartão fora de creditAccountIds soma normalmente; a configurada é excluída', async () => {
    const { id: userId } = await createUser(db, `panorama-fatura-${Date.now()}`)
    const { id: configuredCreditId } = await createAccount(db, userId, {
      name: 'Cartão configurado',
      type: 'credit',
      closingDay: 10,
    })
    const { id: unconfiguredCreditId } = await createAccount(db, userId, {
      name: 'Cartão sem fechamento',
      type: 'credit',
      closingDay: null,
    })
    const { id: debitId } = await createAccount(db, userId, { type: 'debit' })
    const { id: groupId } = await createCategoryGroup(db, userId)
    const { id: catId } = await createCategory(db, userId, groupId)

    const [refMonth] = pastNMonths(1)
    const day15 = `${refMonth.slice(0, 7)}-15`

    await createTransaction(db, userId, debitId, {
      amount: '100.00',
      referenceMonth: refMonth,
      date: day15,
      categoryId: catId,
    })
    await createTransaction(db, userId, configuredCreditId, {
      amount: '500.00',
      referenceMonth: refMonth,
      date: day15,
      categoryId: catId,
    })
    await createTransaction(db, userId, unconfiguredCreditId, {
      amount: '450.00',
      referenceMonth: refMonth,
      date: day15,
      categoryId: catId,
    })
    // Gasto fixo no cartão sem fechamento — deve somar (mesma correção, outra tabela)
    await createFixedExpense(db, userId, unconfiguredCreditId, catId, {
      amount: '80.00',
      referenceMonth: refMonth,
    })
    // Gasto fixo no cartão configurado — deve ser excluído
    await createFixedExpense(db, userId, configuredCreditId, catId, {
      amount: '300.00',
      referenceMonth: refMonth,
    })

    const { getAnnualOverview } = await import('@/lib/queries/panorama')
    // creditAccountIds reflete getCreditAccounts: só a conta com closingDay > 1 entra
    const overview = await getAnnualOverview(userId, currentYear(), {
      creditMode: 'fatura',
      faturaActiveFrom: refMonth,
      creditAccountIds: [configuredCreditId],
      firstCycleStarts: {},
    })

    const month = overview.find((m) => m.month === refMonth.slice(0, 7))
    expect(month).toBeDefined()
    // R$ 100 (débito) + R$ 450 (transação, cartão sem fechamento) + R$ 80 (gasto fixo,
    // cartão sem fechamento) = R$ 630. Exclui a transação (R$ 500) e o gasto fixo
    // (R$ 300) do cartão configurado — cobre as duas queries que a correção mudou.
    expect(month!.totalExpenses).toBeCloseTo(630, 1)
  })
})

// ─── getAnnualExpensesByGroup — ordem dos grupos (#133) ──────────────────────
// A ordem vem de `sortOrder`, não da primeira aparição ao longo dos meses.
// Janeiro só tem gasto em Alimentação (sortOrder 1), fevereiro nos dois: ordenar
// dentro de cada mês devolveria [Alimentação, Zebra]; a ordem certa é [Zebra, Alimentação].

describe('getAnnualExpensesByGroup — ordem dos grupos segue sortOrder', () => {
  it('groupNames sai [Zebra, Alimentação] mesmo com Zebra aparecendo só em fevereiro', async () => {
    const { id: userId } = await createUser(db, `panorama-ordem-${Date.now()}`)
    const { id: accountId } = await createAccount(db, userId, { type: 'debit' })
    const { id: zebraId } = await createCategoryGroup(db, userId, 'Zebra', { sortOrder: 0 })
    const { id: alimId } = await createCategoryGroup(db, userId, 'Alimentação', { sortOrder: 1 })
    const { id: zebraCat } = await createCategory(db, userId, zebraId)
    const { id: alimCat } = await createCategory(db, userId, alimId)

    await createTransaction(db, userId, accountId, {
      categoryId: alimCat,
      referenceMonth: '2025-01-01',
      date: '2025-01-10',
    })
    await createTransaction(db, userId, accountId, {
      categoryId: alimCat,
      referenceMonth: '2025-02-01',
      date: '2025-02-10',
    })
    await createTransaction(db, userId, accountId, {
      categoryId: zebraCat,
      referenceMonth: '2025-02-01',
      date: '2025-02-11',
    })

    const { getAnnualExpensesByGroup } = await import('@/lib/queries/panorama')
    const result = await getAnnualExpensesByGroup(userId, 2025)

    expect(result.groupNames).toEqual(['Zebra', 'Alimentação'])
    expect(result.months).toHaveLength(12)
  })
})
