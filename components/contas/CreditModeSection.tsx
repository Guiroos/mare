'use client'

import { useState, useTransition } from 'react'
import { Section } from '@/components/ui/section'
import { Switch } from '@/components/ui/switch'
import { Field } from '@/components/ui/field'
import { Button } from '@/components/ui/button'
import { inputBase, inputErrorCls } from '@/components/ui/input'
import { updateCreditMode } from '@/lib/actions/fatura'
import { currentYearMonth } from '@/lib/utils/date'

type Props = {
  initialCreditMode: 'accrual' | 'fatura'
  initialFaturaActiveFrom: string | null
  hasCreditAccounts: boolean
}

export function CreditModeSection({
  initialCreditMode,
  initialFaturaActiveFrom,
  hasCreditAccounts,
}: Props) {
  const [isFatura, setIsFatura] = useState(initialCreditMode === 'fatura')
  const [activeFrom, setActiveFrom] = useState(
    initialFaturaActiveFrom ? initialFaturaActiveFrom.slice(0, 7) : ''
  )
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleToggle(checked: boolean) {
    setIsFatura(checked)
    setError(null)
    setStatus(null)
    if (!checked) setActiveFrom('')
  }

  function handleSave() {
    if (isPending || !canSave) return
    setError(null)
    setStatus(null)
    startTransition(async () => {
      try {
        const result = await updateCreditMode({
          creditMode: isFatura ? 'fatura' : 'accrual',
          faturaActiveFrom: isFatura ? activeFrom : undefined,
        })
        if (result.ok) {
          setStatus('Regime de fatura salvo.')
        } else {
          setError(result.message)
        }
      } catch {
        setError('Erro ao salvar configuração.')
      }
    })
  }

  const isDirty =
    (isFatura ? 'fatura' : 'accrual') !== initialCreditMode ||
    (isFatura ? activeFrom : '') !== (initialFaturaActiveFrom?.slice(0, 7) ?? '')
  const canSave = isDirty && !(isFatura && !activeFrom)

  return (
    <Section title="Regime de fatura">
      <div className="flex flex-col gap-4">
        {!hasCreditAccounts && (
          <p className="text-small text-warning">
            Nenhum cartão de crédito com data de fechamento cadastrada. Configure um cartão em
            &quot;Contas e cartões&quot; para usar o regime de fatura.
          </p>
        )}

        <Switch
          label="Ativar regime de fatura"
          checked={isFatura}
          onChange={handleToggle}
          disabled={!hasCreditAccounts}
        />

        {isFatura && (
          <Field
            label="Ativar a partir de"
            required
            hint="Meses anteriores mantêm o comportamento atual, até o fechamento do cartão: as compras a partir do início da primeira fatura passam a contar só pelo pagamento dela."
            error={error && !activeFrom ? 'Selecione o mês de ativação.' : undefined}
          >
            <input
              type="month"
              value={activeFrom}
              min={currentYearMonth()}
              onChange={(e) => setActiveFrom(e.target.value)}
              className={[inputBase, error && !activeFrom ? inputErrorCls : '']
                .filter(Boolean)
                .join(' ')}
            />
          </Field>
        )}

        <div className="flex items-center justify-end gap-3">
          <p
            role="status"
            className={error ? 'text-small text-negative' : 'text-small text-text-secondary'}
          >
            {error ?? status}
          </p>
          <Button
            variant="primary"
            size="md"
            className="aria-disabled:pointer-events-none aria-disabled:opacity-45"
            onClick={handleSave}
            aria-disabled={isPending || !canSave}
            aria-busy={isPending}
          >
            {isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      </div>
    </Section>
  )
}
