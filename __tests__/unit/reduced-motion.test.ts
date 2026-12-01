import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// ─── prefers-reduced-motion nos primitivos de overlay ──────────────────────
//
// Sem jsdom (e jsdom não avaliaria media query de qualquer forma): o gate é
// sobre os tokens de classe. Regra: movimento espacial (zoom, slide) só
// atrás de `motion-safe:`; fade continua sem guarda — o guia pede reduzir,
// não zerar, e o Radix desmonta no `animationend`, que precisa existir.
//
// Armadilha que o gate pega: os `slide-*-1/2` do `DialogContent` não são
// movimento. Os keyframes `enter`/`exit` do tailwindcss-animate substituem o
// `transform` do elemento, e esses tokens só fazem o quadro inicial coincidir
// com a posição centrada (`-translate-x-1/2 -translate-y-1/2`). Guardá-los
// faria o dialog, sob reduce, começar descentralizado e pular 50% — mais
// movimento, não menos.

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8')

// Tokens de animação (com variantes) de um trecho de código.
const motionTokens = (src: string) =>
  src.match(/[\w:[\]=-]*(?:zoom|slide)-(?:in|out)[\w/-]*/g) ?? []
const fadeTokens = (src: string) => src.match(/[\w:[\]=-]*fade-(?:in|out)[\w/-]*/g) ?? []
const guarded = (t: string) => t.split(':').includes('motion-safe')

const dialog = read('components/ui/dialog.tsx')
const dialogContent = dialog.match(/'fixed left-1\/2 top-1\/2[^']*'/)?.[0] ?? ''

const select = read('components/ui/select.tsx')
const selectContent = select.slice(
  select.indexOf('const SelectContent'),
  select.indexOf('SelectContent.displayName')
)

const bottomNav = read('components/layout/BottomNav.tsx')
const sheetClassName = bottomNav.match(/<DialogContent className="([^"]*)"/)?.[1] ?? ''

describe('DialogContent — reduced motion', () => {
  it('encontra a className do conteúdo', () => {
    expect(dialogContent).not.toBe('')
  })

  it('zoom só com motion-safe', () => {
    const zooms = motionTokens(dialogContent).filter((t) => t.includes('zoom-'))
    expect(zooms.length).toBeGreaterThan(0)
    expect(zooms.filter((t) => !guarded(t))).toEqual([])
  })

  it('slide-*-1/2 (compensação de centralização) fica sem guarda', () => {
    const halves = motionTokens(dialogContent).filter((t) => t.endsWith('-1/2'))
    expect(halves.length).toBe(4)
    expect(halves.filter(guarded)).toEqual([])
  })

  it('fade continua sem guarda', () => {
    const fades = fadeTokens(dialogContent)
    expect(fades.length).toBeGreaterThan(0)
    expect(fades.filter(guarded)).toEqual([])
  })
})

describe('SelectContent — reduced motion', () => {
  it('zoom e slide só com motion-safe', () => {
    const tokens = motionTokens(selectContent)
    expect(tokens.length).toBeGreaterThan(0)
    expect(tokens.filter((t) => !guarded(t))).toEqual([])
  })

  it('fade continua sem guarda', () => {
    const fades = fadeTokens(selectContent)
    expect(fades.length).toBeGreaterThan(0)
    expect(fades.filter(guarded)).toEqual([])
  })
})

describe('BottomNav (sheet do menu) — reduced motion', () => {
  it('slide de baixo só com motion-safe', () => {
    const bottoms = motionTokens(sheetClassName).filter((t) => /-bottom$/.test(t))
    expect(bottoms.length).toBe(2)
    expect(bottoms.filter((t) => !guarded(t))).toEqual([])
  })

  // Sem isso, sob reduce o `slide-*-from-top-1/2` herdado do DialogContent
  // vale e o sheet (repouso em `translate-y-0`) cai de meia altura acima.
  it('zera o deslocamento vertical herdado sob motion-reduce', () => {
    const tokens = motionTokens(sheetClassName)
    expect(tokens).toContain('motion-reduce:data-[state=open]:slide-in-from-top-0')
    expect(tokens).toContain('motion-reduce:data-[state=closed]:slide-out-to-top-0')
  })
})

describe('Drawer (vaul) — reduced motion', () => {
  // vaul 1.1.2 anima o drawer com keyframes de translate e não trata a
  // preferência; o override troca o slide por fade em app/globals.css.
  const css = read('app/globals.css')
  const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))

  it('tem bloco reduce que troca a animação do [data-vaul-drawer]', () => {
    expect(css).toContain('@media (prefers-reduced-motion: reduce)')
    expect(block).toMatch(
      /\[data-vaul-drawer\][^{]*\[data-state='open'\][^{]*\{[^}]*animation-name/
    )
    expect(block).toMatch(
      /\[data-vaul-drawer\][^{]*\[data-state='closed'\][^{]*\{[^}]*animation-name/
    )
  })

  it('não zera a animação (o fechamento depende do animationend)', () => {
    expect(block).not.toMatch(/\[data-vaul-drawer\][^{]*\{[^}]*animation:\s*none/)
  })
})

describe('Segment — scrollIntoView', () => {
  const segment = read('components/ui/segment.tsx')

  it("não usa behavior 'smooth' incondicional", () => {
    expect(segment).not.toMatch(/behavior:\s*'smooth'/)
    expect(segment).toContain("matchMedia('(prefers-reduced-motion: reduce)')")
  })
})
