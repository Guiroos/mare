'use server'

import { and, eq, isNotNull } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { db } from '@/lib/db'
import { transactions, userSettings } from '@/lib/db/schema'
import { requireUserId } from '@/lib/auth/require-user'
import { assertOwnsPaymentAccount } from '@/lib/auth/ownership'
import { creditModeSchema } from '@/lib/validations/settings'
import { faturaPaymentActionSchema, syncFaturaPaymentActionSchema } from '@/lib/validations/fatura'
import { dateToReferenceMonth, yearMonthToReferenceMonth } from '@/lib/utils/date'
import { toAmount } from '@/lib/utils/currency'
import { getFaturaState } from '@/lib/queries/fatura'
import { getDekForUser } from '@/lib/crypto/keys'
import { encryptField } from '@/lib/crypto/fields'
import type { ActionResult } from '@/lib/actions/types'

export async function updateCreditMode(data: unknown): Promise<ActionResult> {
  const userId = await requireUserId()
  const parsed = creditModeSchema.parse(data)

  if (parsed.creditMode === 'fatura') {
    const eligibleAccount = await db.query.paymentAccounts.findFirst({
      where: (a, { and, eq, gt }) =>
        and(eq(a.userId, userId), eq(a.type, 'credit'), gt(a.closingDay, 1)),
      columns: { id: true },
    })
    if (!eligibleAccount) {
      return {
        ok: false,
        code: 'no_eligible_credit_account',
        message:
          'Nenhum cartão de crédito com data de fechamento cadastrada. Configure um cartão antes de ativar o regime de fatura.',
      }
    }
  }

  const hasFaturaPayments = await db.query.transactions.findFirst({
    where: (t, { and }) => and(eq(t.userId, userId), isNotNull(t.faturaAccountId)),
    columns: { id: true },
  })

  if (hasFaturaPayments) {
    return {
      ok: false,
      code: 'fatura_payments_exist',
      message:
        'Não é possível alterar o regime de fatura enquanto houver pagamentos de fatura registrados. Delete os pagamentos e tente novamente.',
    }
  }

  const faturaActiveFrom =
    parsed.creditMode === 'fatura' && parsed.faturaActiveFrom
      ? yearMonthToReferenceMonth(parsed.faturaActiveFrom)
      : null

  await db
    .insert(userSettings)
    .values({
      userId,
      creditMode: parsed.creditMode,
      faturaActiveFrom,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [userSettings.userId],
      set: {
        creditMode: parsed.creditMode,
        faturaActiveFrom,
        updatedAt: new Date(),
      },
    })

  revalidatePath('/dashboard')
  revalidatePath('/panorama')
  revalidatePath('/contas')

  return { ok: true, data: undefined }
}

export async function createFaturaPayment(data: unknown): Promise<ActionResult> {
  const userId = await requireUserId()
  const parsed = faturaPaymentActionSchema.parse(data)

  await Promise.all([
    assertOwnsPaymentAccount(userId, parsed.faturaAccountId),
    assertOwnsPaymentAccount(userId, parsed.sourceAccountId),
  ])

  const [faturaAccount, sourceAccount] = await Promise.all([
    db.query.paymentAccounts.findFirst({
      where: (a, { and, eq }) => and(eq(a.id, parsed.faturaAccountId), eq(a.userId, userId)),
      columns: { id: true, type: true, closingDay: true },
    }),
    db.query.paymentAccounts.findFirst({
      where: (a, { and, eq }) => and(eq(a.id, parsed.sourceAccountId), eq(a.userId, userId)),
      columns: { id: true, type: true },
    }),
  ])

  if (!faturaAccount || faturaAccount.type !== 'credit') {
    return { ok: false, code: 'invalid_fatura_account', message: 'Conta de crédito inválida' }
  }
  if (!faturaAccount.closingDay || faturaAccount.closingDay <= 1) {
    return {
      ok: false,
      code: 'missing_closing_day',
      message: 'Conta de crédito sem data de fechamento configurada',
    }
  }
  if (!sourceAccount || sourceAccount.type === 'credit') {
    return {
      ok: false,
      code: 'invalid_source_account',
      message: 'Conta de origem deve ser débito ou pix',
    }
  }

  const settings = await db.query.userSettings.findFirst({
    where: eq(userSettings.userId, userId),
    columns: { creditMode: true, faturaActiveFrom: true },
  })

  if (!settings || settings.creditMode !== 'fatura' || !settings.faturaActiveFrom) {
    return { ok: false, code: 'fatura_not_active', message: 'Regime de fatura não está ativo' }
  }
  if (parsed.faturaCycleMonth < settings.faturaActiveFrom) {
    return {
      ok: false,
      code: 'cycle_before_activation',
      message: 'Ciclo anterior à ativação do regime de fatura',
    }
  }

  const cycleState = await getFaturaState(userId, parsed.faturaAccountId, parsed.faturaCycleMonth)
  if (!cycleState) {
    return { ok: false, code: 'cycle_not_found', message: 'Ciclo de faturamento não encontrado' }
  }

  if (parsed.date <= cycleState.cycleEnd) {
    return {
      ok: false,
      code: 'invalid_date',
      message: 'Data de pagamento deve ser posterior ao fechamento do ciclo',
    }
  }

  if (cycleState.total <= 0) {
    return { ok: false, code: 'empty_cycle', message: 'Não há fatura a pagar para este ciclo' }
  }

  const serverTotalCents = Math.round(cycleState.total * 100)
  const clientTotalCents = Math.round(toAmount(parsed.amount) * 100)
  if (serverTotalCents !== clientTotalCents) {
    return {
      ok: false,
      code: 'stale_total',
      message: 'O valor da fatura mudou. Feche e reabra o dialog para ver o valor atualizado.',
    }
  }

  const existingPayment = await db.query.transactions.findFirst({
    where: (t, { and, eq }) =>
      and(
        eq(t.userId, userId),
        eq(t.faturaAccountId, parsed.faturaAccountId),
        eq(t.faturaCycleMonth, parsed.faturaCycleMonth)
      ),
    columns: { id: true },
  })
  if (existingPayment) {
    return {
      ok: false,
      code: 'duplicate_payment',
      message: 'Já existe um pagamento registrado para este ciclo',
    }
  }

  const referenceMonth = dateToReferenceMonth(parsed.date)
  const dek = await getDekForUser(userId)
  const paymentName = `Pagamento fatura ${cycleState.account.name}`

  await db.insert(transactions).values({
    userId,
    accountId: parsed.sourceAccountId,
    faturaAccountId: parsed.faturaAccountId,
    faturaCycleMonth: parsed.faturaCycleMonth,
    categoryId: null,
    name: encryptField(paymentName, dek),
    amount: encryptField(parsed.amount.toString(), dek),
    date: parsed.date,
    referenceMonth,
  })

  revalidatePath('/dashboard')
  revalidatePath('/panorama')

  return { ok: true, data: undefined }
}

/**
 * Regrava o valor do pagamento de um ciclo com o total atual do ciclo. O invariante
 * "pagamento == total" só é checado na criação; compra lançada/editada/excluída depois
 * dele deixa o caixa com o valor antigo. Usa `getFaturaState` (mesma fronteira de ciclo
 * da criação, `fixedExpenseCycleCutoff`) e não uma soma própria.
 */
export async function syncFaturaPayment(data: unknown): Promise<ActionResult> {
  const userId = await requireUserId()
  const parsed = syncFaturaPaymentActionSchema.parse(data)
  await assertOwnsPaymentAccount(userId, parsed.faturaAccountId)

  const cycleState = await getFaturaState(userId, parsed.faturaAccountId, parsed.faturaCycleMonth)
  if (!cycleState || !cycleState.payment) {
    return {
      ok: false,
      code: 'payment_not_found',
      message: 'Não há pagamento registrado para este ciclo',
    }
  }
  if (cycleState.total <= 0) {
    return {
      ok: false,
      code: 'empty_cycle',
      message: 'O ciclo não tem mais lançamentos. Exclua o pagamento da fatura.',
    }
  }

  const dek = await getDekForUser(userId)
  await db
    .update(transactions)
    .set({ amount: encryptField(cycleState.total.toFixed(2), dek) })
    .where(
      and(
        eq(transactions.id, cycleState.payment.id),
        eq(transactions.userId, userId),
        eq(transactions.faturaAccountId, parsed.faturaAccountId)
      )
    )

  revalidatePath('/dashboard')
  revalidatePath('/panorama')

  return { ok: true, data: undefined }
}
