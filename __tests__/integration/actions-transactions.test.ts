import { vi, describe, it, expect, beforeAll } from 'vitest'
import { revalidatePath } from 'next/cache'
import { eq } from 'drizzle-orm'
import * as schema from '@/lib/db/schema'
import { neonTestingSetup } from './setup'
import { createTestDb, type TestDb } from './helpers/db'
import {
  createUser,
  createCategoryGroup,
  createCategory,
  createAccount,
  createPerson,
} from './helpers/factories'

// UUID válido que nunca existirá no banco — passa a validação Zod mas ownership rejeita
const FOREIGN_UUID = '00000000-0000-0000-0000-000000000000'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

vi.mock('@/lib/auth/require-user', () => ({
  requireUserId: vi.fn(),
}))

vi.mock('@/lib/auth/ownership', () => ({
  assertOwnsCategory: vi.fn(),
  assertOwnsPaymentAccount: vi.fn(),
  assertOwnsPerson: vi.fn(),
}))

neonTestingSetup()

let db: TestDb
let userId: string
let categoryId: string
let accountId: string
let personId: string

beforeAll(async () => {
  db = createTestDb()
  ;({ id: userId } = await createUser(db, `actions-transactions-${Date.now()}`))
  const group = await createCategoryGroup(db, userId)
  ;({ id: categoryId } = await createCategory(db, userId, group.id))
  ;({ id: accountId } = await createAccount(db, userId))
  ;({ id: personId } = await createPerson(db, userId, 'Pessoa Split'))

  const { requireUserId } = await import('@/lib/auth/require-user')
  vi.mocked(requireUserId).mockResolvedValue(userId)

  const { assertOwnsCategory, assertOwnsPaymentAccount, assertOwnsPerson } =
    await import('@/lib/auth/ownership')
  vi.mocked(assertOwnsCategory).mockResolvedValue(undefined)
  vi.mocked(assertOwnsPaymentAccount).mockResolvedValue(undefined)
  vi.mocked(assertOwnsPerson).mockResolvedValue(undefined)
})

// ─── createInstallmentPurchase ────────────────────────────────────────────────

describe('createInstallmentPurchase', () => {
  it('cria o grupo e N transações com nomes, valores e referenceMonth corretos', async () => {
    const { createInstallmentPurchase } = await import('@/lib/actions/transactions')

    vi.mocked(revalidatePath).mockClear()
    await createInstallmentPurchase({
      name: 'Notebook',
      totalAmount: '3000.00',
      totalInstallments: 3,
      startDate: '2025-01-10',
      categoryId,
      accountId,
    })

    // lookup por startDate — name está cifrado
    const group = await db.query.installmentGroups.findFirst({
      where: (g, { and, eq: eqFn }) => and(eqFn(g.userId, userId), eqFn(g.startDate, '2025-01-10')),
    })

    expect(group).toBeDefined()
    expect(group?.totalInstallments).toBe(3)

    const { getDekForUser } = await import('@/lib/crypto/keys')
    const { decryptField } = await import('@/lib/crypto/fields')
    const dek = await getDekForUser(userId)

    expect(decryptField(group!.totalAmount, dek)).toBe('3000.00')

    const txs = await db.query.transactions.findMany({
      where: eq(schema.transactions.installmentGroupId, group!.id),
      orderBy: (t, { asc }) => asc(t.installmentNumber),
    })

    expect(txs).toHaveLength(3)

    // Nomes no formato "Nome (i/N)"
    expect(decryptField(txs[0].name, dek)).toBe('Notebook (1/3)')
    expect(decryptField(txs[1].name, dek)).toBe('Notebook (2/3)')
    expect(decryptField(txs[2].name, dek)).toBe('Notebook (3/3)')

    // installmentNumber e totalInstallments
    expect(txs[0].installmentNumber).toBe(1)
    expect(txs[2].installmentNumber).toBe(3)
    expect(txs.every((t) => t.totalInstallments === 3)).toBe(true)

    // referenceMonth avança um mês por parcela
    expect(txs[0].referenceMonth).toBe('2025-01-01')
    expect(txs[1].referenceMonth).toBe('2025-02-01')
    expect(txs[2].referenceMonth).toBe('2025-03-01')

    // Valor de cada parcela
    expect(decryptField(txs[0].amount, dek)).toBe('1000.00')
    expect(decryptField(txs[1].amount, dek)).toBe('1000.00')
    expect(decryptField(txs[2].amount, dek)).toBe('1000.00')

    // Todos vinculados ao usuário, categoria e conta corretos
    expect(txs.every((t) => t.userId === userId)).toBe(true)
    expect(txs.every((t) => t.categoryId === categoryId)).toBe(true)
    expect(txs.every((t) => t.accountId === accountId)).toBe(true)

    expect(vi.mocked(revalidatePath)).toHaveBeenCalledWith('/panorama')
  })

  it('rejeita quando categoria não pertence ao usuário', async () => {
    const { assertOwnsCategory } = await import('@/lib/auth/ownership')
    vi.mocked(assertOwnsCategory).mockRejectedValueOnce(new Error('Não autorizado'))

    const { createInstallmentPurchase } = await import('@/lib/actions/transactions')

    await expect(
      createInstallmentPurchase({
        name: 'TV',
        totalAmount: '2000.00',
        totalInstallments: 2,
        startDate: '2025-01-01',
        categoryId: FOREIGN_UUID,
        accountId,
      })
    ).rejects.toThrow('Não autorizado')
  })

  it('rejeita quando conta não pertence ao usuário', async () => {
    const { assertOwnsPaymentAccount } = await import('@/lib/auth/ownership')
    vi.mocked(assertOwnsPaymentAccount).mockRejectedValueOnce(new Error('Não autorizado'))

    const { createInstallmentPurchase } = await import('@/lib/actions/transactions')

    await expect(
      createInstallmentPurchase({
        name: 'Geladeira',
        totalAmount: '1500.00',
        totalInstallments: 6,
        startDate: '2025-02-01',
        categoryId,
        accountId: FOREIGN_UUID,
      })
    ).rejects.toThrow('Não autorizado')
  })

  it('rejeita input inválido sem escrever no banco', async () => {
    const countBefore = await db
      .select({ id: schema.installmentGroups.id })
      .from(schema.installmentGroups)
      .where(eq(schema.installmentGroups.userId, userId))

    const { createInstallmentPurchase } = await import('@/lib/actions/transactions')

    await expect(
      createInstallmentPurchase({
        name: '',
        totalAmount: '-100',
        totalInstallments: 0,
        startDate: 'data-invalida',
        categoryId,
        accountId,
      })
    ).rejects.toThrow()

    const countAfter = await db
      .select({ id: schema.installmentGroups.id })
      .from(schema.installmentGroups)
      .where(eq(schema.installmentGroups.userId, userId))

    expect(countAfter).toHaveLength(countBefore.length)
  })

  it('conta crédito: compra antes do fechamento → parcela 1 no mês da compra, parcelas 2+ com closingDay+1', async () => {
    const creditAccount = await createAccount(db, userId, { type: 'credit', closingDay: 16 })
    const { createInstallmentPurchase } = await import('@/lib/actions/transactions')

    await createInstallmentPurchase({
      name: 'TV antes fechamento',
      totalAmount: '1200.00',
      totalInstallments: 3,
      startDate: '2025-01-05',
      categoryId,
      accountId: creditAccount.id,
    })

    // lookup por startDate — name está cifrado
    const group = await db.query.installmentGroups.findFirst({
      where: (g, { and, eq: eqFn }) => and(eqFn(g.userId, userId), eqFn(g.startDate, '2025-01-05')),
    })
    const txs = await db.query.transactions.findMany({
      where: eq(schema.transactions.installmentGroupId, group!.id),
      orderBy: (t, { asc }) => asc(t.installmentNumber),
    })

    // Parcela 1: data real da compra, referenceMonth no mês da compra (5 ≤ 16)
    expect(txs[0].date).toBe('2025-01-05')
    expect(txs[0].referenceMonth).toBe('2025-01-01')
    // Parcelas 2+: dia 17 (closingDay+1) do mês anterior
    expect(txs[1].date).toBe('2025-01-17')
    expect(txs[1].referenceMonth).toBe('2025-02-01')
    expect(txs[2].date).toBe('2025-02-17')
    expect(txs[2].referenceMonth).toBe('2025-03-01')
  })

  it('conta crédito: compra depois do fechamento → parcela 1 no mês seguinte', async () => {
    const creditAccount = await createAccount(db, userId, { type: 'credit', closingDay: 16 })
    const { createInstallmentPurchase } = await import('@/lib/actions/transactions')

    await createInstallmentPurchase({
      name: 'TV depois fechamento',
      totalAmount: '1200.00',
      totalInstallments: 3,
      startDate: '2025-01-18',
      categoryId,
      accountId: creditAccount.id,
    })

    // lookup por startDate — name está cifrado
    const group = await db.query.installmentGroups.findFirst({
      where: (g, { and, eq: eqFn }) => and(eqFn(g.userId, userId), eqFn(g.startDate, '2025-01-18')),
    })
    const txs = await db.query.transactions.findMany({
      where: eq(schema.transactions.installmentGroupId, group!.id),
      orderBy: (t, { asc }) => asc(t.installmentNumber),
    })

    // Parcela 1: data real da compra, referenceMonth no mês seguinte (18 > 16)
    expect(txs[0].date).toBe('2025-01-18')
    expect(txs[0].referenceMonth).toBe('2025-02-01')
    // Parcelas 2+: dia 17 do mês anterior ao referenceMonth
    expect(txs[1].date).toBe('2025-02-17')
    expect(txs[1].referenceMonth).toBe('2025-03-01')
    expect(txs[2].date).toBe('2025-03-17')
    expect(txs[2].referenceMonth).toBe('2025-04-01')
  })

  it('conta crédito closingDay=28, compra em 30/jan → fallback dia 1 de março na parcela 2', async () => {
    const creditAccount = await createAccount(db, userId, { type: 'credit', closingDay: 28 })
    const { createInstallmentPurchase } = await import('@/lib/actions/transactions')

    await createInstallmentPurchase({
      name: 'Compra closingDay 28',
      totalAmount: '600.00',
      totalInstallments: 3,
      startDate: '2025-01-30',
      categoryId,
      accountId: creditAccount.id,
    })

    // lookup por startDate — name está cifrado
    const group = await db.query.installmentGroups.findFirst({
      where: (g, { and, eq: eqFn }) => and(eqFn(g.userId, userId), eqFn(g.startDate, '2025-01-30')),
    })
    const txs = await db.query.transactions.findMany({
      where: eq(schema.transactions.installmentGroupId, group!.id),
      orderBy: (t, { asc }) => asc(t.installmentNumber),
    })

    // Parcela 1: data real da compra, referenceMonth fevereiro (30 > 28)
    expect(txs[0].date).toBe('2025-01-30')
    expect(txs[0].referenceMonth).toBe('2025-02-01')
    // Parcela 2: dia 29 de fev não existe em 2025 → fallback dia 1 de março
    expect(txs[1].date).toBe('2025-03-01')
    expect(txs[1].referenceMonth).toBe('2025-03-01')
    // Parcela 3: dia 29 de março existe → retorna 29/mar
    expect(txs[2].date).toBe('2025-03-29')
    expect(txs[2].referenceMonth).toBe('2025-04-01')
  })
})

// ─── deleteInstallmentGroup ───────────────────────────────────────────────────

describe('deleteInstallmentGroup', () => {
  it('remove grupo e todas as transações do grupo atomicamente', async () => {
    // Criar via action para ter um cenário realista
    const { createInstallmentPurchase, deleteInstallmentGroup } =
      await import('@/lib/actions/transactions')

    await createInstallmentPurchase({
      name: 'Sofá para deletar',
      totalAmount: '1200.00',
      totalInstallments: 4,
      startDate: '2025-03-01',
      categoryId,
      accountId,
    })

    // lookup por startDate — name está cifrado
    const group = await db.query.installmentGroups.findFirst({
      where: (g, { and, eq: eqFn }) => and(eqFn(g.userId, userId), eqFn(g.startDate, '2025-03-01')),
    })
    expect(group).toBeDefined()

    const txsBefore = await db.query.transactions.findMany({
      where: eq(schema.transactions.installmentGroupId, group!.id),
    })
    expect(txsBefore).toHaveLength(4)

    vi.mocked(revalidatePath).mockClear()
    await deleteInstallmentGroup(group!.id)

    // Grupo não existe mais
    const deletedGroup = await db.query.installmentGroups.findFirst({
      where: eq(schema.installmentGroups.id, group!.id),
    })
    expect(deletedGroup).toBeUndefined()

    // Transações foram deletadas junto — não ficaram órfãs
    const remainingTxs = await db.query.transactions.findMany({
      where: eq(schema.transactions.installmentGroupId, group!.id),
    })
    expect(remainingTxs).toHaveLength(0)

    expect(vi.mocked(revalidatePath)).toHaveBeenCalledWith('/panorama')
  })

  it('não afeta transações de outros grupos do mesmo usuário', async () => {
    const { createInstallmentPurchase, deleteInstallmentGroup } =
      await import('@/lib/actions/transactions')

    // Criar dois grupos — startDate distintos para lookup único
    await createInstallmentPurchase({
      name: 'Grupo A',
      totalAmount: '600.00',
      totalInstallments: 2,
      startDate: '2025-04-01',
      categoryId,
      accountId,
    })
    await createInstallmentPurchase({
      name: 'Grupo B',
      totalAmount: '900.00',
      totalInstallments: 3,
      startDate: '2025-04-01',
      categoryId,
      accountId,
    })

    // lookup por startDate + totalInstallments — name está cifrado
    const groupA = await db.query.installmentGroups.findFirst({
      where: (g, { and, eq: eqFn }) =>
        and(eqFn(g.userId, userId), eqFn(g.startDate, '2025-04-01'), eqFn(g.totalInstallments, 2)),
    })
    const groupB = await db.query.installmentGroups.findFirst({
      where: (g, { and, eq: eqFn }) =>
        and(eqFn(g.userId, userId), eqFn(g.startDate, '2025-04-01'), eqFn(g.totalInstallments, 3)),
    })

    await deleteInstallmentGroup(groupA!.id)

    // Transações do Grupo B permanecem intactas
    const txsB = await db.query.transactions.findMany({
      where: eq(schema.transactions.installmentGroupId, groupB!.id),
    })
    expect(txsB).toHaveLength(3)
  })
})

// ─── createTransaction com splits ─────────────────────────────────────────────

describe('createTransaction com splits', () => {
  it('cria a transação e as cobranças de devedor atomicamente', async () => {
    const person2 = await createPerson(db, userId, 'Segunda Pessoa Split')
    const { createTransaction } = await import('@/lib/actions/transactions')

    vi.mocked(revalidatePath).mockClear()
    await createTransaction({
      name: 'Presente da mãe',
      amount: '300.00',
      date: '2025-06-10',
      categoryId,
      accountId,
      splits: [
        { personId, amount: '100.00' },
        { personId: person2.id, amount: '100.00' },
      ],
    })

    // lookup por date + isNull(installmentGroupId) — name está cifrado
    const tx = await db.query.transactions.findFirst({
      where: (t, { and, eq: eqFn, isNull: isNullFn }) =>
        and(eqFn(t.userId, userId), eqFn(t.date, '2025-06-10'), isNullFn(t.installmentGroupId)),
    })
    expect(tx).toBeDefined()

    const { getDekForUser } = await import('@/lib/crypto/keys')
    const { decryptField } = await import('@/lib/crypto/fields')
    const dek = await getDekForUser(userId)

    expect(decryptField(tx!.amount, dek)).toBe('300.00')

    const charges = await db.query.debtorEntries.findMany({
      where: (e, { and, eq: eqFn }) =>
        and(eqFn(e.sourceTransactionId, tx!.id), eqFn(e.userId, userId)),
      orderBy: (e, { asc }) => asc(e.createdAt),
    })

    expect(charges).toHaveLength(2)
    expect(charges[0].personId).toBe(personId)
    expect(decryptField(charges[0].amount, dek)).toBe('100.00')
    expect(charges[0].type).toBe('charge')
    expect(charges[0].status).toBe('open')
    expect(decryptField(charges[0].description, dek)).toBe('Presente da mãe')
    expect(charges[0].entryDate).toBe('2025-06-10')
    expect(charges[0].referenceMonth).toBe('2025-06-01')
    expect(charges[1].personId).toBe(person2.id)

    expect(vi.mocked(revalidatePath)).toHaveBeenCalledWith('/panorama')
  })

  it('não cria cobranças quando splits é omitido', async () => {
    const { createTransaction } = await import('@/lib/actions/transactions')

    await createTransaction({
      name: 'Mercado sem split',
      amount: '150.00',
      date: '2025-06-11',
      categoryId,
      accountId,
    })

    // lookup por date + isNull(installmentGroupId) — name está cifrado
    const tx = await db.query.transactions.findFirst({
      where: (t, { and, eq: eqFn, isNull: isNullFn }) =>
        and(eqFn(t.userId, userId), eqFn(t.date, '2025-06-11'), isNullFn(t.installmentGroupId)),
    })
    expect(tx).toBeDefined()

    const charges = await db.query.debtorEntries.findMany({
      where: (e, { eq: eqFn }) => eqFn(e.sourceTransactionId, tx!.id),
    })
    expect(charges).toHaveLength(0)
  })

  it('modo integral: registra com o valor da parte do usuário e cobrança com o valor da outra parte', async () => {
    const { createTransaction } = await import('@/lib/actions/transactions')

    // Jantar R$500: usuário paga R$250, parceira deve R$250.
    // Com splitIntegral o form passa amount='250.00' e split de '250.00'.
    await createTransaction({
      name: 'Jantar modo integral',
      amount: '250.00',
      date: '2025-06-15',
      categoryId,
      accountId,
      splits: [{ personId, amount: '250.00' }],
    })

    // lookup por date + isNull(installmentGroupId) — name está cifrado
    const tx = await db.query.transactions.findFirst({
      where: (t, { and, eq: eqFn, isNull: isNullFn }) =>
        and(eqFn(t.userId, userId), eqFn(t.date, '2025-06-15'), isNullFn(t.installmentGroupId)),
    })
    expect(tx).toBeDefined()

    const { getDekForUser } = await import('@/lib/crypto/keys')
    const { decryptField } = await import('@/lib/crypto/fields')
    const dek = await getDekForUser(userId)

    expect(decryptField(tx!.amount, dek)).toBe('250.00')

    const charges = await db.query.debtorEntries.findMany({
      where: (e, { eq: eqFn }) => eqFn(e.sourceTransactionId, tx!.id),
    })
    expect(charges).toHaveLength(1)
    expect(decryptField(charges[0].amount, dek)).toBe('250.00')
    expect(charges[0].personId).toBe(personId)
  })

  it('rejeita quando pessoa não pertence ao usuário e não persiste nada', async () => {
    const { assertOwnsPerson } = await import('@/lib/auth/ownership')
    vi.mocked(assertOwnsPerson).mockRejectedValueOnce(new Error('Não autorizado'))

    const countBefore = await db
      .select({ id: schema.transactions.id })
      .from(schema.transactions)
      .where(eq(schema.transactions.userId, userId))

    const { createTransaction } = await import('@/lib/actions/transactions')

    await expect(
      createTransaction({
        name: 'Jantar split inválido',
        amount: '200.00',
        date: '2025-06-10',
        categoryId,
        accountId,
        splits: [{ personId: FOREIGN_UUID, amount: '100.00' }],
      })
    ).rejects.toThrow('Não autorizado')

    const countAfter = await db
      .select({ id: schema.transactions.id })
      .from(schema.transactions)
      .where(eq(schema.transactions.userId, userId))

    expect(countAfter).toHaveLength(countBefore.length)
  })
})

// ─── createInstallmentPurchase com splits ────────────────────────────────────

describe('createInstallmentPurchase com splits', () => {
  it('cria uma cobrança por parcela por pessoa com valor proporcional', async () => {
    const { createInstallmentPurchase } = await import('@/lib/actions/transactions')

    await createInstallmentPurchase({
      name: 'Cadeira split',
      totalAmount: '600.00',
      totalInstallments: 3,
      startDate: '2025-06-01',
      categoryId,
      accountId,
      splits: [{ personId, amount: '300.00' }],
    })

    // lookup por startDate + totalInstallments — name está cifrado
    const group = await db.query.installmentGroups.findFirst({
      where: (g, { and, eq: eqFn }) =>
        and(eqFn(g.userId, userId), eqFn(g.startDate, '2025-06-01'), eqFn(g.totalInstallments, 3)),
    })
    const txs = await db.query.transactions.findMany({
      where: eq(schema.transactions.installmentGroupId, group!.id),
      orderBy: (t, { asc }) => asc(t.installmentNumber),
    })
    expect(txs).toHaveLength(3)

    const { getDekForUser } = await import('@/lib/crypto/keys')
    const { decryptField } = await import('@/lib/crypto/fields')
    const dek = await getDekForUser(userId)

    for (let i = 0; i < 3; i++) {
      const charges = await db.query.debtorEntries.findMany({
        where: (e, { and, eq: eqFn }) =>
          and(eqFn(e.sourceTransactionId, txs[i].id), eqFn(e.userId, userId)),
      })
      expect(charges).toHaveLength(1)
      expect(charges[0].personId).toBe(personId)
      expect(decryptField(charges[0].amount, dek)).toBe('100.00') // 300 / 3
      expect(decryptField(charges[0].description, dek)).toBe(`Cadeira split (${i + 1}/3)`)
      expect(charges[0].referenceMonth).toBe(txs[i].referenceMonth)
    }
  })

  it('total que não divide exato: parcelas somam o total e cada cobrança iguala a parcela', async () => {
    const { createInstallmentPurchase } = await import('@/lib/actions/transactions')

    await createInstallmentPurchase({
      name: 'Resto de centavos',
      totalAmount: '100.00',
      totalInstallments: 3,
      startDate: '2025-09-01',
      categoryId,
      accountId,
      splits: [{ personId, amount: '100.00' }],
    })

    const group = await db.query.installmentGroups.findFirst({
      where: (g, { and, eq: eqFn }) =>
        and(eqFn(g.userId, userId), eqFn(g.startDate, '2025-09-01'), eqFn(g.totalInstallments, 3)),
    })
    const txs = await db.query.transactions.findMany({
      where: eq(schema.transactions.installmentGroupId, group!.id),
      orderBy: (t, { asc }) => asc(t.installmentNumber),
    })

    const { getDekForUser } = await import('@/lib/crypto/keys')
    const { decryptField } = await import('@/lib/crypto/fields')
    const dek = await getDekForUser(userId)

    // Regra antiga: 33,33 × 3 (soma 99,99)
    expect(txs.map((t) => decryptField(t.amount, dek))).toEqual(['33.33', '33.33', '33.34'])

    for (const tx of txs) {
      const charges = await db.query.debtorEntries.findMany({
        where: (e, { and, eq: eqFn }) =>
          and(eqFn(e.sourceTransactionId, tx.id), eqFn(e.userId, userId)),
      })
      expect(charges).toHaveLength(1)
      // Regra antiga: cobrança da 3ª = 33,34 contra transação de 33,33
      expect(decryptField(charges[0].amount, dek)).toBe(decryptField(tx.amount, dek))
    }
  })

  it('modo integral: parcelas com o valor da parte do usuário e cobranças proporcionais', async () => {
    const { createInstallmentPurchase } = await import('@/lib/actions/transactions')

    // Compra R$500: usuário paga R$250, parceira deve R$250.
    // Com splitIntegral o form passa totalAmount='250.00' e split de '250.00', 2 parcelas.
    await createInstallmentPurchase({
      name: 'Cadeira modo integral',
      totalAmount: '250.00',
      totalInstallments: 2,
      startDate: '2025-06-01',
      categoryId,
      accountId,
      splits: [{ personId, amount: '250.00' }],
    })

    // lookup por startDate + totalInstallments — name está cifrado
    const group = await db.query.installmentGroups.findFirst({
      where: (g, { and, eq: eqFn }) =>
        and(eqFn(g.userId, userId), eqFn(g.startDate, '2025-06-01'), eqFn(g.totalInstallments, 2)),
    })
    const txs = await db.query.transactions.findMany({
      where: eq(schema.transactions.installmentGroupId, group!.id),
      orderBy: (t, { asc }) => asc(t.installmentNumber),
    })
    expect(txs).toHaveLength(2)

    const { getDekForUser } = await import('@/lib/crypto/keys')
    const { decryptField } = await import('@/lib/crypto/fields')
    const dek = await getDekForUser(userId)

    // Cada parcela = 250 / 2 = 125
    expect(decryptField(txs[0].amount, dek)).toBe('125.00')
    expect(decryptField(txs[1].amount, dek)).toBe('125.00')

    for (const tx of txs) {
      const charges = await db.query.debtorEntries.findMany({
        where: (e, { and, eq: eqFn }) =>
          and(eqFn(e.sourceTransactionId, tx.id), eqFn(e.userId, userId)),
      })
      expect(charges).toHaveLength(1)
      expect(decryptField(charges[0].amount, dek)).toBe('125.00') // 250 / 2
      expect(charges[0].personId).toBe(personId)
    }
  })

  it('cria cobranças para múltiplas pessoas em todas as parcelas', async () => {
    const person3 = await createPerson(db, userId, 'Terceira Pessoa Split')
    const { createInstallmentPurchase } = await import('@/lib/actions/transactions')

    await createInstallmentPurchase({
      name: 'Mesa split 2p',
      totalAmount: '600.00',
      totalInstallments: 2,
      startDate: '2025-07-01',
      categoryId,
      accountId,
      splits: [
        { personId, amount: '200.00' },
        { personId: person3.id, amount: '200.00' },
      ],
    })

    // lookup por startDate — name está cifrado
    const group = await db.query.installmentGroups.findFirst({
      where: (g, { and, eq: eqFn }) => and(eqFn(g.userId, userId), eqFn(g.startDate, '2025-07-01')),
    })
    const txs = await db.query.transactions.findMany({
      where: eq(schema.transactions.installmentGroupId, group!.id),
      orderBy: (t, { asc }) => asc(t.installmentNumber),
    })

    const { getDekForUser } = await import('@/lib/crypto/keys')
    const { decryptField } = await import('@/lib/crypto/fields')
    const dek = await getDekForUser(userId)

    // 2 parcelas × 2 pessoas = 4 cobranças total, R$100 cada (200 / 2)
    for (const tx of txs) {
      const charges = await db.query.debtorEntries.findMany({
        where: (e, { and, eq: eqFn }) =>
          and(eqFn(e.sourceTransactionId, tx.id), eqFn(e.userId, userId)),
      })
      expect(charges).toHaveLength(2)
      expect(charges.every((c) => decryptField(c.amount, dek) === '100.00')).toBe(true)
    }
  })
})

// ─── deleteTransaction ─────────────────────────────────────────────────────────

describe('deleteTransaction', () => {
  it('não apaga debtorEntries de outro usuário ao receber id de transação alheia', async () => {
    const { requireUserId } = await import('@/lib/auth/require-user')
    const { createTransaction, deleteTransaction } = await import('@/lib/actions/transactions')

    const { id: otherUserId } = await createUser(db, `actions-transactions-other-${Date.now()}`)
    const otherPerson = await createPerson(db, otherUserId, 'Pessoa Split Outro Usuário')

    // Transação e cobrança pertencentes a otherUserId
    vi.mocked(requireUserId).mockResolvedValueOnce(otherUserId)
    await createTransaction({
      name: 'Compra do outro usuário',
      amount: '80.00',
      date: '2025-08-01',
      categoryId,
      accountId,
      splits: [{ personId: otherPerson.id, amount: '40.00' }],
    })

    const otherTx = await db.query.transactions.findFirst({
      where: (t, { and, eq: eqFn }) => and(eqFn(t.userId, otherUserId), eqFn(t.date, '2025-08-01')),
    })
    expect(otherTx).toBeDefined()

    const chargeBefore = await db.query.debtorEntries.findFirst({
      where: (e, { and, eq: eqFn }) =>
        and(eqFn(e.sourceTransactionId, otherTx!.id), eqFn(e.userId, otherUserId)),
    })
    expect(chargeBefore).toBeDefined()

    // requireUserId volta ao default (userId) — chama deleteTransaction com o id da transação alheia
    await deleteTransaction(otherTx!.id)

    // A transação do outro usuário não foi afetada (WHERE userId não bateu)
    const otherTxAfter = await db.query.transactions.findFirst({
      where: (t, { eq: eqFn }) => eqFn(t.id, otherTx!.id),
    })
    expect(otherTxAfter).toBeDefined()

    // A cobrança de devedor do outro usuário sobrevive — este é o caso que a correção protege
    const chargeAfter = await db.query.debtorEntries.findFirst({
      where: (e, { and, eq: eqFn }) =>
        and(eqFn(e.sourceTransactionId, otherTx!.id), eqFn(e.userId, otherUserId)),
    })
    expect(chargeAfter).toBeDefined()
  })

  it('apaga a cobrança de devedor vinculada à própria transação', async () => {
    const { createTransaction, deleteTransaction } = await import('@/lib/actions/transactions')

    await createTransaction({
      name: 'Compra própria com split',
      amount: '60.00',
      date: '2025-09-03',
      categoryId,
      accountId,
      splits: [{ personId, amount: '30.00' }],
    })

    const tx = await db.query.transactions.findFirst({
      where: (t, { and, eq: eqFn }) => and(eqFn(t.userId, userId), eqFn(t.date, '2025-09-03')),
    })
    expect(tx).toBeDefined()

    await deleteTransaction(tx!.id)

    const txAfter = await db.query.transactions.findFirst({
      where: (t, { eq: eqFn }) => eqFn(t.id, tx!.id),
    })
    expect(txAfter).toBeUndefined()

    // Busca por entryDate/userId, não por sourceTransactionId: o FK é onDelete 'set null',
    // então um entry órfão (não apagado) teria sourceTransactionId=null e passaria despercebido
    // se o teste filtrasse por essa coluna.
    const chargeAfter = await db.query.debtorEntries.findFirst({
      where: (e, { and, eq: eqFn }) => and(eqFn(e.userId, userId), eqFn(e.entryDate, '2025-09-03')),
    })
    expect(chargeAfter).toBeUndefined()
  })
})

// ─── updateInstallmentGroup: troca de conta ──────────────────────────────────

describe('updateInstallmentGroup — troca de conta', () => {
  it('re-deriva referenceMonth e date com o closingDay da conta nova (débito → cartão)', async () => {
    const { createInstallmentPurchase, updateInstallmentGroup } =
      await import('@/lib/actions/transactions')
    const card = await createAccount(db, userId, { type: 'credit', closingDay: 8 })

    await createInstallmentPurchase({
      name: 'Troca de conta',
      totalAmount: '400.00',
      totalInstallments: 4,
      startDate: '2026-03-20',
      categoryId,
      accountId,
    })
    const group = await db.query.installmentGroups.findFirst({
      where: (g, { and, eq: eqFn }) => and(eqFn(g.userId, userId), eqFn(g.startDate, '2026-03-20')),
    })

    await updateInstallmentGroup({
      id: group!.id,
      name: 'Troca de conta',
      categoryId,
      accountId: card.id,
    })

    const txs = await db.query.transactions.findMany({
      where: eq(schema.transactions.installmentGroupId, group!.id),
      orderBy: (t, { asc }) => asc(t.installmentNumber),
    })
    expect(txs.map((t) => t.referenceMonth)).toEqual([
      '2026-04-01',
      '2026-05-01',
      '2026-06-01',
      '2026-07-01',
    ])
    expect(txs.map((t) => t.date)).toEqual(['2026-03-20', '2026-04-09', '2026-05-09', '2026-06-09'])
    expect(txs.every((t) => t.accountId === card.id)).toBe(true)
  })

  it('mantém o calendário quando a conta não muda', async () => {
    const { createInstallmentPurchase, updateInstallmentGroup } =
      await import('@/lib/actions/transactions')

    await createInstallmentPurchase({
      name: 'Mesma conta',
      totalAmount: '300.00',
      totalInstallments: 3,
      startDate: '2026-05-15',
      categoryId,
      accountId,
    })
    const group = await db.query.installmentGroups.findFirst({
      where: (g, { and, eq: eqFn }) => and(eqFn(g.userId, userId), eqFn(g.startDate, '2026-05-15')),
    })
    const before = await db.query.transactions.findMany({
      where: eq(schema.transactions.installmentGroupId, group!.id),
      orderBy: (t, { asc }) => asc(t.installmentNumber),
    })

    await updateInstallmentGroup({ id: group!.id, name: 'Mesma conta 2', categoryId, accountId })

    const after = await db.query.transactions.findMany({
      where: eq(schema.transactions.installmentGroupId, group!.id),
      orderBy: (t, { asc }) => asc(t.installmentNumber),
    })
    expect(after.map((t) => [t.referenceMonth, t.date])).toEqual(
      before.map((t) => [t.referenceMonth, t.date])
    )
  })
})

// ─── Edição propaga nome/data para as cobranças do split (#153) ──────────────

describe('edição de gasto dividido propaga para as cobranças', () => {
  it('updateTransaction regrava description, entryDate e referenceMonth da cobrança', async () => {
    const { createTransaction, updateTransaction } = await import('@/lib/actions/transactions')
    const { getDekForUser } = await import('@/lib/crypto/keys')
    const { decryptField } = await import('@/lib/crypto/fields')
    const dek = await getDekForUser(userId)

    await createTransaction({
      name: 'Jantar antigo',
      amount: '200.00',
      date: '2025-09-30',
      categoryId,
      accountId,
      splits: [{ personId, amount: '100.00' }],
    })
    const tx = await db.query.transactions.findFirst({
      where: (t, { and, eq: eqFn }) => and(eqFn(t.userId, userId), eqFn(t.date, '2025-09-30')),
    })

    vi.mocked(revalidatePath).mockClear()
    await updateTransaction({
      id: tx!.id,
      name: 'Jantar novo',
      amount: '200.00',
      date: '2025-10-02',
      categoryId,
      accountId,
    })

    const charges = await db.query.debtorEntries.findMany({
      where: eq(schema.debtorEntries.sourceTransactionId, tx!.id),
    })
    expect(charges).toHaveLength(1)
    expect(decryptField(charges[0].description, dek)).toBe('Jantar novo')
    expect(charges[0].entryDate).toBe('2025-10-02')
    expect(charges[0].referenceMonth).toBe('2025-10-01')
    expect(decryptField(charges[0].amount, dek)).toBe('100.00')
    expect(vi.mocked(revalidatePath)).toHaveBeenCalledWith('/devedores')
  })

  it('updateInstallmentGroup renomeia as cobranças parcela a parcela', async () => {
    const { createInstallmentPurchase, updateInstallmentGroup } =
      await import('@/lib/actions/transactions')
    const { getDekForUser } = await import('@/lib/crypto/keys')
    const { decryptField } = await import('@/lib/crypto/fields')
    const dek = await getDekForUser(userId)

    await createInstallmentPurchase({
      name: 'Sofá velho',
      totalAmount: '300.00',
      totalInstallments: 3,
      startDate: '2026-01-12',
      categoryId,
      accountId,
      splits: [{ personId, amount: '150.00' }],
    })
    const group = await db.query.installmentGroups.findFirst({
      where: (g, { and, eq: eqFn }) => and(eqFn(g.userId, userId), eqFn(g.startDate, '2026-01-12')),
    })

    await updateInstallmentGroup({ id: group!.id, name: 'Sofá novo', categoryId, accountId })

    const txs = await db.query.transactions.findMany({
      where: eq(schema.transactions.installmentGroupId, group!.id),
      orderBy: (t, { asc }) => asc(t.installmentNumber),
    })
    const names: string[] = []
    for (const t of txs) {
      const [c] = await db.query.debtorEntries.findMany({
        where: eq(schema.debtorEntries.sourceTransactionId, t.id),
      })
      names.push(decryptField(c.description, dek))
    }
    expect(names).toEqual(['Sofá novo (1/3)', 'Sofá novo (2/3)', 'Sofá novo (3/3)'])
  })

  it('updateInstallmentGroup com troca de conta move entryDate/referenceMonth das cobranças', async () => {
    const { createInstallmentPurchase, updateInstallmentGroup } =
      await import('@/lib/actions/transactions')
    const card = await createAccount(db, userId, { type: 'credit', closingDay: 8 })

    await createInstallmentPurchase({
      name: 'Geladeira',
      totalAmount: '200.00',
      totalInstallments: 2,
      startDate: '2026-03-25',
      categoryId,
      accountId,
      splits: [{ personId, amount: '100.00' }],
    })
    const group = await db.query.installmentGroups.findFirst({
      where: (g, { and, eq: eqFn }) => and(eqFn(g.userId, userId), eqFn(g.startDate, '2026-03-25')),
    })

    await updateInstallmentGroup({
      id: group!.id,
      name: 'Geladeira',
      categoryId,
      accountId: card.id,
    })

    const txs = await db.query.transactions.findMany({
      where: eq(schema.transactions.installmentGroupId, group!.id),
      orderBy: (t, { asc }) => asc(t.installmentNumber),
    })
    for (const t of txs) {
      const [c] = await db.query.debtorEntries.findMany({
        where: eq(schema.debtorEntries.sourceTransactionId, t.id),
      })
      expect(c).toBeDefined()
      expect(c.entryDate).toBe(t.date)
      expect(c.referenceMonth).toBe(t.referenceMonth)
    }
    expect(txs[0].referenceMonth).toBe('2026-04-01')
  })

  it('updateTransaction que só muda o valor preserva a cobrança customizada pelo usuário', async () => {
    const { createTransaction, updateTransaction } = await import('@/lib/actions/transactions')
    const { getDekForUser } = await import('@/lib/crypto/keys')
    const { decryptField, encryptField } = await import('@/lib/crypto/fields')
    const dek = await getDekForUser(userId)

    await createTransaction({
      name: 'Jantar custom',
      amount: '200.00',
      date: '2025-11-05',
      categoryId,
      accountId,
      splits: [{ personId, amount: '100.00' }],
    })
    const tx = await db.query.transactions.findFirst({
      where: (t, { and, eq: eqFn }) => and(eqFn(t.userId, userId), eqFn(t.date, '2025-11-05')),
    })
    // Usuário ajusta a cobrança em /devedores/[id]: descrição e data próprias
    await db
      .update(schema.debtorEntries)
      .set({
        description: encryptField('Jantar — sua parte', dek),
        entryDate: '2025-12-05',
        referenceMonth: '2025-12-01',
      })
      .where(eq(schema.debtorEntries.sourceTransactionId, tx!.id))

    await updateTransaction({
      id: tx!.id,
      name: 'Jantar custom',
      amount: '250.00',
      date: '2025-11-05',
      categoryId,
      accountId,
    })

    const [charge] = await db.query.debtorEntries.findMany({
      where: eq(schema.debtorEntries.sourceTransactionId, tx!.id),
    })
    expect(decryptField(charge.description, dek)).toBe('Jantar — sua parte')
    expect(charge.entryDate).toBe('2025-12-05')
    expect(charge.referenceMonth).toBe('2025-12-01')
  })

  it('updateInstallmentGroup que só muda a categoria preserva a descrição customizada', async () => {
    const { createInstallmentPurchase, updateInstallmentGroup } =
      await import('@/lib/actions/transactions')
    const { getDekForUser } = await import('@/lib/crypto/keys')
    const { decryptField, encryptField } = await import('@/lib/crypto/fields')
    const dek = await getDekForUser(userId)

    await createInstallmentPurchase({
      name: 'Mesa',
      totalAmount: '200.00',
      totalInstallments: 2,
      startDate: '2026-02-12',
      categoryId,
      accountId,
      splits: [{ personId, amount: '100.00' }],
    })
    const group = await db.query.installmentGroups.findFirst({
      where: (g, { and, eq: eqFn }) => and(eqFn(g.userId, userId), eqFn(g.startDate, '2026-02-12')),
    })
    const txs = await db.query.transactions.findMany({
      where: eq(schema.transactions.installmentGroupId, group!.id),
      orderBy: (t, { asc }) => asc(t.installmentNumber),
    })
    await db
      .update(schema.debtorEntries)
      .set({ description: encryptField('Mesa da sala — 1ª', dek) })
      .where(eq(schema.debtorEntries.sourceTransactionId, txs[0].id))

    await updateInstallmentGroup({ id: group!.id, name: 'Mesa', categoryId, accountId })

    const [first] = await db.query.debtorEntries.findMany({
      where: eq(schema.debtorEntries.sourceTransactionId, txs[0].id),
    })
    const [second] = await db.query.debtorEntries.findMany({
      where: eq(schema.debtorEntries.sourceTransactionId, txs[1].id),
    })
    expect(decryptField(first.description, dek)).toBe('Mesa da sala — 1ª')
    expect(decryptField(second.description, dek)).toBe('Mesa (2/2)')
  })
})
