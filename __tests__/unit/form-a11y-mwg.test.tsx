import { describe, it, expect, vi } from 'vitest'
import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { renderToStaticMarkup } from 'react-dom/server'
import { Field } from '@/components/ui/field'
import { Segment } from '@/components/ui/segment'
import { Select, SelectTrigger, SelectValue } from '@/components/ui/select'
import { keepOpenOnComboboxEscape } from '@/components/ui/dialog'
import { HeroAmountCard } from '@/components/forms/transaction/HeroAmountCard'
import { SaidaConditionalFields } from '@/components/forms/transaction/SaidaConditionalFields'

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

// Nome do grupo = texto do elemento apontado por aria-labelledby
function groupName(html: string) {
  const labelId = html.match(/<div[^>]*role="group"[^>]*>/)?.[0].match(/aria-labelledby="([^"]+)"/)
  return labelId && html.match(new RegExp(`<label[^>]*id="${labelId[1]}"[^>]*>([^<]*)`))?.[1]
}

describe('Grupos de botões — o rótulo visível nomeia o grupo (#53)', () => {
  it('Field + Segment', () => {
    const html = renderToStaticMarkup(
      <Field label="Tipo de ajuste" hint="Abate ou soma">
        <Segment options={[{ value: 'a', label: 'Abatimento' }]} />
      </Field>
    )
    expect(groupName(html)).toBe('Tipo de ajuste')
    const describedBy = html.match(/role="group"[^>]*aria-describedby="([^"]+)"/)?.[1]
    expect(html).toContain(`id="${describedBy}"`)
  })

  it('stepper de parcelas, com nome também nos botões −/+', () => {
    const html = renderToStaticMarkup(
      <SaidaConditionalFields
        resolvedType="parcelado"
        errors={{}}
        month="2026-01"
        today="2026-01-10"
        installments={3}
        onInstallmentsChange={() => {}}
        previewAmount=""
        isPaid={false}
        onIsPaidChange={() => {}}
      />
    )
    expect(groupName(html)).toBe('Nº de parcelas')
    expect(html).toContain('aria-label="Diminuir parcelas"')
    expect(html).toContain('aria-label="Aumentar parcelas"')
  })
})

describe('<Field label> envolve um único controle que repassa id/aria (#53)', () => {
  // cloneElement só alcança o filho direto: irmão, Fragment ou <div> no meio
  // deixam o <label for> apontando para o nada, sem erro de tipo nem de runtime.
  const REPASSAM = new Set(
    'Input CurrencyInput Textarea MonthSelect Combobox Select Switch Segment input output'.split(
      ' '
    )
  )
  // Variante `grid`: nenhum call site a renderiza
  const EXCECOES = new Set(['components/forms/transaction/CategoryPicker.tsx: Categoria > div'])

  function childNames(node: ts.Node): string[] {
    if (ts.isJsxElement(node)) return [node.openingElement.tagName.getText()]
    if (ts.isJsxSelfClosingElement(node)) return [node.tagName.getText()]
    if (ts.isParenthesizedExpression(node)) return childNames(node.expression)
    if (ts.isJsxExpression(node)) return node.expression ? childNames(node.expression) : []
    if (ts.isConditionalExpression(node))
      return [...childNames(node.whenTrue), ...childNames(node.whenFalse)]
    return [ts.SyntaxKind[node.kind]]
  }

  function scan(file: string, source: string) {
    const violations: string[] = []
    let fields = 0
    const visit = (node: ts.Node) => {
      if (ts.isJsxElement(node) && node.openingElement.tagName.getText() === 'Field') {
        const label = node.openingElement.attributes.properties.find(
          (p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText() === 'label'
        )
        if (label) {
          fields++
          const where = `${file}: ${label.initializer?.getText().replace(/^"|"$/g, '')}`
          const children = node.children.filter(
            (c) => !(ts.isJsxText(c) && !c.text.trim()) && !(ts.isJsxExpression(c) && !c.expression)
          )
          if (children.length !== 1) violations.push(`${where} > ${children.length} filhos`)
          else
            for (const name of childNames(children[0]))
              if (!REPASSAM.has(name) && !EXCECOES.has(`${where} > ${name}`))
                violations.push(`${where} > ${name}`)
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX))
    return { fields, violations }
  }

  it('o scanner acusa irmão, Fragment e wrapper, e aceita controle direto', () => {
    const v = (children: string) =>
      scan('x.tsx', `const a = <Field label="L">${children}</Field>`).violations
    expect(v('<Select /><p>ajuda</p>')).toEqual(['x.tsx: L > 2 filhos'])
    expect(v('<><Input /></>')).toEqual(['x.tsx: L > JsxFragment'])
    expect(v('<div><input /></div>')).toEqual(['x.tsx: L > div'])
    expect(v('{a ? <Input /> : <div />}')).toEqual(['x.tsx: L > div'])
    expect(v('\n  {/* nota */}\n  <Input />\n')).toEqual([])
  })

  it('nenhum <Field label> de app/ e components/ foge da regra', () => {
    const results = globSync('{app,components}/**/*.tsx').map((f) =>
      scan(f, readFileSync(f, 'utf-8'))
    )
    // Varredura vazia deixaria o gate verde sem olhar nada
    expect(results.reduce((n, r) => n + r.fields, 0)).toBeGreaterThan(80)
    expect(results.flatMap((r) => r.violations)).toEqual([])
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
  // closest() fiel ao seletor: lê os atributos declarados e casa o seletor por atributo
  type Attrs = Record<string, string | undefined>
  const STATES: Record<string, Attrs | null> = {
    'lista-com-opcoes': { role: 'combobox', 'aria-expanded': 'true', 'data-open': 'true' },
    // painel "Nenhum resultado": aria-expanded é false de propósito (84a0c3a), o painel segue aberto
    'painel-sem-resultado': { role: 'combobox', 'aria-expanded': 'false', 'data-open': 'true' },
    fechado: { role: 'combobox', 'aria-expanded': 'false' },
    outro: null,
  }
  function target(kind: keyof typeof STATES) {
    const attrs = STATES[kind]
    return {
      closest: (sel: string) => {
        if (!attrs) return null
        const conds = [...sel.matchAll(/\[([\w-]+)="([^"]*)"\]/g)]
        return conds.every(([, k, v]) => attrs[k] === v) ? {} : null
      },
    }
  }
  function esc(t: unknown) {
    return { target: t, preventDefault: vi.fn() } as unknown as KeyboardEvent & {
      preventDefault: ReturnType<typeof vi.fn>
    }
  }

  it('Esc com o painel do combobox aberto (com opções ou "Nenhum resultado") mantém o dialog', () => {
    for (const k of ['lista-com-opcoes', 'painel-sem-resultado']) {
      const e = esc(target(k))
      keepOpenOnComboboxEscape(e)
      expect(e.preventDefault).toHaveBeenCalledOnce()
    }
  })

  it('Esc com o combobox fechado ou fora dele fecha normalmente', () => {
    for (const t of [target('fechado'), target('outro'), null]) {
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

describe('Combobox — Esc fecha só o painel e o foco fica no campo', () => {
  const source = readFileSync(join(process.cwd(), 'components/ui/combobox.tsx'), 'utf-8')
  it('aria-expanded segue condicionado à existência de opções (84a0c3a)', () => {
    expect(source).toContain('aria-expanded={isOpen && visibleOptions.length > 0}')
  })
  it('expõe data-open do painel e o case Escape não faz blur()', () => {
    expect(source).toContain("data-open={isOpen ? 'true' : undefined}")
    expect(source).not.toMatch(/\.blur\(\)/)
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
