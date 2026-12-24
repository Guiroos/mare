import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

// ─── <SelectTrigger> sem nome acessível (#176) ─────────────────────────────
//
// O trigger do Radix Select é `<button role="combobox">`, e `combobox` não
// recebe nome do conteúdo (medido via CDP na #176: `name=""` mesmo com o valor
// selecionado dentro). Nome vem de `<Field>` (que injeta id/aria no filho —
// escopo da #53), `aria-label` ou `aria-labelledby` NA TAG do trigger.
//
// Ancora na tag de abertura do <SelectTrigger>, não no arquivo: um aria-label
// no <div> do wrapper ou em outro botão do mesmo arquivo não nomeia o combobox.

/** Fim da tag de abertura que começa em `inicio`, respeitando {} e aspas. */
function fimDaTagDeAbertura(source: string, inicio: number): number {
  let chaves = 0
  let aspa: string | null = null
  for (let i = inicio; i < source.length; i++) {
    const c = source[i]
    if (aspa) {
      if (c === '\\') i++
      else if (c === aspa) aspa = null
      continue
    }
    if (c === '"' || c === "'" || c === '`') aspa = c
    else if (c === '{') chaves++
    else if (c === '}') chaves--
    else if (c === '>' && chaves === 0) return i
  }
  return source.length - 1
}

function selectTriggersSemNome(source: string): number[] {
  // Posições onde <Field ...> abre e </Field> fecha, em ordem de aparição.
  const eventos: { pos: number; delta: number }[] = []
  for (const m of source.matchAll(/<Field(?=[\s>])/g)) {
    const fim = fimDaTagDeAbertura(source, m.index)
    if (source[fim - 1] !== '/') eventos.push({ pos: m.index, delta: 1 })
  }
  for (const m of source.matchAll(/<\/Field>/g)) eventos.push({ pos: m.index, delta: -1 })
  eventos.sort((a, b) => a.pos - b.pos)

  const linhas: number[] = []
  for (const m of source.matchAll(/<SelectTrigger(?=[\s>/])/g)) {
    const dentroDeField =
      eventos.filter((e) => e.pos < m.index).reduce((s, e) => s + e.delta, 0) > 0
    if (dentroDeField) continue
    const tag = source.slice(m.index, fimDaTagDeAbertura(source, m.index) + 1)
    if (/\baria-label(?:ledby)?=/.test(tag)) continue
    linhas.push(source.slice(0, m.index).split('\n').length)
  }
  return linhas
}

// Wrappers que recebem `id`/`aria-*` de um <Field> do chamador e os repassam ao
// trigger (padrão do MonthSelect, PR #72): o nome vem do <label for> do Field,
// que o scanner léxico não enxerga. Escopo da #53, não desta issue.
const REPASSA_ID_DO_FIELD = new Set(['components/ui/month-select.tsx'])

function listarTsx(dir: string): string[] {
  const out: string[] = []
  for (const nome of readdirSync(join(process.cwd(), dir))) {
    const rel = join(dir, nome)
    if (statSync(join(process.cwd(), rel)).isDirectory()) out.push(...listarTsx(rel))
    else if (rel.endsWith('.tsx')) out.push(rel)
  }
  return out
}

describe('<SelectTrigger> fora de <Field> precisa de aria-label/aria-labelledby (#176)', () => {
  it('nenhum SelectTrigger sem nome em components/ e app/', () => {
    const infratores: string[] = []
    for (const arquivo of [...listarTsx('components'), ...listarTsx('app')]) {
      if (REPASSA_ID_DO_FIELD.has(arquivo)) continue
      const source = readFileSync(join(process.cwd(), arquivo), 'utf-8')
      for (const linha of selectTriggersSemNome(source)) {
        infratores.push(`${relative(process.cwd(), arquivo)}:${linha}`)
      }
    }
    expect(infratores).toEqual([])
  })

  it('fixture: trigger solto sem atributo é acusado', () => {
    expect(selectTriggersSemNome('<Select>\n<SelectTrigger className="x">')).toEqual([2])
  })

  it('fixture: aria-label no wrapper ou no <span> vizinho não nomeia o trigger', () => {
    const src =
      '<div aria-label="x"><span aria-labelledby="y">Conta:</span><SelectTrigger className="a">'
    expect(selectTriggersSemNome(src)).toEqual([1])
  })

  it('fixture: aria-label / aria-labelledby na tag do trigger passam', () => {
    expect(selectTriggersSemNome('<SelectTrigger aria-label="Mês" className="a">')).toEqual([])
    expect(selectTriggersSemNome('<SelectTrigger\n aria-labelledby="l"\n className="a">')).toEqual(
      []
    )
  })

  it('fixture: trigger dentro de <Field> é do escopo da #53, não acusado', () => {
    expect(
      selectTriggersSemNome('<Field label="X"><Select><SelectTrigger /></Select></Field>')
    ).toEqual([])
    expect(selectTriggersSemNome('<Field label="X"></Field><SelectTrigger />')).toEqual([1])
  })

  it('fixture: > dentro de {} não encerra a tag antes do aria-label', () => {
    const src = '<SelectTrigger className={a > b ? "x" : "y"} aria-label="Mês">'
    expect(selectTriggersSemNome(src)).toEqual([])
  })
})
