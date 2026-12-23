'use client'

import { useState, useTransition } from 'react'
import { Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { copyBudgetOverridesFromPrevMonth } from '@/lib/actions/categories'

type Props = {
  referenceMonth: string
  prevReferenceMonth: string
}

export function CopyPrevMonthButton({ referenceMonth, prevReferenceMonth }: Props) {
  const [isPending, startTransition] = useTransition()
  const [message, setMessage] = useState('')

  const handleCopy = () => {
    if (isPending) return
    setMessage('')
    startTransition(async () => {
      try {
        const result = await copyBudgetOverridesFromPrevMonth(referenceMonth, prevReferenceMonth)
        if (result.copied === 0) {
          setMessage('Nenhum override no mês anterior.')
        } else {
          setMessage(`${result.copied} orçamento(s) copiado(s).`)
        }
      } catch (err) {
        console.error(err)
        setMessage('Não foi possível copiar. Tente novamente.')
      }
    })
  }

  return (
    <div className="flex items-center gap-3">
      <Button
        size="sm"
        variant="outline"
        className="gap-1.5 aria-disabled:pointer-events-none aria-disabled:opacity-45"
        aria-disabled={isPending}
        aria-busy={isPending}
        onClick={handleCopy}
      >
        <Copy className="h-3.5 w-3.5" />
        {isPending ? 'Copiando...' : 'Copiar do mês anterior'}
      </Button>
      <span role="status" className="text-caption text-text-secondary">
        {message}
      </span>
    </div>
  )
}
