import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// ─── Âncora de fragmento é <a> nativo, não <Link> (#226) ────────────────────
//
// O <Link> do Next trata hash com scrollIntoView() e deixa o foco onde estava
// (layout-router.js); só a âncora nativa move o ponto de partida do Tab. Os dois
// sites de fragmento da app são conferidos por conteúdo: o <Link> só pode
// receber href que não comece por '#', e o alvo do banner precisa ser focável.

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8')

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

  it('nenhum <Link>/MarketingButton recebe literal "#…" direto', () => {
    const files = ['components/dashboard/PendencyBanner.tsx', 'app/(marketing)/page.tsx']
    for (const f of files) {
      const src = read(f)
      expect(src).not.toMatch(/<Link[^>]*href=["']#/)
    }
  })
})
