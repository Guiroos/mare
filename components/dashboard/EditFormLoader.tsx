'use client'

import { type ReactNode } from 'react'
import { FormLoadState } from '@/components/forms/FormLoadState'
import {
  useRegistrationFormData,
  type RegistrationFormData,
} from '@/components/forms/useRegistrationFormData'

/** Carrega categorias/contas/viagens ao abrir o diálogo e delega o form ao render prop. */
export function EditFormLoader({
  children,
}: {
  children: (data: RegistrationFormData) => ReactNode
}) {
  const { data, status, retry } = useRegistrationFormData()

  if (!data) {
    return <FormLoadState status={status === 'error' ? 'error' : 'loading'} onRetry={retry} />
  }

  return <>{children(data)}</>
}
