import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// ─── Menus e selects cabem na altura da tela + teclado no multiselect (#243) ──
//
// Sem infra de render (sem jsdom): gate sobre o texto-fonte. O comportamento
// foi medido no Chromium com o componente real (viewport 800x420: o menu de
// Categoria ia até y=744 e "Todos" ficava fora da tela; viewport 375x360: o
// SelectContent tinha 384px). A altura disponível vem do Radix, que expõe
// `--radix-*-content-available-height` no conteúdo posicionado.

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8')

describe('MultiselectDropdown', () => {
  const src = read('components/ui/multiselect-dropdown.tsx')

  it('limita o menu à altura disponível e rola a lista', () => {
    expect(src).toContain('max-h-[var(--radix-dropdown-menu-content-available-height)]')
    expect(src).toContain('overflow-y-auto')
  })

  // Controle focável dentro do item rouba o foco do roving focus do Radix:
  // depois do 1º Enter, setas/Home/End/Tab morrem no <input>.
  it('opção é CheckboxItem, sem <input> dentro do menu', () => {
    expect(src).not.toMatch(/<input/)
    expect(src).toMatch(/<DropdownMenu\.CheckboxItem[\s\S]*?checked=\{checked\}/)
  })

  // <button> solto no Content fica fora do roving focus e o Radix cancela Tab.
  it('Limpar/Todos são itens de menu, não onClick solto', () => {
    expect(src).not.toMatch(/onClick=\{\(\) => onChange\(/)
    expect(src).toMatch(/onSelect=\{[\s\S]*?onChange\(\[\]\)/)
    expect(src).toMatch(/onSelect=\{[\s\S]*?onChange\(allValues\)/)
  })
})

describe('SelectContent', () => {
  const src = read('components/ui/select.tsx')
  const content = src.slice(src.indexOf('const SelectContent'), src.indexOf('const SelectLabel'))

  it('limita a altura ao espaço disponível, não a 384px fixos', () => {
    expect(content).toContain('var(--radix-select-content-available-height)')
    expect(content).not.toMatch(/\bmax-h-96\b/)
  })
})
