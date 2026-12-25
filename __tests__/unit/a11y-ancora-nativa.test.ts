import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

// ─── Âncora de fragmento é <a> nativo, não <Link> (#226) ────────────────────
//
// O <Link> do Next trata hash com scrollIntoView() e deixa o foco onde estava
// (layout-router.js); só a âncora nativa move o ponto de partida do Tab. Os dois
// sites de fragmento da app são conferidos por conteúdo: o <Link> só pode
// receber href que não comece por '#', e o alvo do banner precisa ser focável.

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8')

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return walk(full)
    return full.endsWith('.tsx') ? [full] : []
  })
}

describe('âncora nativa para fragmento (#226)', () => {
  it('PendencyBanner renderiza <a> para o fragmento e <Link> só para rota', () => {
    const src = read('components/dashboard/PendencyBanner.tsx')
    expect(src).toMatch(/reviewHref\.startsWith\('#'\)/)
    expect(src).toMatch(/<a href=\{reviewHref\}/)
    expect(src).toMatch(/<Link href=\{reviewHref\}/)
  })

  it('MarketingButton renderiza <a> quando href começa por #', () => {
    const src = read('components/marketing/MarketingButton.tsx')
    expect(src).toMatch(/href\.startsWith\('#'\)/)
    expect(src).toMatch(/<a href=\{href\}/)
  })

  it('o alvo #gastos-fixos recebe foco por programa (Section repassa tabIndex)', () => {
    expect(read('components/ui/section.tsx')).toMatch(/tabIndex=\{tabIndex\}/)
    const page = read('app/(app)/dashboard/page.tsx')
    expect(page).toMatch(/id="gastos-fixos"\s+tabIndex=\{-1\}/)
    expect(page).toMatch(/id="gastos-fixos"[\s\S]*?focus:outline-none/)
  })

  it('nenhum .tsx que importa next/link passa fragmento "#…" ao <Link>', () => {
    const achados = ['app', 'components'].flatMap((root) =>
      walk(join(process.cwd(), root)).filter((f) => {
        const src = readFileSync(f, 'utf-8')
        return /from ['"]next\/link['"]/.test(src) && /<Link[^>]*href=[{"'`]*['"`]#/.test(src)
      })
    )
    expect(achados).toEqual([])
  })
})
