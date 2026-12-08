import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// #214: botão que revela mais itens sai da árvore (ou é desabilitado) no clique e o
// foco cai no <body>; os itens novos entram ANTES dele no DOM, então o Tab seguinte os
// pula. Os 4 sites precisam mover o foco para o primeiro item novo. `.focus()` num
// elemento sem `tabIndex` é no-op silencioso, por isso o gate ancora no `tabIndex={-1}`
// (via `revealItemProps`) e não só na chamada.
const SITES = [
  'components/dashboard/TransactionList.tsx',
  'components/investimentos/InvestmentTypeCard.tsx',
  'components/investimentos/InvestmentTypeAccordion.tsx',
  'app/(app)/historico/HistoricoClient.tsx',
]

const read = (p: string) => readFileSync(p, 'utf8')

describe('foco ao revelar mais itens (#214)', () => {
  it('o hook devolve o foco ao primeiro item novo e o item é focável por script', () => {
    const src = read('lib/hooks/use-focus-first-revealed.ts')
    expect(src).toMatch(/data-reveal-index/)
    expect(src).toMatch(/\.focus\(\)/)
    expect(src).toMatch(/tabIndex: -1/)
  })

  it.each(SITES)('%s usa o hook, arma o foco no handler e marca os itens', (file) => {
    const src = read(file)
    expect(src).toMatch(/useFocusFirstRevealed</)
    expect(src).toMatch(/armFocus\(\)/)
    expect(src).toMatch(/containerRef/)
    expect(src).toMatch(/revealItemProps\(/)
  })

  it('"Carregar mais" não usa disabled (o foco iria para o <body> durante o fetch)', () => {
    const src = read('app/(app)/historico/HistoricoClient.tsx')
    expect(src).not.toMatch(/(?<!aria-)disabled=\{isPending\}/)
    expect(src).toMatch(/aria-disabled=\{isPending\}/)
    expect(src).toMatch(/if \(!cursor \|\| isPending\) return/)
  })
})
