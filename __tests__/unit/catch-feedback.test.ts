import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, collectFiles } from './helpers/source-files'

// Gate por string sobre o código-fonte (#178). Todo `catch` de componente
// precisa avisar o usuário — `console.*` sozinho não basta: sem sink de
// usuário, a falha vira "um clique que não pegou". Âncora no bloco do catch
// (chaves balanceadas), não numa janela fixa de linhas.

const SCAN_DIRS = ['app', 'components']
const USER_SINK = /\b(?:toast\.\w+|setError|setMessage)\b/

function catchBlocks(source: string): { line: number; body: string }[] {
  const blocks: { line: number; body: string }[] = []
  const re = /\bcatch\b\s*(?:\([^)]*\))?\s*\{/g
  let m: RegExpExecArray | null
  while ((m = re.exec(source))) {
    let depth = 1
    let i = m.index + m[0].length
    while (i < source.length && depth > 0) {
      if (source[i] === '{') depth++
      else if (source[i] === '}') depth--
      i++
    }
    blocks.push({
      line: source.slice(0, m.index).split('\n').length,
      body: source.slice(m.index + m[0].length, i - 1),
    })
  }
  return blocks
}

// Callback de `startTransition` que devolve promise (`async` ou arrow de
// expressão): a rejeição vira thenable rejeitado e derruba a rota para o
// error.tsx (#150). Exige catch + sink de usuário. Exceção declarada:
// HistoricoFilters.tsx, onde o callback é `router.push` (não é Server Action).
const TRANSITION_EXCEPTIONS = ['app/(app)/historico/HistoricoFilters.tsx']

function transitionBlocks(source: string): { line: number; body: string }[] {
  const blocks: { line: number; body: string }[] = []
  const re = /\bstartTransition\(/g
  let m: RegExpExecArray | null
  while ((m = re.exec(source))) {
    let depth = 1
    let i = m.index + m[0].length
    while (i < source.length && depth > 0) {
      if (source[i] === '(') depth++
      else if (source[i] === ')') depth--
      i++
    }
    blocks.push({
      line: source.slice(0, m.index).split('\n').length,
      body: source.slice(m.index + m[0].length, i - 1),
    })
  }
  return blocks
}

describe('todo catch de componente avisa o usuário (#178)', () => {
  it('cada bloco catch contém toast.*, setError ou setMessage — console.* sozinho não conta', () => {
    const files = SCAN_DIRS.flatMap((dir) => collectFiles(join(ROOT, dir), '.tsx'))

    const ofensores = files.flatMap((file) =>
      catchBlocks(readFileSync(file, 'utf-8'))
        .filter((b) => !USER_SINK.test(b.body))
        .map((b) => `${file.replace(ROOT + '/', '')}:${b.line}`)
    )

    expect(ofensores).toEqual([])
  })

  it('o detector reprova catch só com console.error', () => {
    const [b] = catchBlocks('try { a() } catch (e) { console.error(e) }')
    expect(USER_SINK.test(b.body)).toBe(false)
  })

  it('todo startTransition tem catch com sink de usuário (#150)', () => {
    const files = SCAN_DIRS.flatMap((dir) => collectFiles(join(ROOT, dir), '.tsx'))

    const ofensores = files.flatMap((file) => {
      const rel = file.replace(ROOT + '/', '')
      if (TRANSITION_EXCEPTIONS.includes(rel)) return []
      return transitionBlocks(readFileSync(file, 'utf-8'))
        .filter((b) => !/\bcatch\b/.test(b.body) || !USER_SINK.test(b.body))
        .map((b) => `${rel}:${b.line}`)
    })

    expect(ofensores).toEqual([])
  })

  it('o detector reprova startTransition sem catch, inclusive arrow de expressão', () => {
    const [a] = transitionBlocks('startTransition(async () => { await x() })')
    const [b] = transitionBlocks('startTransition(() => reorder(newOrder))')
    for (const blk of [a, b]) {
      expect(/\bcatch\b/.test(blk.body) && USER_SINK.test(blk.body)).toBe(false)
    }
  })
})
