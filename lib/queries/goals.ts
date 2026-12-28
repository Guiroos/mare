import { db } from '@/lib/db'
import { goals, investmentTypes, investments, investmentWithdrawals } from '@/lib/db/schema'
import { eq, and, inArray } from 'drizzle-orm'
import { currentYearMonth } from '@/lib/utils/date'
import { projectGoalCompletion } from '@/lib/utils/goal-projection'
import { toAmount } from '@/lib/utils/currency'
import { goalProgress } from '@/lib/utils/goal-progress'
import { getDekForUser } from '@/lib/crypto/keys'
import { decryptField, decryptOptional } from '@/lib/crypto/fields'

export type GoalWithProgress = {
  id: string
  name: string
  targetAmount: number
  targetDate: string | null
  investmentTypeId: string | null
  investmentTypeName: string | null
  currentBalance: number
  progress: number
  isComplete: boolean
  projectedCompletionYearMonth: string | null
  contributions: Array<{
    id: string
    amount: number
    referenceMonth: string
    source: string
  }>
}

export async function getGoalsWithProgress(userId: string): Promise<GoalWithProgress[]> {
  const dek = await getDekForUser(userId)

  const allGoals = await db.query.goals.findMany({
    where: eq(goals.userId, userId),
    with: {
      investmentType: true,
      contributions: {
        orderBy: (c, { desc }) => [desc(c.referenceMonth)],
      },
    },
  })

  if (allGoals.length === 0) return []

  // Bulk-fetch investment data for all goals that reference an investmentType
  const investmentTypeIds = allGoals
    .map((g) => g.investmentTypeId)
    .filter((id): id is string => id !== null)

  const [bulkInvestments, bulkWithdrawals] =
    investmentTypeIds.length > 0
      ? await Promise.all([
          db.query.investments.findMany({
            where: and(
              eq(investments.userId, userId),
              inArray(investments.investmentTypeId, investmentTypeIds)
            ),
          }),
          db.query.investmentWithdrawals.findMany({
            where: and(
              eq(investmentWithdrawals.userId, userId),
              inArray(investmentWithdrawals.investmentTypeId, investmentTypeIds)
            ),
          }),
        ])
      : [[], []]

  // Build per-type totals in JS after decryption
  const amountsByType = new Map<string, { totalAmount: number; totalYield: number }>()
  for (const inv of bulkInvestments) {
    const prev = amountsByType.get(inv.investmentTypeId) ?? { totalAmount: 0, totalYield: 0 }
    amountsByType.set(inv.investmentTypeId, {
      totalAmount: prev.totalAmount + toAmount(decryptOptional(inv.amount, dek)),
      totalYield: prev.totalYield + toAmount(decryptOptional(inv.yieldAmount, dek)),
    })
  }

  const withdrawnByType = new Map<string, number>()
  for (const wd of bulkWithdrawals) {
    const prev = withdrawnByType.get(wd.investmentTypeId) ?? 0
    withdrawnByType.set(
      wd.investmentTypeId,
      prev + toAmount(decryptField(wd.amount, dek)) + toAmount(decryptOptional(wd.taxAmount, dek))
    )
  }

  const entriesByType = new Map<string, Array<{ referenceMonth: string; amount: number }>>()
  for (const inv of bulkInvestments) {
    const list = entriesByType.get(inv.investmentTypeId) ?? []
    list.push({
      referenceMonth: inv.referenceMonth,
      amount:
        toAmount(decryptOptional(inv.amount, dek)) +
        toAmount(decryptOptional(inv.yieldAmount, dek)),
    })
    entriesByType.set(inv.investmentTypeId, list)
  }
  const thisMonth = currentYearMonth()

  return allGoals
    .map((goal) => {
      const targetAmount = toAmount(decryptField(goal.targetAmount, dek))
      let currentBalance = 0
      let recentEntries: Array<{ referenceMonth: string; amount: number }> = []

      if (goal.investmentTypeId) {
        const s = amountsByType.get(goal.investmentTypeId) ?? { totalAmount: 0, totalYield: 0 }
        const totalWithdrawn = withdrawnByType.get(goal.investmentTypeId) ?? 0
        currentBalance = s.totalAmount + s.totalYield - totalWithdrawn
        recentEntries = entriesByType.get(goal.investmentTypeId) ?? []
      } else {
        // contributions are already fetched — compute in JS, no extra queries
        currentBalance = goal.contributions.reduce(
          (sum, c) => sum + toAmount(decryptField(c.amount, dek)),
          0
        )
        recentEntries = goal.contributions.map((c) => ({
          referenceMonth: c.referenceMonth,
          amount: toAmount(decryptField(c.amount, dek)),
        }))
      }

      const { progress, remaining, isComplete } = goalProgress(currentBalance, targetAmount)

      const projectedCompletionYearMonth = projectGoalCompletion(
        remaining,
        recentEntries,
        thisMonth
      )

      return {
        id: goal.id,
        name: decryptField(goal.name, dek),
        targetAmount,
        targetDate: goal.targetDate,
        investmentTypeId: goal.investmentTypeId,
        investmentTypeName: goal.investmentType
          ? decryptField(goal.investmentType.name, dek)
          : null,
        currentBalance,
        progress,
        isComplete,
        projectedCompletionYearMonth,
        contributions: goal.contributions.map((c) => ({
          id: c.id,
          amount: toAmount(decryptField(c.amount, dek)),
          referenceMonth: c.referenceMonth,
          source: c.source,
        })),
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

export async function getInvestmentTypesForGoals(userId: string) {
  const dek = await getDekForUser(userId)
  const rows = await db.query.investmentTypes.findMany({
    where: eq(investmentTypes.userId, userId),
  })
  return rows
    .map((r) => ({ ...r, name: decryptField(r.name, dek) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}
