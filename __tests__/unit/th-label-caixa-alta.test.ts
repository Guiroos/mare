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
        readFileSync(file, 'utf8')
          .split('\n')
          .forEach((line, i) => {
            if (/<th\b/.test(line) && /\btext-label\b/.test(line) && !/\buppercase\b/.test(line)) {
              offenders.push(`${file.replace(process.cwd() + '/', '')}:${i + 1}`)
            }
          })
      }
    }
    expect(offenders).toEqual([])
  })
})
