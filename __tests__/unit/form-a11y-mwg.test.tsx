import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { Field } from '@/components/ui/field'
import { Select, SelectTrigger, SelectValue } from '@/components/ui/select'
import { keepOpenOnComboboxEscape } from '@/components/ui/dialog'
import { HeroAmountCard } from '@/components/forms/transaction/HeroAmountCard'

// Achados da análise Modern Web Guidance (docs/modern-web-guidance-gaps.md, itens 1–4).
// Sem jsdom no projeto: renderToStaticMarkup cobre o markup inicial, que é onde
// moram label, id e aria; o resto é função pura ou gate sobre o texto-fonte.

describe('Field + Select — label e erro chegam ao trigger (item 2)', () => {
  const html = renderToStaticMarkup(
    <Field label="Conta / Cartão" error="Selecione a conta" required>
      <Select>
        <SelectTrigger>
          <SelectValue placeholder="Selecione" />
        </SelectTrigger>
      </Select>
    </Field>
  )
  const labelFor = html.match(/<label[^>]*for="([^"]+)"/)?.[1]
  const trigger = html.match(/<button[^>]*>/)?.[0] ?? ''

  it('o id do trigger é o alvo do <label for>', () => {
    expect(labelFor).toBeDefined()
    expect(trigger).toContain(`id="${labelFor}"`)
  })

  it('o trigger expõe aria-invalid e aponta para a mensagem de erro', () => {
    expect(trigger).toContain('aria-invalid="true"')
    expect(trigger).toContain('aria-required="true"')
    const describedBy = trigger.match(/aria-describedby="([^"]+)"/)?.[1]
    expect(describedBy).toBeDefined()
    expect(html).toMatch(new RegExp(`id="${describedBy}"[^>]*>Selecione a conta<`))
  })

  it('id explícito no trigger vence o do Field (MonthSelect depende disso)', () => {
    const own = renderToStaticMarkup(
      <Select id="do-field">
        <SelectTrigger id="proprio">
          <SelectValue />
        </SelectTrigger>
      </Select>
    )
    expect(own).toContain('id="proprio"')
    expect(own).not.toContain('id="do-field"')
  })
})

describe('HeroAmountCard — erro do valor é exibido e ligado ao input (item 1)', () => {
  const base = {
    resolvedType: 'avulso' as const,
    subType: 'avulsa' as const,
    onSubTypeChange: () => {},
    onValueChange: () => {},
  }

  it.each([
    ['saida', { amount: 'Informe o valor' }, 'Informe o valor'],
    ['saida', { totalAmount: 'Informe o total' }, 'Informe o total'],
    ['investimento', { amount: 'Informe aporte ou rendimento' }, 'Informe aporte ou rendimento'],
    ['investimento', { yieldAmount: 'Rendimento inválido' }, 'Rendimento inválido'],
  ] as const)('%s com %o mostra a mensagem', (primaryType, errors, message) => {
    const html = renderToStaticMarkup(
      <HeroAmountCard {...base} primaryType={primaryType} errors={errors} />
    )
    const errorId = html.match(new RegExp(`<p id="([^"]+)"[^>]*>${message}</p>`))?.[1]
    expect(errorId).toBeDefined()
    expect(html).toMatch(
      new RegExp(
        `aria-describedby="${errorId}"[^>]*aria-invalid="true"|aria-invalid="true"[^>]*aria-describedby="${errorId}"`
      )
    )
  })

  it('sem erro não renderiza mensagem nem aria-describedby', () => {
    const html = renderToStaticMarkup(<HeroAmountCard {...base} primaryType="saida" errors={{}} />)
    expect(html).not.toContain('aria-describedby')
    expect(html).not.toContain('aria-invalid="true"')
  })
})

describe('keepOpenOnComboboxEscape — Esc na lista não fecha o dialog (item 4)', () => {
  // closest() fiel ao seletor: só casa o combobox com a lista aberta
  function target(kind: 'combobox-aberto' | 'combobox-fechado' | 'outro') {
    return {
      closest: (sel: string) => {
        if (kind === 'outro') return null
        if (sel.includes('[aria-expanded="true"]') && kind !== 'combobox-aberto') return null
        return sel.includes('[role="combobox"]') ? {} : null
      },
    }
  }
  function esc(t: unknown) {
    return { target: t, preventDefault: vi.fn() } as unknown as KeyboardEvent & {
      preventDefault: ReturnType<typeof vi.fn>
    }
  }

  it('Esc com a lista do combobox aberta mantém o dialog', () => {
    const e = esc(target('combobox-aberto'))
    keepOpenOnComboboxEscape(e)
    expect(e.preventDefault).toHaveBeenCalledOnce()
  })

  it('Esc com o combobox fechado ou fora dele fecha normalmente', () => {
    for (const t of [target('combobox-fechado'), target('outro'), null]) {
      const e = esc(t)
      keepOpenOnComboboxEscape(e)
      expect(e.preventDefault).not.toHaveBeenCalled()
    }
  })

  it('repassa o evento ao onEscapeKeyDown do consumidor', () => {
    const handler = vi.fn()
    const e = esc(target('outro'))
    keepOpenOnComboboxEscape(e, handler)
    expect(handler).toHaveBeenCalledWith(e)
  })
})

describe('RowActions — confirmação de desktop foca "Cancelar" (item 3)', () => {
  // O Radix Dialog foca o primeiro focável ao abrir: "Excluir" primeiro = Enter acidental exclui
  const source = readFileSync(join(process.cwd(), 'components/ui/row-actions.tsx'), 'utf-8')
  const footer = source.match(/<DialogFooter>([\s\S]*?)<\/DialogFooter>/)?.[1] ?? ''

  it('cancelButton vem antes de deleteButton no DialogFooter', () => {
    expect(footer.indexOf('cancelButton')).toBeGreaterThanOrEqual(0)
    expect(footer.indexOf('cancelButton')).toBeLessThan(footer.indexOf('deleteButton'))
  })
})
