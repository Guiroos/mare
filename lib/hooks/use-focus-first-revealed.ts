'use client'

import { useEffect, useRef } from 'react'

/**
 * Ao revelar mais itens de uma lista ("Ver mais", "Carregar mais"), o botão que
 * foi ativado sai da árvore ou é desabilitado e o foco cai no <body>; o Tab
 * seguinte pula os itens novos (que entram ANTES do botão no DOM).
 *
 * Uso: `containerRef` no elemento que contém os itens; `data-reveal-index={i}` +
 * `tabIndex={-1}` em cada item (o `tabIndex` é obrigatório: `.focus()` em
 * elemento sem ele é no-op); `armFocus()` no handler do botão. Quando `count`
 * cresce, o foco vai para o item de índice `count` anterior (o primeiro novo).
 */
export function useFocusFirstRevealed<T extends HTMLElement>(count: number) {
  const containerRef = useRef<T>(null)
  const previousCount = useRef(count)
  const armed = useRef(false)

  useEffect(() => {
    if (armed.current && count > previousCount.current) {
      armed.current = false
      containerRef.current
        ?.querySelector<HTMLElement>(`[data-reveal-index="${previousCount.current}"]`)
        ?.focus()
    }
    previousCount.current = count
  }, [count])

  const armFocus = () => {
    armed.current = true
  }

  return { containerRef, armFocus }
}

/** Atributos do item revelável; o anel só aparece para foco programático por teclado. */
export function revealItemProps(index: number) {
  return {
    'data-reveal-index': index,
    tabIndex: -1,
  } as const
}

export const REVEAL_ITEM_FOCUS_CLASS =
  'focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_var(--ring-accent)]'
