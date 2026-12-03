import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { inputBase } from '@/components/ui/input'
import { cn } from '@/lib/utils/cn'

// ─── Campos de texto ≥ 16px no mobile — zoom do Safari iOS no foco ───────────
//
// O Safari do iOS dá zoom em qualquer campo com fonte < 16px quando ele recebe
// foco, e o layout desloca. A saída é o token `text-field`, que vale
// `var(--text-field)`: 16px abaixo de `lg`, 14px (o do `text-body`) a partir
// dele. Travar o zoom pelo viewport (`maximum-scale=1`) não é saída — quebra
// a ampliação para quem precisa dela.
//
// Sem jsdom, o gate é sobre o fonte. Ele confere a cadeia inteira: o valor
// da variável fora do media query, o token apontando para ela e as classes
// base dos controles usando o token, sem outro tamanho junto.

const root = process.cwd()
const css = readFileSync(join(root, 'app/globals.css'), 'utf-8')
const config = readFileSync(join(root, 'tailwind.config.ts'), 'utf-8')
const select = readFileSync(join(root, 'components/ui/select.tsx'), 'utf-8')

const TAMANHO = /\btext-(display|h[1-3]|body-lg|body|small|caption|label|amount|hero|field)\b/g

describe('fonte dos campos no mobile', () => {
  it('--text-field vale ≥ 16px fora do media query', () => {
    // Primeira declaração do arquivo: a do `:root` base, antes do `@media`
    const m = css.match(/--text-field:\s*(\d+)px/)
    expect(m).not.toBeNull()
    expect(Number(m![1])).toBeGreaterThanOrEqual(16)
    expect(css.indexOf('--text-field: 16px')).toBeLessThan(
      css.indexOf('@media (min-width: 1024px)')
    )
  })

  it('token `field` aponta para a variável', () => {
    expect(config).toMatch(/^\s*field: \['var\(--text-field\)'/m)
  })

  it('inputBase (Input, Textarea, CurrencyInput, Combobox) usa só text-field', () => {
    expect(inputBase.match(TAMANHO)).toEqual(['text-field'])
  })

  it('SelectTrigger usa só text-field na classe base', () => {
    const trigger = select.slice(
      select.indexOf('<SelectPrimitive.Trigger'),
      select.indexOf('</SelectPrimitive.Trigger>')
    )
    expect(trigger.match(TAMANHO)).toEqual(['text-field'])
  })

  it('override de tamanho do chamador remove text-field por inteiro', () => {
    // Senão o valor grande do HeroAmountCard ficaria com dois tamanhos
    const merged = cn(inputBase, 'text-display')
    expect(merged).toContain('text-display')
    expect(merged).not.toContain('text-field')
  })
})
