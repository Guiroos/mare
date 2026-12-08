import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Sem infra de render no projeto: gate sobre o texto-fonte (mesmo padrão de
// paginas-publicas.test.ts). #215: na visão de ciclo o herói é o total da fatura,
// nunca o saldo que mistura renda do mês com gastos de um cartão.
const page = readFileSync(join(process.cwd(), 'app/(app)/dashboard/page.tsx'), 'utf8')
const cycleHero = readFileSync(join(process.cwd(), 'components/dashboard/CycleHero.tsx'), 'utf8')

describe('dashboard — herói da visão de ciclo (#215)', () => {
  it('a page escolhe CycleHero quando há ciclo ativo e não rotula BalanceHero como "Saldo do ciclo"', () => {
    expect(page).toMatch(/activeAccount && cycleRange \? \(\s*<CycleHero/)
    expect(page).not.toContain('Saldo do ciclo')
    expect(page).not.toMatch(/<BalanceHero[^>]*isCycleView/)
  })

  it('o feed recebe feedIncomes (vazio no ciclo), não data.incomes', () => {
    expect(page).toContain('const feedIncomes = isCycleView ? [] : data.incomes')
    expect(page).toContain('incomes={feedIncomes}')
    expect(page).not.toContain('incomes={data.incomes}')
  })

  it('CycleHero não expõe saldo nem entradas', () => {
    expect(cycleHero).not.toMatch(/balance|totalIncomes|Entradas/)
  })
})
