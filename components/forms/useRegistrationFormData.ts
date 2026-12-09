'use client'

import { useCallback, useEffect, useState } from 'react'
import { getRegistrationFormData } from '@/lib/actions/form-data'

export type RegistrationFormData = Awaited<ReturnType<typeof getRegistrationFormData>>

type LoadStatus = 'loading' | 'error' | 'ready'

/**
 * Carrega os dados do formulário de lançamento. Falha (sessão expirada, rede) vira
 * `status: 'error'` em vez de deixar o estado em "carregando" para sempre (#230).
 * Em recarga, `data` mantém o valor anterior enquanto o novo chega.
 */
export function useRegistrationFormData(enabled = true) {
  const [data, setData] = useState<RegistrationFormData | null>(null)
  const [status, setStatus] = useState<LoadStatus>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    getRegistrationFormData()
      .then((result) => {
        if (cancelled) return
        setData(result)
        setStatus('ready')
      })
      .catch((err) => {
        console.error(err)
        if (!cancelled) setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [enabled, attempt])

  const retry = useCallback(() => {
    setStatus('loading')
    setAttempt((n) => n + 1)
  }, [])

  return { data, status, retry }
}
