import { useId } from 'react'
import { CurrencyInput } from '@/components/ui/currency-input'
import { Chip } from '@/components/ui/chip'
import { Separator } from '@/components/ui/separator'
import { cn } from '@/lib/utils/cn'
import type { FormType, PrimaryType, SaidaSubType } from './types'

const SAIDA_SUBTYPES: { value: SaidaSubType; label: string }[] = [
  { value: 'avulsa', label: 'Avulsa' },
  { value: 'fixa', label: 'Fixa' },
  { value: 'parcelada', label: 'Parcelada' },
]

const heroCard: Record<PrimaryType, string> = {
  saida: 'bg-negative-subtle',
  entrada: 'bg-positive-subtle',
  investimento: 'bg-accent-subtle',
  resgate: 'bg-positive-subtle',
}

const heroLabel: Record<PrimaryType, string> = {
  saida: 'text-negative-text',
  entrada: 'text-positive-text',
  investimento: 'text-accent-text',
  resgate: 'text-positive-text',
}

const heroInput: Record<PrimaryType, string> = {
  saida: 'text-negative-text placeholder:text-negative-text placeholder:opacity-50',
  entrada: 'text-positive-text placeholder:text-positive-text placeholder:opacity-50',
  investimento: 'text-accent-text placeholder:text-accent-text placeholder:opacity-50',
  resgate: 'text-positive-text placeholder:text-positive-text placeholder:opacity-50',
}

const primaryTypeLabel: Record<PrimaryType, string> = {
  saida: 'Saída',
  entrada: 'Entrada',
  investimento: 'Investimento',
  resgate: 'Resgate',
}

type Props = {
  primaryType: PrimaryType
  resolvedType: FormType
  subType: SaidaSubType
  onSubTypeChange: (v: SaidaSubType) => void
  onValueChange: (cents: number) => void
  errors: Record<string, string>
  defaultAmount?: string
  defaultYield?: string
  lockSubType?: boolean
}

export function HeroAmountCard({
  primaryType,
  resolvedType,
  subType,
  onSubTypeChange,
  onValueChange,
  errors,
  defaultAmount,
  defaultYield,
  lockSubType = false,
}: Props) {
  const amountErrorId = useId()
  const yieldErrorId = useId()
  const amountError = errors.amount ?? errors.totalAmount

  if (primaryType === 'investimento') {
    return (
      <div className={cn('rounded-lg p-4', heroCard.investimento)}>
        <p className={cn('text-label font-semibold', heroLabel.investimento)}>Investimento</p>
        <div className="mt-1">
          <p className={cn('text-caption opacity-60', heroLabel.investimento)}>Aporte</p>
          <div className="flex items-baseline gap-2">
            <span className={cn('text-h3', heroLabel.investimento)}>R$</span>
            <CurrencyInput
              currency={false}
              name="amount"
              defaultValue={defaultAmount}
              error={!!errors.amount}
              aria-invalid={!!errors.amount}
              aria-describedby={errors.amount ? amountErrorId : undefined}
              autoFocus
              onValueChange={onValueChange}
              preserveExplicitZero
              className={cn(
                'h-14 border-0 bg-transparent text-display tabular-nums shadow-none',
                heroLabel.investimento
              )}
            />
          </div>
          <AmountError id={amountErrorId} message={errors.amount} />
        </div>
        <Separator className="my-3" />
        <div>
          <p className={cn('text-caption opacity-60', heroLabel.investimento)}>
            Rendimento líquido
          </p>
          <div className="flex items-baseline gap-2">
            <span className={cn('text-body opacity-70', heroLabel.investimento)}>R$</span>
            <CurrencyInput
              currency={false}
              name="yieldAmount"
              defaultValue={defaultYield}
              error={!!errors.yieldAmount}
              aria-invalid={!!errors.yieldAmount}
              aria-describedby={errors.yieldAmount ? yieldErrorId : undefined}
              preserveExplicitZero
              className={cn(
                'h-11 border-0 bg-transparent text-h2 tabular-nums shadow-none',
                heroLabel.investimento
              )}
            />
          </div>
          <AmountError id={yieldErrorId} message={errors.yieldAmount} />
        </div>
      </div>
    )
  }

  return (
    <div className={cn('space-y-1 rounded-lg p-4', heroCard[primaryType])}>
      <p className={cn('text-label font-semibold', heroLabel[primaryType])}>
        {primaryTypeLabel[primaryType]}
      </p>
      <div className="flex items-baseline gap-2">
        <span className={cn('text-h3', heroLabel[primaryType])}>R$</span>
        <CurrencyInput
          currency={false}
          name={resolvedType === 'parcelado' ? 'totalAmount' : 'amount'}
          defaultValue={defaultAmount}
          error={!!amountError}
          aria-invalid={!!amountError}
          aria-describedby={amountError ? amountErrorId : undefined}
          required
          autoFocus
          onValueChange={onValueChange}
          className={cn(
            'h-14 border-0 bg-transparent text-display tabular-nums shadow-none',
            heroInput[primaryType]
          )}
        />
      </div>
      <AmountError id={amountErrorId} message={amountError} />
      {primaryType === 'saida' && !lockSubType && (
        <div className="flex gap-1 pt-1">
          {SAIDA_SUBTYPES.map((st) => (
            <Chip
              key={st.value}
              active={subType === st.value}
              onClick={() => onSubTypeChange(st.value)}
              className={cn(
                'px-2 py-0.5 text-caption',
                subType === st.value
                  ? 'border-negative bg-bg-surface text-negative-text'
                  : 'border-transparent bg-transparent text-negative-text opacity-60'
              )}
            >
              {st.label}
            </Chip>
          ))}
        </div>
      )}
    </div>
  )
}

// O input do card não tem borda (o vermelho de erro do DS some), então o texto é o único sinal
function AmountError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} className="text-caption font-medium text-negative">
      {message}
    </p>
  )
}
