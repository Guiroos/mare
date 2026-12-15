import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const src = readFileSync(join(process.cwd(), 'components/charts/AnnualStackedChart.tsx'), 'utf8')

describe('AnnualStackedChart — acessibilidade (#187)', () => {
  it('BarChart declara accessibilityLayer e title', () => {
    const tag = src.match(/<BarChart[\s\S]*?>/)?.[0] ?? ''
    expect(tag).toContain('accessibilityLayer')
    expect(tag).toContain('title=')
  })

  it('Tooltip não usa content customizado (perderia o role=status)', () => {
    const tag = src.match(/<Tooltip[\s\S]*?\/>/)?.[0] ?? ''
    expect(tag).not.toBe('')
    expect(tag).not.toContain('content=')
  })
})
