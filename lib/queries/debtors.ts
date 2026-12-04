import { db } from '@/lib/db'
import {
  people,
  debtorEntries,
  transactions,
  categories,
  paymentAccounts,
  users,
} from '@/lib/db/schema'
import { eq, and, desc, asc, gte, inArray, or, isNull } from 'drizzle-orm'
import { toAmount } from '@/lib/utils/currency'
import { getDekForUser } from '@/lib/crypto/keys'
import { decryptField, decryptOptional } from '@/lib/crypto/fields'
import { getUserPixKey } from '@/lib/queries/settings'
import { nextMonth } from '@/lib/utils/date'

export type PersonWithBalance = {
  id: string
  name: string
  email: string | null
  phone: string | null
  notes: string | null
  archived: boolean
  balance: number
  lastMovement: string | null
}

/**
 * includeArchived só é usado pela exportação completa, cujo contrato é "a conta
 * inteira" — e toda pessoa arquivada tem lançamentos por construção
 * (deletePersonIfEmpty só apaga quem não tem histórico), então omiti-la aqui
 * fazia a aba de saldos discordar da aba de lançamentos no mesmo arquivo.
 * A tela /devedores e /api/export/devedores ficam no default.
 */
export async function getPeopleWithBalances(
  userId: string,
  { includeArchived = false }: { includeArchived?: boolean } = {}
): Promise<PersonWithBalance[]> {
  const [personRows, entryRows, dek] = await Promise.all([
    db
      .select({
        id: people.id,
        name: people.name,
        email: people.email,
        phone: people.phone,
        notes: people.notes,
        archived: people.archived,
      })
      .from(people)
      .where(
        includeArchived
          ? eq(people.userId, userId)
          : and(eq(people.userId, userId), eq(people.archived, false))
      ),
    db
      .select({
        personId: debtorEntries.personId,
        type: debtorEntries.type,
        amount: debtorEntries.amount,
        entryDate: debtorEntries.entryDate,
      })
      .from(debtorEntries)
      .where(eq(debtorEntries.userId, userId)),
    getDekForUser(userId),
  ])

  const centsMap: Record<string, number> = {}
  const lastMovementMap: Record<string, string | null> = {}

  for (const e of entryRows) {
    const amount = toAmount(decryptField(e.amount, dek))
    centsMap[e.personId] =
      (centsMap[e.personId] ?? 0) + sumSignedDebtCents([{ type: e.type, amount }])
    if (!lastMovementMap[e.personId] || e.entryDate > lastMovementMap[e.personId]!) {
      lastMovementMap[e.personId] = e.entryDate
    }
  }

  const result = personRows.map((r) => ({
    id: r.id,
    name: decryptField(r.name, dek),
    email: decryptOptional(r.email, dek),
    phone: decryptOptional(r.phone, dek),
    notes: decryptOptional(r.notes, dek),
    archived: r.archived,
    balance: (centsMap[r.id] ?? 0) / 100,
    lastMovement: lastMovementMap[r.id] ?? null,
  }))

  result.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  return result
}

export type ActivePerson = { id: string; name: string }

export async function getActivePeople(userId: string): Promise<ActivePerson[]> {
  const [rows, dek] = await Promise.all([
    db
      .select({ id: people.id, name: people.name })
      .from(people)
      .where(and(eq(people.userId, userId), eq(people.archived, false))),
    getDekForUser(userId),
  ])

  return rows
    .map((r) => ({ id: r.id, name: decryptField(r.name, dek) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

export type DebtEntryDetail = {
  id: string
  type: 'charge' | 'payment' | 'adjustment'
  amount: number
  description: string
  referenceMonth: string
  entryDate: string
  notes: string | null
  incomeId: string | null
  status: string | null
  settledByPaymentId: string | null
  settledCharges: Array<{ id: string; description: string; amount: number }>
  sourceTransaction: {
    id: string
    name: string
    amount: number
    date: string
  } | null
}

export type BalanceEvolutionPoint = {
  month: string
  balance: number
}

type BalanceEvolutionEntry = {
  type: 'charge' | 'payment' | 'adjustment'
  amount: number
  entryDate: string
}

/** Ajuste de conciliação zerado: vínculo para recalcular (updateDebtEntry), não lançamento. */
export function isZeroAdjustment(entry: { type: string; amount: number }): boolean {
  return entry.type === 'adjustment' && entry.amount === 0
}

/**
 * Sinal do lançamento no saldo (balance > 0 = a pessoa deve a você): pagamento
 * abate, cobrança e ajuste somam — o ajuste já vem com sinal próprio. Fonte
 * única da regra para a lista, o detalhe, o gráfico e o export de devedores.
 */
export function signedDebtAmount(entry: { type: string; amount: number }): number {
  return entry.type === 'payment' ? -entry.amount : entry.amount
}

/**
 * Soma lançamentos com sinal em centavos inteiros: em float, 19,90 + 29,90 + 9,90
 * − 59,70 sai como -7.1e-15 e `balance === 0` falha ("Quitado", exclusão, export).
 */
export function sumSignedDebtCents(entries: Array<{ type: string; amount: number }>): number {
  return entries.reduce((sum, e) => sum + Math.round(signedDebtAmount(e) * 100), 0)
}

/**
 * Agrega por mês e só então acumula — um ponto por mês, do primeiro ao último
 * com lançamento. Mês sem movimento repete o saldo anterior: sem ele, o gráfico
 * liga os pontos vizinhos e sugere uma quitação gradual que não aconteceu.
 * Soma em centavos inteiros: em float, um saldo zerado pode sair como -2.7e-17
 * e virar "-R$ 0,00" no tooltip.
 */
export function buildBalanceEvolution(entries: BalanceEvolutionEntry[]): BalanceEvolutionPoint[] {
  if (entries.length === 0) return []

  const centsByMonth = new Map<string, number>()
  for (const e of entries) {
    const month = e.entryDate.slice(0, 7)
    centsByMonth.set(month, (centsByMonth.get(month) ?? 0) + sumSignedDebtCents([e]))
  }

  const months = Array.from(centsByMonth.keys()).sort()
  const lastMonth = months[months.length - 1]

  const points: BalanceEvolutionPoint[] = []
  let cumulativeCents = 0
  for (let month = months[0]; month <= lastMonth; month = nextMonth(month)) {
    cumulativeCents += centsByMonth.get(month) ?? 0
    points.push({ month, balance: cumulativeCents / 100 })
  }
  return points
}

export type PersonDebtDetails = {
  person: {
    id: string
    name: string
    email: string | null
    phone: string | null
    notes: string | null
    archived: boolean
    shareToken: string | null
  }
  summary: {
    balance: number
    totalCharged: number
    totalPaid: number
    lastMovement: string | null
    chargeCount: number
    paymentCount: number
  }
  balanceEvolution: BalanceEvolutionPoint[]
  entries: DebtEntryDetail[]
} | null

export async function getPersonDebtDetails(
  userId: string,
  personId: string
): Promise<PersonDebtDetails> {
  const [person, rawEntries, dek] = await Promise.all([
    db.query.people.findFirst({
      where: and(eq(people.userId, userId), eq(people.id, personId)),
    }),
    db
      .select({
        id: debtorEntries.id,
        type: debtorEntries.type,
        amount: debtorEntries.amount,
        description: debtorEntries.description,
        referenceMonth: debtorEntries.referenceMonth,
        entryDate: debtorEntries.entryDate,
        notes: debtorEntries.notes,
        incomeId: debtorEntries.incomeId,
        status: debtorEntries.status,
        settledByPaymentId: debtorEntries.settledByPaymentId,
        sourceTransactionId: debtorEntries.sourceTransactionId,
        sourceTxName: transactions.name,
        sourceTxAmount: transactions.amount,
        sourceTxDate: transactions.date,
      })
      .from(debtorEntries)
      .leftJoin(transactions, eq(debtorEntries.sourceTransactionId, transactions.id))
      .where(and(eq(debtorEntries.userId, userId), eq(debtorEntries.personId, personId)))
      .orderBy(asc(debtorEntries.entryDate), asc(debtorEntries.createdAt)),
    getDekForUser(userId),
  ])

  if (!person) return null

  // Second query: fetch settled charges grouped by the payment that settled them.
  // Only runs if there are payment entries to look up.
  const paymentIds = rawEntries.filter((e) => e.type === 'payment').map((e) => e.id)

  const settledChargesMap: Record<
    string,
    Array<{ id: string; description: string; amount: number }>
  > = {}

  if (paymentIds.length > 0) {
    const settled = await db
      .select({
        settledByPaymentId: debtorEntries.settledByPaymentId,
        id: debtorEntries.id,
        description: debtorEntries.description,
        amount: debtorEntries.amount,
      })
      .from(debtorEntries)
      .where(
        and(
          inArray(debtorEntries.settledByPaymentId, paymentIds),
          eq(debtorEntries.userId, userId),
          eq(debtorEntries.type, 'charge')
        )
      )

    for (const row of settled) {
      const pid = row.settledByPaymentId!
      if (!settledChargesMap[pid]) settledChargesMap[pid] = []
      settledChargesMap[pid].push({
        id: row.id,
        description: decryptField(row.description, dek),
        amount: toAmount(decryptField(row.amount, dek)),
      })
    }
  }

  const entries = rawEntries.map((e) => ({
    id: e.id,
    type: e.type as 'charge' | 'payment' | 'adjustment',
    amount: toAmount(decryptField(e.amount, dek)),
    description: decryptField(e.description, dek),
    referenceMonth: e.referenceMonth,
    entryDate: e.entryDate,
    notes: decryptOptional(e.notes, dek),
    incomeId: e.incomeId,
    status: e.status,
    settledByPaymentId: e.settledByPaymentId,
    settledCharges: settledChargesMap[e.id] ?? [],
    sourceTransaction: e.sourceTransactionId
      ? {
          id: e.sourceTransactionId,
          name: decryptField(e.sourceTxName!, dek),
          amount: toAmount(decryptField(e.sourceTxAmount!, dek)),
          date: e.sourceTxDate!,
        }
      : null,
  }))

  let totalChargedCents = 0
  let totalPaidCents = 0
  let chargeCount = 0
  let paymentCount = 0
  let lastMovement: string | null = null

  for (const e of entries) {
    if (e.type === 'payment') {
      totalPaidCents += Math.round(e.amount * 100)
      paymentCount++
    } else if (e.type === 'charge') {
      totalChargedCents += Math.round(e.amount * 100)
      chargeCount++
    }
    // 'adjustment' só mexe no saldo: NÃO é cobrança — não pode contaminar
    // totalCharged/chargeCount.
    if (!lastMovement || e.entryDate > lastMovement) lastMovement = e.entryDate
  }

  const balanceEvolution = buildBalanceEvolution(entries)

  // entries returned desc for display
  // Ajuste de conciliação zerado é só o vínculo para recalcular (updateDebtEntry): não exibir.
  const entriesDesc = [...entries].reverse().filter((e) => !isZeroAdjustment(e))

  return {
    person: {
      id: person.id,
      name: decryptField(person.name, dek),
      email: decryptOptional(person.email, dek),
      phone: decryptOptional(person.phone, dek),
      notes: decryptOptional(person.notes, dek),
      archived: person.archived,
      shareToken: decryptOptional(person.shareToken, dek),
    },
    summary: {
      balance: sumSignedDebtCents(entries) / 100,
      totalCharged: totalChargedCents / 100,
      totalPaid: totalPaidCents / 100,
      lastMovement,
      chargeCount,
      paymentCount,
    },
    balanceEvolution,
    entries: entriesDesc,
  }
}

export type TransactionForDebtLink = {
  id: string
  name: string
  amount: number
  date: string
  categoryName: string
  accountName: string
}

export async function getTransactionsForDebtLink(
  userId: string
): Promise<TransactionForDebtLink[]> {
  const cutoff = new Date()
  cutoff.setMonth(cutoff.getMonth() - 6)
  const cutoffStr = cutoff.toISOString().slice(0, 10)

  const [rows, dek] = await Promise.all([
    db
      .select({
        id: transactions.id,
        name: transactions.name,
        amount: transactions.amount,
        date: transactions.date,
        categoryName: categories.name,
        accountName: paymentAccounts.name,
      })
      .from(transactions)
      .innerJoin(categories, eq(transactions.categoryId, categories.id))
      .innerJoin(paymentAccounts, eq(transactions.accountId, paymentAccounts.id))
      .where(and(eq(transactions.userId, userId), gte(transactions.date, cutoffStr)))
      .orderBy(desc(transactions.date)),
    getDekForUser(userId),
  ])

  return rows.map((r) => ({
    id: r.id,
    name: decryptField(r.name, dek),
    amount: toAmount(decryptField(r.amount, dek)),
    date: r.date,
    categoryName: decryptField(r.categoryName, dek),
    accountName: decryptField(r.accountName, dek),
  }))
}

export type OpenChargeForLinking = {
  id: string
  description: string
  amount: number
  entryDate: string
}

export async function getOpenChargesForPerson(
  userId: string,
  personId: string
): Promise<OpenChargeForLinking[]> {
  const [rows, dek] = await Promise.all([
    db
      .select({
        id: debtorEntries.id,
        description: debtorEntries.description,
        amount: debtorEntries.amount,
        entryDate: debtorEntries.entryDate,
      })
      .from(debtorEntries)
      .where(
        and(
          eq(debtorEntries.userId, userId),
          eq(debtorEntries.personId, personId),
          eq(debtorEntries.type, 'charge'),
          or(eq(debtorEntries.status, 'open'), isNull(debtorEntries.status))
        )
      )
      .orderBy(asc(debtorEntries.entryDate)),
    getDekForUser(userId),
  ])

  return rows.map((r) => ({
    id: r.id,
    description: decryptField(r.description, dek),
    amount: toAmount(decryptField(r.amount, dek)),
    entryDate: r.entryDate,
  }))
}

export async function getOpenChargesForPeople(
  userId: string,
  personIds: string[]
): Promise<Record<string, OpenChargeForLinking[]>> {
  if (personIds.length === 0) return {}

  const [rows, dek] = await Promise.all([
    db
      .select({
        id: debtorEntries.id,
        personId: debtorEntries.personId,
        description: debtorEntries.description,
        amount: debtorEntries.amount,
        entryDate: debtorEntries.entryDate,
      })
      .from(debtorEntries)
      .where(
        and(
          eq(debtorEntries.userId, userId),
          inArray(debtorEntries.personId, personIds),
          eq(debtorEntries.type, 'charge'),
          or(eq(debtorEntries.status, 'open'), isNull(debtorEntries.status))
        )
      )
      .orderBy(asc(debtorEntries.entryDate)),
    getDekForUser(userId),
  ])

  const result: Record<string, OpenChargeForLinking[]> = {}
  for (const row of rows) {
    if (!result[row.personId]) result[row.personId] = []
    result[row.personId].push({
      id: row.id,
      description: decryptField(row.description, dek),
      amount: toAmount(decryptField(row.amount, dek)),
      entryDate: row.entryDate,
    })
  }
  return result
}

export type SharedDebtStatement = {
  ownerName: string | null
  personName: string
  charges: OpenChargeForLinking[]
  /** Saldo real (cobranças − pagamentos ± ajustes), o mesmo de `getPersonDebtDetails`. */
  balance: number
  pixKey: string | null
}

/**
 * Public debt statement, resolved from the share token hash.
 * The userId used downstream always comes from the row found here, never from a URL param.
 *
 * `archived: false` no where é defesa em profundidade: `archivePerson` já zera o
 * hash, mas o filtro também cobre quem foi arquivado antes dessa regra existir.
 */
export async function getSharedDebtStatement(
  tokenHash: string
): Promise<SharedDebtStatement | null> {
  const rows = await db
    .select({
      personId: people.id,
      userId: people.userId,
      personName: people.name,
      ownerName: users.name,
    })
    .from(people)
    .innerJoin(users, eq(people.userId, users.id))
    .where(and(eq(people.shareTokenHash, tokenHash), eq(people.archived, false)))
    .limit(1)

  const row = rows[0]
  if (!row) return null

  const [charges, entryRows, pixKey, dek] = await Promise.all([
    getOpenChargesForPerson(row.userId, row.personId),
    db
      .select({ type: debtorEntries.type, amount: debtorEntries.amount })
      .from(debtorEntries)
      .where(and(eq(debtorEntries.userId, row.userId), eq(debtorEntries.personId, row.personId))),
    getUserPixKey(row.userId),
    getDekForUser(row.userId),
  ])

  // O total do link é o saldo (signedDebtAmount), não a soma das cobranças
  // abertas: pagamento sem vínculo e conciliação desligada deixam as duas
  // definições divergirem (#200).
  const balanceCents = sumSignedDebtCents(
    entryRows.map((e) => ({ type: e.type, amount: toAmount(decryptField(e.amount, dek)) }))
  )

  return {
    ownerName: row.ownerName,
    personName: decryptField(row.personName, dek),
    charges,
    balance: balanceCents / 100,
    pixKey,
  }
}

export type DebtorEntryExportRow = {
  personName: string
  type: 'charge' | 'payment' | 'adjustment'
  amount: number
  description: string
  referenceMonth: string
  entryDate: string
  status: string | null
  notes: string | null
}

export async function getAllDebtorEntries(userId: string): Promise<DebtorEntryExportRow[]> {
  const [personRows, entryRows, dek] = await Promise.all([
    db.select({ id: people.id, name: people.name }).from(people).where(eq(people.userId, userId)),
    db
      .select({
        personId: debtorEntries.personId,
        type: debtorEntries.type,
        amount: debtorEntries.amount,
        description: debtorEntries.description,
        referenceMonth: debtorEntries.referenceMonth,
        entryDate: debtorEntries.entryDate,
        status: debtorEntries.status,
        notes: debtorEntries.notes,
      })
      .from(debtorEntries)
      .where(eq(debtorEntries.userId, userId)),
    getDekForUser(userId),
  ])

  const nameById = new Map(personRows.map((p) => [p.id, decryptField(p.name, dek)]))

  const rows = entryRows.map((e) => ({
    personName: nameById.get(e.personId) ?? '',
    type: e.type as 'charge' | 'payment' | 'adjustment',
    amount: toAmount(decryptField(e.amount, dek)),
    description: decryptField(e.description, dek),
    referenceMonth: e.referenceMonth,
    entryDate: e.entryDate,
    status: e.status,
    notes: decryptOptional(e.notes, dek),
  }))

  // Ordenação em JS: as colunas são ciphertext, ORDER BY no SQL ordenaria lixo.
  const visible = rows.filter((e) => !isZeroAdjustment(e))
  visible.sort((a, b) => {
    const byName = a.personName.localeCompare(b.personName, 'pt-BR')
    if (byName !== 0) return byName
    return b.entryDate.localeCompare(a.entryDate)
  })

  return visible
}
