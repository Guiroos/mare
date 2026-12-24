import { calcBaseReferenceMonth, parseDate, addMonthsToYearMonth } from '@/lib/utils/date'
import { isValid } from 'date-fns'
import type { PrimaryType, SaidaSubType } from '@/components/forms/transaction/types'

export type CashFlowInput = {
  primaryType: PrimaryType
  subType: SaidaSubType
  /** Valor digitado no formulário — o total da compra quando `subType = 'parcelada'` */
  amount: number
  installments: number
  /** Destino do resgate; `''` enquanto o usuário não escolheu */
  destination: string
  excludeFromCashFlow: boolean
  /** Total aportado no tipo de investimento — base do capital de uma rolagem (`'reinvest'`) */
  typeCapital: number
  /** A conta escolhida é cartão sob regime de fatura neste mês (resolvido no servidor) */
  viaFatura: boolean
  /** Data da 1ª parcela (`YYYY-MM-DD`); vazia ou incompleta mantém "uma parcela no mês" */
  startDate?: string
  /** `closingDay` da conta escolhida — mesmo dado que `createInstallmentPurchase` lê */
  closingDay?: number | null
  /** Mês a que o saldo se refere (`YYYY-MM-01`), o mesmo que o servidor usou em `currentBalance` */
  balanceMonth?: string
}

/**
 * Quantas parcelas da compra caem no mês do saldo: 1 ou 0. A 1ª parcela é do mês de
 * `calcBaseReferenceMonth` (o mesmo helper da criação), e as demais seguem mês a mês.
 * Sem data válida ou sem mês do saldo não há como decidir — conta uma parcela.
 */
function installmentsInBalanceMonth(input: CashFlowInput): number {
  if (!input.startDate || !input.balanceMonth) return 1
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate)) return 1
  const purchase = parseDate(input.startDate)
  if (!isValid(purchase)) return 1
  const base = calcBaseReferenceMonth(purchase, input.closingDay ?? null)
  const baseYm = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}`
  const lastYm = addMonthsToYearMonth(baseYm, Math.max(input.installments, 1) - 1)
  const balanceYm = input.balanceMonth.slice(0, 7)
  return balanceYm >= baseYm && balanceYm <= lastYm ? 1 : 0
}

/**
 * Quanto o lançamento move o saldo do mês — a mesma regra de `getDashboardData`
 * (`lib/queries/dashboard.ts`), aplicada ao lançamento que ainda não foi salvo.
 * Positivo entra, negativo sai, `0` não mexe no saldo.
 */
export function cashFlowDelta(input: CashFlowInput): number {
  const amount = Number.isFinite(input.amount) ? input.amount : 0

  switch (input.primaryType) {
    case 'saida': {
      // Compra no cartão em regime de fatura: o saldo se move no pagamento da fatura
      if (input.viaFatura) return 0
      // O mês recebe uma parcela, não o total da compra — ou nenhuma, se a 1ª parcela
      // cai depois do fechamento ou o parcelamento já terminou
      if (input.subType === 'parcelada') {
        if (input.installments <= 0) return 0
        return installmentsInBalanceMonth(input) === 0 ? 0 : -(amount / input.installments)
      }
      return -amount
    }
    case 'entrada':
      return amount
    case 'investimento':
      return input.excludeFromCashFlow ? 0 : -amount
    case 'resgate': {
      // 'transfer' não cria entrada
      if (input.destination === 'transfer') return 0
      // Rolagem: a entrada conta `amount − investmentReturnCapital` em totalIncomes
      // (createWithdrawal grava min(amount, capital total) como capital)
      if (input.destination === 'reinvest') {
        return amount - Math.min(amount, input.typeCapital)
      }
      return amount
    }
  }
}
