import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

// ─── Ordem visual × ordem do DOM (#225) ─────────────────────────────────────
//
// CSS `order` não muda a ordem do Tab nem a leitura do leitor de tela (WCAG
// 2.4.3 / 1.3.2, falha F44). O gate varre o fonte atrás de `order-*` e de
// `tabIndex` positivo (o "conserto" que forçaria o Tab sem mexer no DOM), com
// allowlist vazia. A regex ancora o início do token: sem isso `border-0`/
// `border-2` casariam com `order-\d+`.

const ROOTS = ['app', 'components']

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return walk(full)
    return full.endsWith('.tsx') ? [full] : []
  })
}

const files = ROOTS.flatMap((r) => walk(join(process.cwd(), r)))
const ORDER = /(?<![\w-])(?:[\w-]+:)*order-(?:last|first|\d+)\b/
const TAB_POSITIVO = /tabIndex=\{?["']?[1-9]/i

describe('ordem visual × DOM (#225)', () => {
  it('nenhum arquivo usa order-* do Tailwind', () => {
    const achados = files.filter((f) => ORDER.test(readFileSync(f, 'utf-8')))
    expect(achados).toEqual([])
  })

  it('nenhum arquivo usa tabIndex positivo', () => {
    const achados = files.filter((f) => TAB_POSITIVO.test(readFileSync(f, 'utf-8')))
    expect(achados).toEqual([])
  })

  it('a regex não casa border-0/border-2, mas casa order-last e xl:order-none-like', () => {
    expect(ORDER.test('border-2 border-0')).toBe(false)
    expect(ORDER.test('order-last min-w-0')).toBe(true)
    expect(ORDER.test('xl:order-2')).toBe(true)
  })

  it('dashboard: Faturas e Gastos fixos vêm antes de "Últimas transações" no fonte', () => {
    const src = readFileSync(join(process.cwd(), 'app/(app)/dashboard/page.tsx'), 'utf-8')
    const fixos = src.indexOf('title="Gastos fixos"')
    const feed = src.indexOf('title="Últimas transações"')
    expect(fixos).toBeGreaterThan(-1)
    expect(feed).toBeGreaterThan(fixos)
  })
})
