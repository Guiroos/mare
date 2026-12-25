'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/lib/db'
import {
  transactions,
  fixedExpenses,
  installmentGroups,
  paymentAccounts,
  debtorEntries,
} from '@/lib/db/schema'
import { eq, and, asc, inArray } from 'drizzle-orm'
import { addMonths, format } from 'date-fns'
import {
  parseDate,
  dateToReferenceMonth,
  calcBaseReferenceMonth,
  calcInstallmentDate,
} from '@/lib/utils/date'
import { requireUserId } from '@/lib/auth/require-user'
import {
  assertOwnsCategory,
  assertOwnsPaymentAccount,
  assertOwnsPerson,
  assertOwnsTrip,
} from '@/lib/auth/ownership'
import {
  transactionSchema,
  updateTransactionActionSchema,
  createFixedExpenseActionSchema,
  updateFixedExpenseActionSchema,
  createInstallmentActionSchema,
  updateInstallmentGroupActionSchema,
} from '@/lib/validations/transactions'
import { referenceMonthSchema } from '@/lib/validations/utils'
import { getDekForUser } from '@/lib/crypto/keys'
import { encryptField, decryptField } from '@/lib/crypto/fields'
import { splitIntoInstallmentCents } from '@/lib/utils/installments'

export type TransactionSplit = {
  personId: string
  amount: string
}

// ─── Gasto avulso ─────────────────────────────────────────────────────────────

export type CreateTransactionInput = {
  name: string
  amount: string
  date: string
  categoryId: string
  accountId: string
  tripId?: string
  splits?: TransactionSplit[]
}

export async function createTransaction(data: CreateTransactionInput) {
  const userId = await requireUserId()
  const { splits } = transactionSchema.parse(data)

  await Promise.all([
    assertOwnsCategory(userId, data.categoryId),
    assertOwnsPaymentAccount(userId, data.accountId),
    ...(data.tripId ? [assertOwnsTrip(userId, data.tripId)] : []),
    ...(splits ?? []).map((s) => assertOwnsPerson(userId, s.personId)),
  ])

  const dek = await getDekForUser(userId)

  await db.transaction(async (tx) => {
    const [txRow] = await tx
      .insert(transactions)
      .values({
        userId,
        name: encryptField(data.name, dek),
        amount: encryptField(data.amount, dek),
        date: data.date,
        referenceMonth: dateToReferenceMonth(data.date),
        categoryId: data.categoryId,
        accountId: data.accountId,
        tripId: data.tripId ?? null,
      })
      .returning({ id: transactions.id })

    if (splits && splits.length > 0) {
      await tx.insert(debtorEntries).values(
        splits.map((s) => ({
          userId,
          personId: s.personId,
          type: 'charge' as const,
          status: 'open' as const,
          amount: encryptField(s.amount, dek),
          description: encryptField(data.name, dek),
          entryDate: data.date,
          referenceMonth: dateToReferenceMonth(data.date),
          sourceTransactionId: txRow.id,
        }))
      )
    }
  })

  revalidatePath('/dashboard')
  revalidatePath('/panorama')
  if (data.tripId) revalidatePath('/viagens')
  if (splits && splits.length > 0) revalidatePath('/devedores')
}

// ─── Gasto fixo ───────────────────────────────────────────────────────────────

export type CreateFixedExpenseInput = {
  name: string
  amount: string
  dueDay: number
  categoryId: string
  accountId: string
  referenceMonth: string
}

export async function createFixedExpense(data: CreateFixedExpenseInput) {
  const userId = await requireUserId()
  createFixedExpenseActionSchema.parse(data)

  await Promise.all([
    assertOwnsCategory(userId, data.categoryId),
    assertOwnsPaymentAccount(userId, data.accountId),
  ])

  const dek = await getDekForUser(userId)

  await db.insert(fixedExpenses).values({
    userId,
    name: encryptField(data.name, dek),
    amount: encryptField(data.amount, dek),
    dueDay: data.dueDay,
    categoryId: data.categoryId,
    accountId: data.accountId,
    referenceMonth: data.referenceMonth,
    paid: false,
  })

  revalidatePath('/dashboard')
  revalidatePath('/panorama')
}

export type UpdateFixedExpenseInput = {
  id: string
  name: string
  amount: string
  dueDay: number
  categoryId: string
  accountId: string
}

export async function updateFixedExpense(data: UpdateFixedExpenseInput) {
  const userId = await requireUserId()
  updateFixedExpenseActionSchema.parse(data)

  await Promise.all([
    assertOwnsCategory(userId, data.categoryId),
    assertOwnsPaymentAccount(userId, data.accountId),
  ])

  const dek = await getDekForUser(userId)

  await db
    .update(fixedExpenses)
    .set({
      name: encryptField(data.name, dek),
      amount: encryptField(data.amount, dek),
      dueDay: data.dueDay,
      categoryId: data.categoryId,
      accountId: data.accountId,
    })
    .where(and(eq(fixedExpenses.id, data.id), eq(fixedExpenses.userId, userId)))

  revalidatePath('/dashboard')
  revalidatePath('/panorama')
}

export async function toggleFixedExpensePaid(id: string, paid: boolean) {
  const userId = await requireUserId()

  await db
    .update(fixedExpenses)
    .set({ paid })
    .where(and(eq(fixedExpenses.id, id), eq(fixedExpenses.userId, userId)))

  revalidatePath('/dashboard')
  revalidatePath('/panorama')
  revalidatePath('/configuracao-mes')
}

export async function deleteFixedExpense(id: string) {
  const userId = await requireUserId()

  await db
    .delete(fixedExpenses)
    .where(and(eq(fixedExpenses.id, id), eq(fixedExpenses.userId, userId)))

  revalidatePath('/dashboard')
  revalidatePath('/panorama')
}

export async function copyFixedExpensesFromPrevMonth(
  referenceMonth: string,
  prevReferenceMonth: string
) {
  const userId = await requireUserId()
  referenceMonthSchema.parse(referenceMonth)
  referenceMonthSchema.parse(prevReferenceMonth)

  const prevExpenses = await db.query.fixedExpenses.findMany({
    where: and(
      eq(fixedExpenses.userId, userId),
      eq(fixedExpenses.referenceMonth, prevReferenceMonth)
    ),
  })

  if (prevExpenses.length === 0) return { copied: 0 }

  await db.transaction(async (tx) => {
    await tx
      .delete(fixedExpenses)
      .where(
        and(eq(fixedExpenses.userId, userId), eq(fixedExpenses.referenceMonth, referenceMonth))
      )

    await tx.insert(fixedExpenses).values(
      prevExpenses.map((e) => ({
        userId,
        name: e.name,
        amount: e.amount,
        dueDay: e.dueDay,
        categoryId: e.categoryId,
        accountId: e.accountId,
        referenceMonth,
        paid: false,
      }))
    )
  })

  revalidatePath('/configuracao-mes')
  revalidatePath('/dashboard')
  revalidatePath('/panorama')
  return { copied: prevExpenses.length }
}

// ─── Compra parcelada ─────────────────────────────────────────────────────────

export type CreateInstallmentInput = {
  name: string
  totalAmount: string
  totalInstallments: number
  startDate: string
  categoryId: string
  accountId: string
  tripId?: string
  splits?: TransactionSplit[]
}

export async function createInstallmentPurchase(data: CreateInstallmentInput) {
  const userId = await requireUserId()
  const { splits } = createInstallmentActionSchema.parse(data)

  const [, accountRow] = await Promise.all([
    assertOwnsCategory(userId, data.categoryId),
    assertOwnsPaymentAccount(userId, data.accountId).then(() =>
      db
        .select({ closingDay: paymentAccounts.closingDay })
        .from(paymentAccounts)
        .where(eq(paymentAccounts.id, data.accountId))
        .then((rows) => rows[0])
    ),
    ...(data.tripId ? [assertOwnsTrip(userId, data.tripId)] : []),
    ...(splits ?? []).map((s) => assertOwnsPerson(userId, s.personId)),
  ])

  const closingDay = accountRow?.closingDay ?? null
  const purchaseDate = parseDate(data.startDate)
  const baseReferenceMonth = calcBaseReferenceMonth(purchaseDate, closingDay)
  const installmentCents = splitIntoInstallmentCents(
    Math.round(parseFloat(data.totalAmount) * 100),
    data.totalInstallments
  )

  const dek = await getDekForUser(userId)

  await db.transaction(async (tx) => {
    const [group] = await tx
      .insert(installmentGroups)
      .values({
        userId,
        name: encryptField(data.name, dek),
        totalAmount: encryptField(data.totalAmount, dek),
        totalInstallments: data.totalInstallments,
        startDate: data.startDate,
        categoryId: data.categoryId,
        accountId: data.accountId,
        tripId: data.tripId ?? null,
      })
      .returning({ id: installmentGroups.id })

    const installmentRows = Array.from({ length: data.totalInstallments }, (_, i) => {
      const refMonth = addMonths(baseReferenceMonth, i)
      const date = i === 0 ? purchaseDate : calcInstallmentDate(refMonth, closingDay)
      const installmentName = `${data.name} (${i + 1}/${data.totalInstallments})`
      return {
        userId,
        name: encryptField(installmentName, dek),
        amount: encryptField((installmentCents[i] / 100).toFixed(2), dek),
        date: format(date, 'yyyy-MM-dd'),
        referenceMonth: format(refMonth, 'yyyy-MM-dd'),
        categoryId: data.categoryId,
        accountId: data.accountId,
        tripId: data.tripId ?? null,
        installmentGroupId: group.id,
        installmentNumber: i + 1,
        totalInstallments: data.totalInstallments,
      }
    })

    const txRows = await tx
      .insert(transactions)
      .values(installmentRows)
      .returning({ id: transactions.id, installmentNumber: transactions.installmentNumber })

    if (splits && splits.length > 0) {
      // Mesma regra das parcelas: centavos inteiros, a última absorve o resto
      const splitAmounts = splits.map((s) => ({
        s,
        cents: splitIntoInstallmentCents(
          Math.round(parseFloat(s.amount) * 100),
          data.totalInstallments
        ),
      }))
      const chargeRows = txRows.flatMap((txRow) => {
        const offset = (txRow.installmentNumber ?? 1) - 1
        const refMonth = addMonths(baseReferenceMonth, offset)
        const date = offset === 0 ? purchaseDate : calcInstallmentDate(refMonth, closingDay)
        const entryDate = format(date, 'yyyy-MM-dd')
        const referenceMonth = format(refMonth, 'yyyy-MM-dd')
        return splitAmounts.map(({ s, cents }) => ({
          userId,
          personId: s.personId,
          type: 'charge' as const,
          status: 'open' as const,
          amount: encryptField((cents[offset] / 100).toFixed(2), dek),
          description: encryptField(
            `${data.name} (${txRow.installmentNumber}/${data.totalInstallments})`,
            dek
          ),
          entryDate,
          referenceMonth,
          sourceTransactionId: txRow.id,
        }))
      })
      await tx.insert(debtorEntries).values(chargeRows)
    }
  })

  revalidatePath('/dashboard')
  revalidatePath('/panorama')
  if (data.tripId) revalidatePath('/viagens')
  if (splits && splits.length > 0) revalidatePath('/devedores')
}

// ─── Edição de transação avulsa ───────────────────────────────────────────────

export type UpdateTransactionInput = {
  id: string
  name: string
  amount: string
  date: string
  categoryId: string
  accountId: string
  tripId?: string
}

export async function updateTransaction(data: UpdateTransactionInput) {
  const userId = await requireUserId()
  updateTransactionActionSchema.parse(data)

  const [previousRows, dek] = await Promise.all([
    db
      .select({ name: transactions.name, date: transactions.date })
      .from(transactions)
      .where(and(eq(transactions.id, data.id), eq(transactions.userId, userId))),
    getDekForUser(userId),
    assertOwnsCategory(userId, data.categoryId),
    assertOwnsPaymentAccount(userId, data.accountId),
    ...(data.tripId ? [assertOwnsTrip(userId, data.tripId)] : []),
  ])

  const previous = previousRows[0]
  if (!previous) throw new Error('Transação não encontrada')

  // A cobrança do split é editável em /devedores/[id]: só regrava o campo cuja origem mudou,
  // comparando com o valor anterior da transação (não com a cobrança, que pode estar customizada).
  const nameChanged = decryptField(previous.name, dek) !== data.name
  const dateChanged = previous.date !== data.date

  await db.transaction(async (tx) => {
    await tx
      .update(transactions)
      .set({
        name: encryptField(data.name, dek),
        amount: encryptField(data.amount, dek),
        date: data.date,
        referenceMonth: dateToReferenceMonth(data.date),
        categoryId: data.categoryId,
        accountId: data.accountId,
        tripId: data.tripId ?? null,
      })
      .where(and(eq(transactions.id, data.id), eq(transactions.userId, userId)))

    // Cobranças do split são cópia de nome/data da transação (ver createTransaction):
    // sem isto a cobrança fica com a descrição e o mês antigos. O valor não é tocado.
    if (nameChanged || dateChanged) {
      await tx
        .update(debtorEntries)
        .set({
          ...(nameChanged ? { description: encryptField(data.name, dek) } : {}),
          ...(dateChanged
            ? { entryDate: data.date, referenceMonth: dateToReferenceMonth(data.date) }
            : {}),
          updatedAt: new Date(),
        })
        .where(
          and(eq(debtorEntries.sourceTransactionId, data.id), eq(debtorEntries.userId, userId))
        )
    }
  })

  revalidatePath('/dashboard')
  revalidatePath('/panorama')
  revalidatePath('/viagens')
  revalidatePath('/devedores')
}

// ─── Edição de compra parcelada ───────────────────────────────────────────────

export type UpdateInstallmentGroupInput = {
  id: string
  name: string
  categoryId: string
  accountId: string
  tripId?: string
  newTotalAmount?: string
}

export async function updateInstallmentGroup(data: UpdateInstallmentGroupInput) {
  const userId = await requireUserId()
  updateInstallmentGroupActionSchema.parse(data)

  // Fetch do grupo e ownership checks em paralelo para não adicionar latência
  const [rows, , accountRow] = await Promise.all([
    db
      .select({
        name: installmentGroups.name,
        totalInstallments: installmentGroups.totalInstallments,
        startDate: installmentGroups.startDate,
        accountId: installmentGroups.accountId,
      })
      .from(installmentGroups)
      .where(and(eq(installmentGroups.id, data.id), eq(installmentGroups.userId, userId))),
    assertOwnsCategory(userId, data.categoryId),
    assertOwnsPaymentAccount(userId, data.accountId).then(() =>
      db
        .select({ closingDay: paymentAccounts.closingDay })
        .from(paymentAccounts)
        .where(eq(paymentAccounts.id, data.accountId))
        .then((r) => r[0])
    ),
    ...(data.tripId ? [assertOwnsTrip(userId, data.tripId)] : []),
  ])

  const group = rows[0]
  if (!group) throw new Error('Grupo não encontrado')

  const dek = await getDekForUser(userId)

  // O calendário (referenceMonth/date) deriva do closingDay da conta: ao trocar de conta,
  // re-deriva com o closingDay novo, como a criação faria. Mesma conta mantém o calendário.
  const accountChanged = group.accountId !== data.accountId
  // A descrição da cobrança é editável pelo usuário: só regrava quando o nome do grupo mudou.
  const nameChanged = decryptField(group.name, dek) !== data.name
  const closingDay = accountRow?.closingDay ?? null
  const baseReferenceMonth = accountChanged
    ? calcBaseReferenceMonth(parseDate(group.startDate), closingDay)
    : null

  const groupUpdate: Record<string, unknown> = {
    name: encryptField(data.name, dek),
    categoryId: data.categoryId,
    accountId: data.accountId,
    tripId: data.tripId ?? null,
  }
  if (data.newTotalAmount) groupUpdate.totalAmount = encryptField(data.newTotalAmount, dek)

  await db.transaction(async (tx) => {
    await tx
      .update(installmentGroups)
      .set(groupUpdate)
      .where(and(eq(installmentGroups.id, data.id), eq(installmentGroups.userId, userId)))

    const childTransactions = await tx
      .select({ id: transactions.id, installmentNumber: transactions.installmentNumber })
      .from(transactions)
      .where(and(eq(transactions.installmentGroupId, data.id), eq(transactions.userId, userId)))
      .orderBy(asc(transactions.installmentNumber))

    // Recalculate amounts for all installments, last one absorbs rounding
    const amountUpdates: Record<string, string> = {}
    if (data.newTotalAmount) {
      const cents = splitIntoInstallmentCents(
        Math.round(parseFloat(data.newTotalAmount) * 100),
        childTransactions.length
      )
      childTransactions.forEach((t, i) => {
        amountUpdates[t.id] = (cents[i] / 100).toFixed(2)
      })
    }

    await Promise.all(
      childTransactions.map((t) => {
        const offset = (t.installmentNumber ?? 1) - 1
        const schedule: { referenceMonth?: string; date?: string } = baseReferenceMonth
          ? (() => {
              const refMonth = addMonths(baseReferenceMonth, offset)
              const date =
                offset === 0
                  ? parseDate(group.startDate)
                  : calcInstallmentDate(refMonth, closingDay)
              return {
                referenceMonth: format(refMonth, 'yyyy-MM-dd'),
                date: format(date, 'yyyy-MM-dd'),
              }
            })()
          : {}
        const installmentName = `${data.name} (${t.installmentNumber}/${group.totalInstallments})`
        return Promise.all([
          tx
            .update(transactions)
            .set({
              name: encryptField(installmentName, dek),
              categoryId: data.categoryId,
              accountId: data.accountId,
              tripId: data.tripId ?? null,
              ...schedule,
              ...(amountUpdates[t.id] ? { amount: encryptField(amountUpdates[t.id], dek) } : {}),
            })
            .where(and(eq(transactions.id, t.id), eq(transactions.userId, userId))),
          // Cobranças do split desta parcela: mesmo nome e, se a conta mudou, mesmo calendário.
          // O valor de cada cobrança não é tocado (decisão de produto, fora da #153).
          nameChanged || (schedule.date && schedule.referenceMonth)
            ? tx
                .update(debtorEntries)
                .set({
                  ...(nameChanged ? { description: encryptField(installmentName, dek) } : {}),
                  ...(schedule.date && schedule.referenceMonth
                    ? { entryDate: schedule.date, referenceMonth: schedule.referenceMonth }
                    : {}),
                  updatedAt: new Date(),
                })
                .where(
                  and(eq(debtorEntries.sourceTransactionId, t.id), eq(debtorEntries.userId, userId))
                )
            : Promise.resolve(),
        ])
      })
    )
  })

  revalidatePath('/dashboard')
  revalidatePath('/panorama')
  revalidatePath('/parcelas')
  revalidatePath('/viagens')
  revalidatePath('/devedores')
}

export async function deleteInstallmentGroup(id: string) {
  const userId = await requireUserId()

  // Transações são deletadas antes do grupo na mesma transação atômica.
  // O FK installmentGroupId tem onDelete: 'set null' no schema, mas a semântica
  // de produto é excluir a compra inteira — grupo + parcelas.
  await db.transaction(async (tx) => {
    const txIds = await tx
      .select({ id: transactions.id })
      .from(transactions)
      .where(and(eq(transactions.installmentGroupId, id), eq(transactions.userId, userId)))

    if (txIds.length > 0) {
      await tx.delete(debtorEntries).where(
        inArray(
          debtorEntries.sourceTransactionId,
          txIds.map((r) => r.id)
        )
      )
    }

    await tx
      .delete(transactions)
      .where(and(eq(transactions.installmentGroupId, id), eq(transactions.userId, userId)))

    await tx
      .delete(installmentGroups)
      .where(and(eq(installmentGroups.id, id), eq(installmentGroups.userId, userId)))
  })

  revalidatePath('/parcelas')
  revalidatePath('/dashboard')
  revalidatePath('/panorama')
  revalidatePath('/devedores')
  revalidatePath('/viagens')
}

// ─── Exclusão de transação avulsa ─────────────────────────────────────────────

export async function deleteTransaction(id: string) {
  const userId = await requireUserId()

  await db.transaction(async (tx) => {
    await tx
      .delete(debtorEntries)
      .where(and(eq(debtorEntries.sourceTransactionId, id), eq(debtorEntries.userId, userId)))
    await tx
      .delete(transactions)
      .where(and(eq(transactions.id, id), eq(transactions.userId, userId)))
  })

  revalidatePath('/dashboard')
  revalidatePath('/panorama')
  revalidatePath('/devedores')
  revalidatePath('/viagens')
}
