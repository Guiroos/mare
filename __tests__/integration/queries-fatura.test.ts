import { vi, describe, it, expect, beforeAll, afterAll } from 'vitest'
import * as schema from '@/lib/db/schema'
import { neonTestingSetup } from './setup'
import { createTestDb, type TestDb } from './helpers/db'
import {
  createUser,
  createAccount,
  createCategoryGroup,
  createCategory,
  createTransaction,
  createFixedExpense,
} from './helpers/factories'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

neonTestingSetup()

// Dia fixo: 21/jun/2025 — dia 21, entre os fechamentos dia 10 e dia 25.
// Com closingDay=10 e hoje=dia 21:
//   aberto   = 10/jun → 09/jul  (cycleMonth = 2025-07-01)
//   fechado  = 10/mai → 09/jun  (cycleMonth = 2025-06-01)
//   histórico (faturaActiveFrom=mai): 10/abr → 09/mai (cycleMonth = 2025-05-01)
const TODAY = new Date('2025-06-21T12:00:00Z')

let db: TestDb

beforeAll(() => {
  db = createTestDb()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(TODAY)
})

afterAll(() => {
  vi.useRealTimers()
})

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function setupUser(name: string) {
  const { id: userId } = await createUser(db, name)
  const { id: creditId } = await createAccount(db, userId, {
    name: 'Cartão',
    type: 'credit',
    closingDay: 10,
  })
  const { id: debitId } = await createAccount(db, userId, { name: 'Conta', type: 'debit' })
  const { id: groupId } = await createCategoryGroup(db, userId)
  const { id: catId } = await createCategory(db, userId, groupId)
  return { userId, creditId, debitId, catId }
}

async function enableFatura(userId: string, faturaActiveFrom: string) {
  await db
    .insert(schema.userSettings)
    .values({ userId, creditMode: 'fatura', faturaActiveFrom, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: [schema.userSettings.userId],
      set: { creditMode: 'fatura', faturaActiveFrom, updatedAt: new Date() },
    })
}

// ─── Ciclo aberto ─────────────────────────────────────────────────────────────
// Transação datada 15/jun → cai no ciclo aberto (10/jun→09/jul).
// O ciclo fechado (10/mai→09/jun) fica zerado.

describe('getOpenFaturas — transação após o fechamento vai para ciclo aberto', () => {
  let userId: string
  let creditId: string

  beforeAll(async () => {
    let catId: string
    ;({ userId, creditId, catId } = await setupUser('fq-open'))
    await enableFatura(userId, '2025-06-01')
    await createTransaction(db, userId, creditId, {
      amount: '150.00',
      date: '2025-06-15',
      referenceMonth: '2025-06-01',
      categoryId: catId,
    })
  })

  it('openCycle.total inclui a transação', async () => {
    const { getOpenFaturas } = await import('@/lib/queries/fatura')
    const [fatura] = await getOpenFaturas(userId, '2025-06-01')
    expect(fatura.openCycle.total).toBeCloseTo(150, 1)
  })

  it('closedCycle.total = 0 — sem gastos em 10/mai→09/jun', async () => {
    const { getOpenFaturas } = await import('@/lib/queries/fatura')
    const [fatura] = await getOpenFaturas(userId, '2025-06-01')
    expect(fatura.closedCycle.total).toBe(0)
  })

  it('sem overdueCycles — faturaActiveFrom é o mês corrente', async () => {
    const { getOpenFaturas } = await import('@/lib/queries/fatura')
    const [fatura] = await getOpenFaturas(userId, '2025-06-01')
    expect(fatura.overdueCycles).toHaveLength(0)
  })
})

// ─── Ciclo fechado ────────────────────────────────────────────────────────────
// Transação datada 01/jun → cai no ciclo fechado (10/mai→09/jun), sem pagamento.

describe('getOpenFaturas — transação antes do fechamento vai para ciclo fechado', () => {
  let userId: string
  let creditId: string

  beforeAll(async () => {
    let catId: string
    ;({ userId, creditId, catId } = await setupUser('fq-closed'))
    await enableFatura(userId, '2025-06-01')
    await createTransaction(db, userId, creditId, {
      amount: '200.00',
      date: '2025-06-01',
      referenceMonth: '2025-06-01',
      categoryId: catId,
    })
  })

  it('closedCycle.total inclui a transação', async () => {
    const { getOpenFaturas } = await import('@/lib/queries/fatura')
    const [fatura] = await getOpenFaturas(userId, '2025-06-01')
    expect(fatura.closedCycle.total).toBeCloseTo(200, 1)
  })

  it('closedCycle.payment = null enquanto fatura não está paga', async () => {
    const { getOpenFaturas } = await import('@/lib/queries/fatura')
    const [fatura] = await getOpenFaturas(userId, '2025-06-01')
    expect(fatura.closedCycle.payment).toBeNull()
  })
})

// ─── Ciclo fechado pago ───────────────────────────────────────────────────────
// Gasto no ciclo fechado + pagamento registrado → payment não é null.

describe('getOpenFaturas — ciclo fechado pago registra o pagamento', () => {
  let userId: string
  let creditId: string

  beforeAll(async () => {
    let debitId: string, catId: string
    ;({ userId, creditId, debitId, catId } = await setupUser('fq-paid'))
    await enableFatura(userId, '2025-06-01')
    await createTransaction(db, userId, creditId, {
      amount: '300.00',
      date: '2025-06-01',
      referenceMonth: '2025-06-01',
      categoryId: catId,
    })
    await createTransaction(db, userId, debitId, {
      faturaAccountId: creditId,
      faturaCycleMonth: '2025-06-01',
      categoryId: null,
      name: 'Pagamento fatura jun',
      amount: '300.00',
      date: '2025-06-20',
      referenceMonth: '2025-06-01',
    })
  })

  it('closedCycle.payment não é null e reflete o valor pago', async () => {
    const { getOpenFaturas } = await import('@/lib/queries/fatura')
    const [fatura] = await getOpenFaturas(userId, '2025-06-01')
    expect(fatura.closedCycle.payment).not.toBeNull()
    expect(fatura.closedCycle.payment?.amount).toBeCloseTo(300, 1)
  })
})

// ─── Retroatividade: ciclo histórico não pago ─────────────────────────────────
// faturaActiveFrom=mai → histórico mai = 10/abr→09/mai.
// Transação em 20/abr → deve aparecer em overdueCycles.

describe('getOpenFaturas — retroatividade: ciclo histórico com gastos sem pagamento', () => {
  let userId: string
  let creditId: string

  beforeAll(async () => {
    let catId: string
    ;({ userId, creditId, catId } = await setupUser('fq-retro-unpaid'))
    await enableFatura(userId, '2025-05-01')
    await createTransaction(db, userId, creditId, {
      amount: '100.00',
      date: '2025-04-20',
      referenceMonth: '2025-04-01',
      categoryId: catId,
    })
  })

  it('overdueCycles tem 1 entrada com o total e cycleMonth corretos', async () => {
    const { getOpenFaturas } = await import('@/lib/queries/fatura')
    const [fatura] = await getOpenFaturas(userId, '2025-05-01')
    expect(fatura.overdueCycles).toHaveLength(1)
    expect(fatura.overdueCycles[0].total).toBeCloseTo(100, 1)
    expect(fatura.overdueCycles[0].cycleMonth).toBe('2025-05-01')
  })
})

// ─── Retroatividade: ciclo histórico vazio é ignorado ─────────────────────────
// faturaActiveFrom=mai → histórico mai = 10/abr→09/mai.
// Sem transações nesse range → overdueCycles vazio.

describe('getOpenFaturas — retroatividade: ciclo histórico sem gastos não aparece', () => {
  let userId: string

  beforeAll(async () => {
    ;({ userId } = await setupUser('fq-retro-empty'))
    await enableFatura(userId, '2025-05-01')
    // nenhuma transação no range 10/abr→09/mai
  })

  it('overdueCycles é vazio', async () => {
    const { getOpenFaturas } = await import('@/lib/queries/fatura')
    const [fatura] = await getOpenFaturas(userId, '2025-05-01')
    expect(fatura.overdueCycles).toHaveLength(0)
  })
})

// ─── Retroatividade: ciclo histórico pago ─────────────────────────────────────
// Gasto no histórico mai + pagamento registrado → não aparece em overdueCycles.

describe('getOpenFaturas — retroatividade: ciclo histórico pago não é overdue', () => {
  let userId: string
  let creditId: string

  beforeAll(async () => {
    let debitId: string, catId: string
    ;({ userId, creditId, debitId, catId } = await setupUser('fq-retro-paid'))
    await enableFatura(userId, '2025-05-01')
    await createTransaction(db, userId, creditId, {
      amount: '100.00',
      date: '2025-04-20',
      referenceMonth: '2025-04-01',
      categoryId: catId,
    })
    await createTransaction(db, userId, debitId, {
      faturaAccountId: creditId,
      faturaCycleMonth: '2025-05-01',
      categoryId: null,
      name: 'Pagamento histórico mai',
      amount: '100.00',
      date: '2025-05-15',
      referenceMonth: '2025-05-01',
    })
  })

  it('overdueCycles é vazio pois o ciclo foi pago', async () => {
    const { getOpenFaturas } = await import('@/lib/queries/fatura')
    const [fatura] = await getOpenFaturas(userId, '2025-05-01')
    expect(fatura.overdueCycles).toHaveLength(0)
  })
})

// ─── Pagamento divergente: ciclo pago cujo conteúdo mudou depois (#242) ───────

describe('getOpenFaturas — paymentMismatches', () => {
  it('ciclo histórico pago com compra lançada depois aparece', async () => {
    const { userId, creditId, debitId, catId } = await setupUser('fq-mismatch-hist')
    await enableFatura(userId, '2025-05-01')
    await createTransaction(db, userId, creditId, {
      amount: '100.00',
      date: '2025-04-20',
      referenceMonth: '2025-04-01',
      categoryId: catId,
    })
    await createTransaction(db, userId, debitId, {
      faturaAccountId: creditId,
      faturaCycleMonth: '2025-05-01',
      categoryId: null,
      name: 'Pagamento histórico mai',
      amount: '100.00',
      date: '2025-05-15',
      referenceMonth: '2025-05-01',
    })
    await createTransaction(db, userId, creditId, {
      amount: '50.00',
      date: '2025-04-25',
      referenceMonth: '2025-04-01',
      categoryId: catId,
    })
    const { getOpenFaturas } = await import('@/lib/queries/fatura')
    const [fatura] = await getOpenFaturas(userId, '2025-05-01')
    expect(fatura.overdueCycles).toHaveLength(0)
    expect(fatura.paymentMismatches).toHaveLength(1)
    expect(fatura.paymentMismatches[0].cycleMonth).toBe('2025-05-01')
    expect(fatura.paymentMismatches[0].total).toBeCloseTo(150, 2)
    expect(fatura.paymentMismatches[0].paymentAmount).toBeCloseTo(100, 2)
  })

  it('ciclo fechado pago com valor divergente aparece', async () => {
    const { userId, creditId, debitId, catId } = await setupUser('fq-mismatch-closed')
    await enableFatura(userId, '2025-06-01')
    await createTransaction(db, userId, creditId, {
      amount: '400.00',
      date: '2025-06-01',
      referenceMonth: '2025-06-01',
      categoryId: catId,
    })
    await createTransaction(db, userId, debitId, {
      faturaAccountId: creditId,
      faturaCycleMonth: '2025-06-01',
      categoryId: null,
      name: 'Pagamento fatura jun',
      amount: '100.00',
      date: '2025-06-20',
      referenceMonth: '2025-06-01',
    })
    const { getOpenFaturas } = await import('@/lib/queries/fatura')
    const [fatura] = await getOpenFaturas(userId, '2025-06-01')
    expect(fatura.paymentMismatches.map((m) => m.cycleMonth)).toEqual(['2025-06-01'])
  })

  it('total em float não exato (0,10 + 0,20 vs 0,30) não acusa divergência', async () => {
    const { userId, creditId, debitId, catId } = await setupUser('fq-mismatch-float')
    await enableFatura(userId, '2025-06-01')
    for (const amount of ['0.10', '0.20']) {
      await createTransaction(db, userId, creditId, {
        amount,
        date: '2025-06-01',
        referenceMonth: '2025-06-01',
        categoryId: catId,
      })
    }
    await createTransaction(db, userId, debitId, {
      faturaAccountId: creditId,
      faturaCycleMonth: '2025-06-01',
      categoryId: null,
      name: 'Pagamento fatura jun',
      amount: '0.30',
      date: '2025-06-20',
      referenceMonth: '2025-06-01',
    })
    const { getOpenFaturas } = await import('@/lib/queries/fatura')
    const [fatura] = await getOpenFaturas(userId, '2025-06-01')
    expect(fatura.paymentMismatches).toHaveLength(0)
  })
})

// ─── Gastos fixos: alocação por dueDay vs closingDay ─────────────────────────
// closingDay=10, referenceMonth=jun:
//   dueDay=5  (< 10)  → ciclo fechado  (10/mai→09/jun, refMonth=jun AND dueDay<10)
//   dueDay=15 (>= 10) → ciclo aberto   (10/jun→09/jul, prevRefMonth=jun AND dueDay>=10)

describe('getOpenFaturas — gastos fixos alocados pelo dueDay em relação ao closingDay', () => {
  let userId: string
  let creditId: string

  beforeAll(async () => {
    let catId: string
    ;({ userId, creditId, catId } = await setupUser('fq-fixed'))
    await enableFatura(userId, '2025-06-01')
    await createFixedExpense(db, userId, creditId, catId, {
      amount: '50.00',
      dueDay: 5,
      referenceMonth: '2025-06-01',
    })
    await createFixedExpense(db, userId, creditId, catId, {
      amount: '80.00',
      dueDay: 15,
      referenceMonth: '2025-06-01',
    })
  })

  it('dueDay < closingDay → fixedExpenseTotal no ciclo fechado', async () => {
    const { getOpenFaturas } = await import('@/lib/queries/fatura')
    const [fatura] = await getOpenFaturas(userId, '2025-06-01')
    expect(fatura.closedCycle.fixedExpenseTotal).toBeCloseTo(50, 1)
  })

  it('dueDay >= closingDay → fixedExpenseTotal no ciclo aberto', async () => {
    const { getOpenFaturas } = await import('@/lib/queries/fatura')
    const [fatura] = await getOpenFaturas(userId, '2025-06-01')
    expect(fatura.openCycle.fixedExpenseTotal).toBeCloseTo(80, 1)
  })
})

// ─── getDashboardData: exclusão de crédito por faturaActiveFrom ───────────────
// Junho (>= faturaActiveFrom): transação de crédito excluída do totalExpenses.
// Maio  (< faturaActiveFrom): transação de crédito incluída normalmente.

describe('getDashboardData — transações de crédito excluídas a partir de faturaActiveFrom', () => {
  let userId: string
  let creditId: string
  let debitId: string
  let catId: string

  beforeAll(async () => {
    ;({ userId, creditId, debitId, catId } = await setupUser('fq-dashboard'))
    await enableFatura(userId, '2025-06-01')

    // Junho: débito R$ 200 (deve aparecer) + crédito R$ 500 (excluído em fatura mode)
    await createTransaction(db, userId, debitId, {
      amount: '200.00',
      date: '2025-06-10',
      referenceMonth: '2025-06-01',
      categoryId: catId,
    })
    await createTransaction(db, userId, creditId, {
      amount: '500.00',
      date: '2025-06-15',
      referenceMonth: '2025-06-01',
      categoryId: catId,
    })

    // Junho, mesmo ciclo da primeira fatura (10/mai→09/jun), já depois da ativação: R$ 40
    await createTransaction(db, userId, creditId, {
      amount: '40.00',
      date: '2025-06-05',
      referenceMonth: '2025-06-01',
      categoryId: catId,
    })

    // Maio (antes de faturaActiveFrom), ANTES do início do primeiro ciclo (10/mai): R$ 70, accrual
    await createTransaction(db, userId, creditId, {
      amount: '70.00',
      date: '2025-05-05',
      referenceMonth: '2025-05-01',
      categoryId: catId,
    })

    // Maio, A PARTIR do início do primeiro ciclo (10/mai): R$ 300 — já está na primeira fatura (#98)
    await createTransaction(db, userId, creditId, {
      amount: '300.00',
      date: '2025-05-20',
      referenceMonth: '2025-05-01',
      categoryId: catId,
    })
  })

  async function ctx() {
    const { buildFaturaContext } = await import('@/lib/queries/fatura')
    return buildFaturaContext({ creditMode: 'fatura', faturaActiveFrom: '2025-06-01' }, [
      { id: creditId, closingDay: 10 },
    ])
  }

  it('junho: totalExpenses exclui transações do cartão de crédito', async () => {
    const { getDashboardData } = await import('@/lib/queries/dashboard')
    const data = await getDashboardData(userId, '2025-06-01', await ctx())
    expect(data.summary.totalExpenses).toBeCloseTo(200, 1)
  })

  it('maio: só o crédito anterior ao início do primeiro ciclo (10/mai) segue accrual', async () => {
    const { getDashboardData } = await import('@/lib/queries/dashboard')
    const data = await getDashboardData(userId, '2025-05-01', await ctx())
    // R$ 70 (05/mai) fica; R$ 300 (20/mai) já está na fatura e não conta de novo (#98)
    expect(data.summary.totalExpenses).toBeCloseTo(70, 1)
    expect(data.summary.totalSpent).toBeCloseTo(70, 1)
  })

  it('a compra de 20/mai entra exatamente uma vez: fatura (340) + accrual de maio (70)', async () => {
    const { getFaturaState } = await import('@/lib/queries/fatura')
    const { getDashboardData } = await import('@/lib/queries/dashboard')
    const state = await getFaturaState(userId, creditId, '2025-06-01')
    // 300 (20/mai) + 40 (05/jun); a de 15/jun é do ciclo seguinte
    expect(state?.total).toBeCloseTo(340, 1)
    const may = await getDashboardData(userId, '2025-05-01', await ctx())
    expect(may.summary.totalExpenses + (state?.total ?? 0)).toBeCloseTo(410, 1)
  })

  it('panorama: maio idem (70) e junho exclui o crédito (200)', async () => {
    const { getAnnualOverview, getAnnualExpensesByGroup } = await import('@/lib/queries/panorama')
    const overview = await getAnnualOverview(userId, 2025, await ctx())
    expect(overview.find((m) => m.month === '2025-05')?.totalExpenses).toBeCloseTo(70, 1)
    expect(overview.find((m) => m.month === '2025-06')?.totalExpenses).toBeCloseTo(200, 1)
    const byGroup = await getAnnualExpensesByGroup(userId, 2025, await ctx())
    const may = byGroup.months.find((m) => m.month === '2025-05')
    expect(may?.groups.reduce((s, g) => s + g.total, 0)).toBeCloseTo(70, 1)
  })
})
