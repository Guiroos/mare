import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// A tabela de resgates tem 6 colunas e `min-w-[480px]`: num celular de 375px o
// editar/excluir (última coluna) ficava fora da tela, atrás de um wrapper
// rolável sem foco nem nome. Abaixo de `md` ela vira lista empilhada (padrão do
// `PanoramaTable`). Gate sobre a fonte porque a suíte unitária não tem jsdom;
// a verificação de layout real foi feita no navegador (375px e desktop).
const src = readFileSync(
  join(process.cwd(), 'components/investimentos/WithdrawalTable.tsx'),
  'utf8'
)

describe('WithdrawalTable no mobile', () => {
  it('a tabela só aparece a partir de md', () => {
    const wrapper = src.match(/<div className="([^"]*)">\s*<table/)
    expect(wrapper, 'wrapper direto da <table> não encontrado').not.toBeNull()
    const classes = wrapper![1].split(/\s+/)
    expect(classes).toContain('hidden')
    expect(classes).toContain('md:block')
  })

  it('abaixo de md há uma lista com editar e excluir por resgate', () => {
    const start = src.search(/<ul className="[^"]*\bmd:hidden\b[^"]*"/)
    expect(start, 'lista mobile (<ul ... md:hidden>) não encontrada').toBeGreaterThan(-1)
    const list = src.slice(start, src.indexOf('</ul>', start))
    expect(list).toContain('<WithdrawalEditButton')
    expect(list).toContain('<DeleteButton')
    expect(list).toContain('<NetAmount')
  })

  it('o valor continua mascarado pelo privacy mode', () => {
    const netAmount = src.slice(
      src.indexOf('function NetAmount'),
      src.indexOf('function TaxBreakdown')
    )
    expect(netAmount).toContain('<SensitiveAmount')
  })
})
