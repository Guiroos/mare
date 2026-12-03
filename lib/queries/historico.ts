// lib/queries/historico.ts
import { db } from '@/lib/db'
import {
  transactions,
  fixedExpenses,
  incomes,
  investments,
  investmentWithdrawals,
} from '@/lib/db/schema'
import { and, desc, eq, between, inArray, sql } from 'drizzle-orm'
import type { HistoricoParams, TipoKind } from '@/lib/utils/historico-params'
import { getDekForUser } from '@/lib/crypto/keys'
import { decryptField, decryptOptional } from '@/lib/crypto/fields'
import { prevMonth, yearMonthToReferenceMonth } from '@/lib/utils/date'

export type HistoricoFeedItem = {
  id: string
  kind: TipoKind
  name: string
  amount: string
  date: string
  categoryId: string | null
  categoryName: string | null
  categoryColor: string | null
  categoryBgColor: string | null
  accountId: string | null
  accountName: string | null
  installmentNumber: number | null
  totalInstallments: number | null
  investmentTypeName: string | null
  /** Pagamento de fatura (regime fatura): não entra em totais de saída, o gasto já está nas compras. */
  isFaturaPayment: boolean
  /** Entrada: parcela do valor que é capital de rolagem de resgate (não é caixa novo). Decifrado. */
  investmentReturnCapital: string | null
  /** Aporte: reinvestimento fora do fluxo de caixa (evita dupla contagem com o resgate). */
  excludeFromCashFlow: boolean
}

const PAGE_SIZE = 50

export function mergeAndSortFeedItems(arrays: HistoricoFeedItem[][]): HistoricoFeedItem[] {
  const all = arrays.flat()
  return all.sort((a, b) => {
    if (b.date > a.date) return 1
    if (b.date < a.date) return -1
    // Desempate por id (comparação por code unit, a mesma do cursor em getHistoricoFeed):
    // sem ele a ordem dentro da data é a de retorno do Postgres, que não é estável entre requests
    if (a.id < b.id) return -1
    if (a.id > b.id) return 1
    return 0
  })
}

// Computa a data de exibição de um gasto fixo: dia `dueDay` do referenceMonth, preso ao
// último dia do mês (fev + dueDay 30 → 28/02, não 02/03)
export function fixedExpenseDate(referenceMonth: string, dueDay: number): string {
  const base = new Date(referenceMonth + 'T12:00:00')
  const lastDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate()
  base.setDate(Math.min(dueDay, lastDay))
  return base.toISOString().slice(0, 10)
}

// Months whose window overlaps the de..ate range (YYYY-MM-01 format)
export function referenceMonthsInRange(de: string, ate: string): string[] {
  const result: string[] = []
  const start = new Date(de.slice(0, 7) + '-01T12:00:00')
  const end = new Date(ate.slice(0, 7) + '-01T12:00:00')
  const cur = new Date(start)
  while (cur <= end) {
    result.push(cur.toISOString().slice(0, 10))
    cur.setMonth(cur.getMonth() + 1)
  }
  return result
}

export async function collectHistoricoItems(
  userId: string,
  params: HistoricoParams
): Promise<HistoricoFeedItem[]> {
  const { de, ate, tipos, categorias, contas, q } = params

  const wantsAvulsa = tipos.includes('saida_avulsa')
  const wantsParcelada = tipos.includes('saida_parcelada')
  const wantsFixa = tipos.includes('saida_fixa')
  const wantsEntrada = tipos.includes('entrada')
  const wantsInvestimento = tipos.includes('investimento')
  const wantsResgate = tipos.includes('resgate')

  const refMonths = referenceMonthsInRange(de, ate)
  // Com fixedExpenseDate preso ao mês, o mês anterior a `de` já não é alcançável; a busca
  // dele fica por ora (rede de segurança do #182) até a integração confirmar a remoção
  const fxRefMonths = [yearMonthToReferenceMonth(prevMonth(de.slice(0, 7))), ...refMonths]

  // Build WHERE clauses for each table
  const txBaseWhere = and(
    eq(transactions.userId, userId),
    between(transactions.date, de, ate),
    categorias.length > 0 ? inArray(transactions.categoryId, categorias) : undefined,
    contas.length > 0 ? inArray(transactions.accountId, contas) : undefined
  )

  const fxWhere = and(
    eq(fixedExpenses.userId, userId),
    inArray(fixedExpenses.referenceMonth, fxRefMonths),
    categorias.length > 0 ? inArray(fixedExpenses.categoryId, categorias) : undefined,
    contas.length > 0 ? inArray(fixedExpenses.accountId, contas) : undefined
  )

  const incomesWhere =
    refMonths.length > 0
      ? and(eq(incomes.userId, userId), inArray(incomes.referenceMonth, refMonths))
      : undefined

  const investWhere =
    refMonths.length > 0
      ? and(eq(investments.userId, userId), inArray(investments.referenceMonth, refMonths))
      : undefined

  const withdrawWhere = and(
    eq(investmentWithdrawals.userId, userId),
    between(investmentWithdrawals.date, de, ate)
  )

  const [dek, [txRows, fxRows, incomeRows, investRows, withdrawRows]] = await Promise.all([
    getDekForUser(userId),
    Promise.all([
      wantsAvulsa || wantsParcelada
        ? db.query.transactions.findMany({
            where: txBaseWhere,
            with: {
              category: true,
              account: true,
              installmentGroup: true,
            },
            orderBy: (t, { desc }) => [desc(t.date)],
          })
        : Promise.resolve([]),

      wantsFixa
        ? db.query.fixedExpenses.findMany({
            where: fxWhere,
            with: { category: true, account: true },
          })
        : Promise.resolve([]),

      wantsEntrada && incomesWhere
        ? db.query.incomes.findMany({ where: incomesWhere })
        : Promise.resolve([]),

      wantsInvestimento && investWhere
        ? db.query.investments.findMany({
            where: investWhere,
            with: { investmentType: true },
          })
        : Promise.resolve([]),

      wantsResgate
        ? db.query.investmentWithdrawals.findMany({
            where: withdrawWhere,
            with: { investmentType: true },
          })
        : Promise.resolve([]),
    ]),
  ])

  // Map each source to HistoricoFeedItem
  const txItems: HistoricoFeedItem[] = txRows
    .filter((t) => {
      if (t.installmentGroup !== null) return wantsParcelada
      return wantsAvulsa
    })
    .map((t) => ({
      id: t.id,
      kind: (t.installmentGroup !== null ? 'saida_parcelada' : 'saida_avulsa') as TipoKind,
      name: decryptField(t.name, dek),
      amount: decryptField(t.amount, dek),
      date: t.date,
      categoryId: t.categoryId,
      categoryName: t.category ? decryptField(t.category.name, dek) : null,
      categoryColor: t.category?.color ?? null,
      categoryBgColor: t.category?.bgColor ?? null,
      accountId: t.accountId,
      accountName: t.account ? decryptField(t.account.name, dek) : null,
      installmentNumber: t.installmentNumber ?? null,
      totalInstallments: t.totalInstallments ?? null,
      investmentTypeName: null,
      isFaturaPayment: t.faturaAccountId != null,
      investmentReturnCapital: null,
      excludeFromCashFlow: false,
    }))

  const fxItems: HistoricoFeedItem[] = fxRows.map((f) => ({
    id: f.id,
    kind: 'saida_fixa' as TipoKind,
    name: decryptField(f.name, dek),
    amount: decryptField(f.amount, dek),
    date: fixedExpenseDate(f.referenceMonth, f.dueDay),
    categoryId: f.categoryId,
    categoryName: f.category ? decryptField(f.category.name, dek) : null,
    categoryColor: f.category?.color ?? null,
    categoryBgColor: f.category?.bgColor ?? null,
    accountId: f.accountId,
    accountName: f.account ? decryptField(f.account.name, dek) : null,
    installmentNumber: null,
    totalInstallments: null,
    investmentTypeName: null,
    isFaturaPayment: false,
    investmentReturnCapital: null,
    excludeFromCashFlow: false,
  }))

  const incomeItems: HistoricoFeedItem[] = incomeRows.map((i) => ({
    id: i.id,
    kind: 'entrada' as TipoKind,
    name: decryptField(i.source, dek),
    amount: decryptField(i.amount, dek),
    date: i.referenceMonth,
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
    investmentReturnCapital: decryptOptional(i.investmentReturnCapital, dek),
    excludeFromCashFlow: false,
  }))

  const investItems: HistoricoFeedItem[] = investRows
    .filter((inv) => inv.amount !== null)
    .map((inv) => {
      const typeName = decryptField(inv.investmentType.name, dek)
      return {
        id: inv.id,
        kind: 'investimento' as TipoKind,
        name: typeName,
        amount: decryptField(inv.amount!, dek),
        date: inv.referenceMonth,
        categoryId: null,
        categoryName: null,
        categoryColor: null,
        categoryBgColor: null,
        accountId: null,
        accountName: null,
        installmentNumber: null,
        totalInstallments: null,
        investmentTypeName: typeName,
        isFaturaPayment: false,
        investmentReturnCapital: null,
        excludeFromCashFlow: inv.excludeFromCashFlow,
      }
    })

  const withdrawItems: HistoricoFeedItem[] = withdrawRows.map((w) => {
    const typeName = decryptField(w.investmentType.name, dek)
    return {
      id: w.id,
      kind: 'resgate' as TipoKind,
      name: typeName,
      amount: decryptField(w.amount, dek),
      date: w.date,
      categoryId: null,
      categoryName: null,
      categoryColor: null,
      categoryBgColor: null,
      accountId: null,
      accountName: null,
      installmentNumber: null,
      totalInstallments: null,
      investmentTypeName: typeName,
      isFaturaPayment: false,
      investmentReturnCapital: null,
      excludeFromCashFlow: false,
    }
  })

  // Filtro JS de precisão pela data de exibição, sobre os 5 tipos: o SQL de gastos fixos,
  // entradas e aportes busca por mês inteiro (refMonths/fxRefMonths), então entradas e
  // aportes — sempre datados no dia 1º — e gastos fixos — data derivada de dueDay —
  // podem cair fora de [de, ate]. q também é aplicado aqui (busca sobre texto decriptado).
  const qLower = q ? q.toLowerCase() : null
  const visible = (item: HistoricoFeedItem) =>
    item.date >= de &&
    item.date <= ate &&
    (qLower === null || item.name.toLowerCase().includes(qLower))

  return mergeAndSortFeedItems(
    [txItems, fxItems, incomeItems, investItems, withdrawItems].map((items) =>
      items.filter(visible)
    )
  )
}

// Índice do primeiro item depois do cursor na ordem (date desc, id asc). Não depende de o item
// do cursor ainda existir; sem nada depois dele devolve sorted.length (página vazia), nunca 0
export function startIndexAfterCursor(sorted: HistoricoFeedItem[], cursor: string): number {
  const [cursorDate, cursorId] = cursor.split('_')
  const idx = sorted.findIndex(
    (item) => item.date < cursorDate || (item.date === cursorDate && item.id > cursorId)
  )
  return idx === -1 ? sorted.length : idx
}

export async function getHistoricoFeed(
  userId: string,
  params: HistoricoParams
): Promise<{ items: HistoricoFeedItem[]; hasMore: boolean; nextCursor: string | null }> {
  const sorted = await collectHistoricoItems(userId, params)

  const startIdx = params.cursor ? startIndexAfterCursor(sorted, params.cursor) : 0

  const page = sorted.slice(startIdx, startIdx + PAGE_SIZE)
  const hasMore = startIdx + PAGE_SIZE < sorted.length
  const last = page.at(-1)
  const nextCursor = hasMore && last ? `${last.date}_${last.id}` : null

  return { items: page, hasMore, nextCursor }
}

export type HistoricoFeedResult = Awaited<ReturnType<typeof getHistoricoFeed>>

/**
 * Piso do recorte da exportação completa.
 *
 * collectHistoricoItems exige de/ate, e referenceMonthsInRange materializa um mês
 * por elemento num inArray — chutar '1970-01-01' geraria ~670 elementos no IN.
 *
 * Colunas de data não são cifradas (só nome, descrição e valor são), então MIN em
 * SQL é legítimo aqui.
 */
export async function getEarliestActivityDate(userId: string): Promise<string | null> {
  const [tx, inc, fx, inv, wd] = await Promise.all([
    db
      .select({ min: sql<string | null>`min(${transactions.date})` })
      .from(transactions)
      .where(eq(transactions.userId, userId)),
    db
      .select({ min: sql<string | null>`min(${incomes.referenceMonth})` })
      .from(incomes)
      .where(eq(incomes.userId, userId)),
    db
      .select({ min: sql<string | null>`min(${fixedExpenses.referenceMonth})` })
      .from(fixedExpenses)
      .where(eq(fixedExpenses.userId, userId)),
    db
      .select({ min: sql<string | null>`min(${investments.referenceMonth})` })
      .from(investments)
      .where(eq(investments.userId, userId)),
    db
      .select({ min: sql<string | null>`min(${investmentWithdrawals.date})` })
      .from(investmentWithdrawals)
      .where(eq(investmentWithdrawals.userId, userId)),
  ])

  const candidates = [tx[0]?.min, inc[0]?.min, fx[0]?.min, inv[0]?.min, wd[0]?.min].filter(
    (d): d is string => d != null
  )

  if (candidates.length === 0) return null
  return candidates.sort()[0]
}

/**
 * Teto do recorte da exportação completa.
 *
 * Simétrico ao piso, e pelo mesmo motivo: o teto não pode ser 'hoje'. Parcela
 * grava as N linhas de uma vez (createInstallment), então uma compra em 12x
 * deixa 11 transações datadas no futuro — com teto em hoje elas somem do
 * extrato enquanto a aba Parcelas continua reportando as 12. Gasto fixo,
 * entrada e aporte cadastrados em mês futuro caem no mesmo corte.
 *
 * MAX real em vez de folga fixa (addMonths(hoje, N)): não inventa horizonte que
 * um financiamento longo estoura, e não infla referenceMonthsInRange com meses
 * vazios — a mesma objeção que descartou '1970-01-01' do lado do piso.
 */
export async function getLatestActivityDate(userId: string): Promise<string | null> {
  const [tx, inc, fxCandidates, inv, wd] = await Promise.all([
    db
      .select({ max: sql<string | null>`max(${transactions.date})` })
      .from(transactions)
      .where(eq(transactions.userId, userId)),
    db
      .select({ max: sql<string | null>`max(${incomes.referenceMonth})` })
      .from(incomes)
      .where(eq(incomes.userId, userId)),
    // Candidato de gasto fixo é a DATA DE EXIBIÇÃO (referenceMonth + dueDay), não o
    // referenceMonth cru — senão o teto corta gasto fixo com vencimento ainda não
    // chegado no mês mais recente. Desde o clamp de fixedExpenseDate (#175) a data nunca
    // sai do próprio mês, então o referenceMonth mais recente já basta; o 2º é folga.
    db
      .select({
        referenceMonth: fixedExpenses.referenceMonth,
        maxDueDay: sql<number>`max(${fixedExpenses.dueDay})`,
      })
      .from(fixedExpenses)
      .where(eq(fixedExpenses.userId, userId))
      .groupBy(fixedExpenses.referenceMonth)
      .orderBy(desc(fixedExpenses.referenceMonth))
      .limit(2),
    db
      .select({ max: sql<string | null>`max(${investments.referenceMonth})` })
      .from(investments)
      .where(eq(investments.userId, userId)),
    db
      .select({ max: sql<string | null>`max(${investmentWithdrawals.date})` })
      .from(investmentWithdrawals)
      .where(eq(investmentWithdrawals.userId, userId)),
  ])

  const fx = fxCandidates
    .map((c) => fixedExpenseDate(c.referenceMonth, c.maxDueDay))
    .sort()
    .at(-1)

  const candidates = [tx[0]?.max, inc[0]?.max, fx, inv[0]?.max, wd[0]?.max].filter(
    (d): d is string => d != null
  )

  if (candidates.length === 0) return null
  return candidates.sort()[candidates.length - 1]
}
