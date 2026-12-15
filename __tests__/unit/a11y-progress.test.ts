import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// ─── Progress — barra sem nome é decorativa (#138) ─────────────────────────
// Sem infra de render: gate sobre o texto-fonte. Só pôr `aria-label` nos
// call sites não bastaria; o role não pode ser incondicional nem o
// aria-valuenow pode ser o `value` cru (o navegador clampa e anuncia 100%).

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8')
const src = read('components/ui/progress.tsx')

describe('Progress (#138)', () => {
  it('não emite role="progressbar" incondicional', () => {
    expect(src).not.toMatch(/^\s*role="progressbar"$/m)
  })
  it('não emite aria-valuenow com o value cru', () => {
    expect(src).not.toMatch(/^\s*aria-valuenow=\{value\}$/m)
  })
  it('limita aria-valuenow a [0, max]', () => {
    expect(src).toMatch(/^\s*'aria-valuenow': Math\.min\(Math\.max\(value, 0\), max\),$/m)
  })
  it.each(['components/dashboard/BalanceHero.tsx', 'components/dashboard/FixedExpenseList.tsx'])(
    '%s mantém o aria-label da barra',
    (f) => {
      expect(read(f)).toMatch(/<Progress[\s\S]*?aria-label="[^"]+"[\s\S]*?\/>/)
    }
  )
})
