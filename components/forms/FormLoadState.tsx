'use client'

import { Button } from '@/components/ui/button'

/** Estado de carregamento/erro compartilhado pelos diálogos que dependem de `useRegistrationFormData`. */
export function FormLoadState({
  status,
  onRetry,
}: {
  status: 'loading' | 'error'
  onRetry: () => void
}) {
  if (status === 'error') {
    return (
      <div
        role="alert"
        className="flex flex-col items-center justify-center gap-3 py-10 text-center text-small text-text-secondary"
      >
        <p>Não foi possível carregar. Verifique a conexão ou entre de novo.</p>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          Tentar de novo
        </Button>
      </div>
    )
  }
  return (
    <div className="flex items-center justify-center py-10 text-small text-text-secondary">
      Carregando...
    </div>
  )
}
