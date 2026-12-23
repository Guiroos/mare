import { globSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Os defaults do Recharts (tooltip branco, eixo #666) não acompanham o tema: no escuro o título do
// tooltip media 1,19:1. Quem importa recharts precisa passar as cores de chart-theme.ts.
const charts = globSync('{app,components}/**/*.tsx')
  .map((file) => ({ file, src: readFileSync(file, 'utf8') }))
  .filter(({ src }) => /from 'recharts'/.test(src))

const tags = (src: string, name: string) =>
  src.match(new RegExp(`<${name}\\b[\\s\\S]*?\\n?\\s*/?>(?=\\s*[<{\\n)])`, 'g')) ?? []

describe('gráficos Recharts acompanham o tema', () => {
  it('encontra os gráficos', () => {
    expect(charts.length).toBeGreaterThanOrEqual(6)
  })

  it.each(charts.map(({ file, src }) => [file, src] as const))('%s', (_file, src) => {
    for (const axis of tags(src, '[XY]Axis')) expect(axis).toContain('AXIS_TICK')
    // Tooltip com `content` próprio desenha o próprio painel com tokens.
    for (const tip of tags(src, 'Tooltip')) expect(tip).toMatch(/TOOLTIP_THEME|content=/)
    for (const line of tags(src, 'Line')) {
      expect(line).toMatch(/\bstroke=/)
      expect(line).not.toMatch(/className="stroke-/)
    }
    if (tags(src, 'BarChart').length > 0) expect(src).toContain('cursor={BAR_CURSOR}')
  })
})

// Cor de categoria/tipo é tom escuro sobre pastel, calibrada para fundo claro.
describe('avatar com cor do usuário volta ao token no escuro', () => {
  it.each([
    'components/dashboard/TransactionList.tsx',
    'app/(app)/historico/HistoricoClient.tsx',
    'components/investimentos/InvestmentTypeCard.tsx',
    'components/investimentos/InvestmentTypeAccordion.tsx',
  ])('%s', (file) => {
    expect(readFileSync(file, 'utf8')).toContain('dark:!bg-accent-subtle dark:!text-accent-text')
  })
})
