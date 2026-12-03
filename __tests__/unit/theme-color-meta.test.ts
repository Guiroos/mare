import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

// ─── `theme-color` acompanha o tema escuro ─────────────────────────────────
//
// O root layout emite uma `<meta name="theme-color">` só, com o azul da marca,
// porque a landing é light-only. No app escuro ela pintava a barra de status
// (Android) e a de título do PWA de azul vivo sobre um fundo quase preto. A
// troca é feita no `ThemeProvider` (só `(app)` e `(auth)` o montam), lendo um
// token de `globals.css` — nunca um hex escrito à mão.
//
// Gate sobre fonte (o projeto não tem jsdom). Não cobre o comportamento em
// runtime — isso foi conferido no navegador e está descrito no PR.
const ROOT = process.cwd()
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

const provider = read('components/providers/ThemeProvider.tsx')

function files(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const rel = join(dir, name)
    return statSync(join(ROOT, rel)).isDirectory() ? files(rel) : [rel]
  })
}

describe('theme-color no tema escuro', () => {
  it('o ThemeProvider atualiza a meta theme-color a partir da classe .dark', () => {
    expect(provider).toContain('meta[name="theme-color"]')
    expect(provider).toContain('MutationObserver')
    expect(provider).toMatch(/classList\.contains\('dark'\)/)
  })

  it('a cor escura vem de um token definido no bloco .dark de globals.css', () => {
    const token = provider.match(/getPropertyValue\('(--[\w-]+)'\)/)?.[1]
    expect(token).toBeDefined()
    const css = read('app/globals.css')
    const darkBlock = css.slice(css.indexOf('.dark {'))
    expect(darkBlock.slice(0, darkBlock.indexOf('}'))).toContain(`${token}:`)
  })

  it('o ThemeProvider não carrega hex de cor', () => {
    expect(provider).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
  })

  it('a meta do servidor continua uma cor só, igual ao manifest', () => {
    // Array com `media: prefers-color-scheme` daria barra escura sobre a
    // landing light-only para quem tem o sistema no escuro.
    const rootColor = read('app/layout.tsx').match(/themeColor:\s*'(#[0-9a-fA-F]{6})'/)?.[1]
    const manifestColor = read('app/manifest.ts').match(/theme_color:\s*'(#[0-9a-fA-F]{6})'/)?.[1]
    expect(rootColor).toBeDefined()
    expect(rootColor).toBe(manifestColor)
  })

  it('a landing não monta ThemeProvider nem next-themes', () => {
    for (const f of [...files('app/(marketing)'), ...files('components/marketing')]) {
      expect(read(f), f).not.toMatch(/ThemeProvider|next-themes/)
    }
  })
})
