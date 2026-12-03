'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Switch } from '@/components/ui/switch'
import { updateAutoRollover } from '@/lib/actions/settings'

type Props = {
  initialEnabled: boolean
}

export function AutoRolloverSwitch({ initialEnabled }: Props) {
  const [enabled, setEnabled] = useState(initialEnabled)
  const [isPending, startTransition] = useTransition()

  function handleChange(checked: boolean) {
    setEnabled(checked)
    startTransition(async () => {
      try {
        await updateAutoRollover(checked)
      } catch (err) {
        console.error('[AutoRolloverSwitch] updateAutoRollover falhou', err)
        setEnabled(!checked)
        toast.error('Não foi possível salvar a configuração. Tente novamente.')
      }
    })
  }

  return (
    <Switch
      label="Copiar gastos fixos automaticamente no dia 1 de cada mês"
      checked={enabled}
      onChange={handleChange}
      disabled={isPending}
    />
  )
}
