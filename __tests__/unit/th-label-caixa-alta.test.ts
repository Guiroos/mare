import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

// Gate (#205): cabeçalho de tabela é rótulo caixa-alta — `text-label uppercase`
// (.claude/ds-components.md). `<th>` com `text-label` sem `uppercase` é a
// divergência que /investimentos tinha entre InvestmentTypeCard e WithdrawalTable.

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? walk(p) : /\.tsx$/.test(p) ? [p] : []
  })
}

describe('<th> com text-label', () => {
  it('sempre vem com uppercase', () => {
    const offenders: string[] = []
    for (const root of ['app', 'components']) {
      for (const file of walk(join(process.cwd(), root))) {
        const src = readFileSync(file, 'utf8')
        for (const m of src.matchAll(/<th\b[^>]*>/g)) {
          if (/\btext-label\b/.test(m[0]) && !/\buppercase\b/.test(m[0])) {
            const line = src.slice(0, m.index).split('\n').length
            offenders.push(`${file.replace(process.cwd() + '/', '')}:${line}`)
          }
        }
      }
    }
    expect(offenders).toEqual([])
  })
})
