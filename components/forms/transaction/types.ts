export type FormType = 'avulso' | 'fixo' | 'parcelado' | 'entrada' | 'investimento' | 'resgate'
export type PrimaryType = 'saida' | 'entrada' | 'investimento' | 'resgate'
export type SaidaSubType = 'avulsa' | 'fixa' | 'parcelada'

export type CategoryGroup = {
  id: string
  name: string
  categories: { id: string; name: string }[]
}

export type Account = {
  id: string
  name: string
  type: string
}

export type InvestmentType = {
  id: string
  name: string
}

export type PreviewState = {
  primaryType: PrimaryType
  subType: SaidaSubType
  name: string
  amount: string
  categoryId: string
  categoryName: string
  accountId: string
  accountName: string
  excludeFromCashFlow: boolean
  installments: number
  destination: string
  /** Data da 1ª parcela (`YYYY-MM-DD`; vazia enquanto o campo está incompleto) */
  startDate: string
  investmentTypeId?: string
  investmentTypeName?: string
}

export type EditContext = {
  entityId: string
  primaryType: 'saida' | 'entrada'
  subType?: 'avulsa' | 'fixa'
  /** false esconde o TripPicker e limpa a viagem — entrada de resgate que não é para o caixa */
  canLinkTrip?: boolean
  initialValues: {
    name?: string
    source?: string
    amount: string
    date?: string
    dueDay?: number
    categoryId?: string
    accountId?: string
    tripId?: string | null
  }
}
