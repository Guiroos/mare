import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { maskValue } from '@/components/providers/PrivacyMode'

describe('maskValue', () => {
  it('returns formatted currency when not private', () => {
    const result = maskValue(1234.5, false)
    expect(result).toContain('R$')
    expect(result).toContain('1.234')
  })

  it('returns placeholder when private, regardless of value', () => {
    expect(maskValue(1234.5, true)).toBe('R$ ••••')
    expect(maskValue(0, true)).toBe('R$ ••••')
    expect(maskValue(-100, true)).toBe('R$ ••••')
  })
})

// Telas de leitura: valor em reais só por `SensitiveAmount`/`mask`, senão o
// botão de olho (global) deixa o número exposto. Formulários e dialogs ficam fora.
describe('telas de leitura não formatam moeda sem máscara', () => {
  it.each([
    'components/devedores/DebtorList.tsx',
    'components/devedores/DebtorSummaryCards.tsx',
    'components/devedores/DebtorDetailSummary.tsx',
    'components/devedores/DebtEntryList.tsx',
    'components/fatura/FaturaCard.tsx',
    'components/fatura/OverdueCycleCard.tsx',
    'components/fatura/PaymentMismatchCard.tsx',
    'app/(app)/configuracao-mes/page.tsx',
    'app/(app)/categorias/page.tsx',
    'app/(app)/parcelas/page.tsx',
    'components/parcelas/InstallmentGroupCard.tsx',
    'components/parcelas/ParcelasToolbar.tsx',
    'components/charts/AnnualStackedChart.tsx',
    'components/charts/InstallmentCategoryChart.tsx',
    'components/charts/InstallmentTimelineChart.tsx',
    'components/charts/PatrimonyChart.tsx',
    'components/charts/PatrimonyEvolutionChart.tsx',
    'components/devedores/DebtBalanceEvolutionChart.tsx',
  ])('%s', (file) => {
    const lines = readFileSync(join(process.cwd(), file), 'utf-8').split('\n')
    const semMascara = lines.filter(
      (l) => /format(Axis)?Currency/.test(l) && !/^import |maskFormat\(/.test(l)
    )
    expect(semMascara).toEqual([])
    expect(lines.join('\n')).not.toMatch(/import \{[^}]*\bformatCurrency\b/)
  })
})
