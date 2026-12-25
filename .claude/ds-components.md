# DS Maré — Inventário de Componentes

> Fonte única de verdade. Referenciado por `CLAUDE.md` (via `@`) e lido pelo agente `ds-reviewer` no início de cada revisão. Ao adicionar um componente a `components/ui/`, atualize **apenas este arquivo**.
>
> Detalhes por componente, Recharts, Radix/vaul, layout e as **exceções aceitas da Regra 3** estão em `.claude/ds-gotchas.md`, que **não** carrega sozinho. Leia-o antes de: mexer em gráfico; criar ou alterar Dialog, Drawer, menu, Select, Combobox ou animação; montar hero, header, accordion ou toolbar; usar `Chip`, `Segment`, `Progress` ou checkbox; escrever valor arbitrário `[...]`; revisar componente do DS.

---

## Regras obrigatórias

1. **Um componente por arquivo** — nunca juntar dois primitivos independentes no mesmo arquivo
2. **Compostos usam primitivos do DS** — `Field` usa `<Label>`, `DeleteButton` usa `<Button>`, nunca HTML cru
3. **Zero valores arbitrários** — proibido `[...]` para tokens já existentes; usar apenas tokens de tipografia, cor, espaçamento, radius e sombra do `tailwind.config.ts`; `style={{}}` com `oklch(...)` é aceito só em painéis decorativos sem token equivalente. Tipografia nativa (`text-sm`), `rounded` sem sufixo e paleta nativa (`text-red-500`) falham em `__tests__/unit/ds-tokens.test.ts`
4. **Formulários usam `<Field>`** — nunca `<div> + <Label>` manual; `<Field>` já inclui label, hint e error

**Tokens rápidos:**
- Tipografia: `text-hero` `text-display` `text-h1`–`text-h3` `text-body-lg` `text-body` `text-field` `text-small` `text-caption` `text-label` `text-amount`; marca (só `/login`): `text-brand` (64px) `text-wordmark` (48px)
- Cores: `bg-bg-base` `bg-bg-surface` `bg-bg-input` `bg-bg-subtle` `bg-bg-muted` / `text-text-primary` `text-text-secondary` `text-text-tertiary` / `accent` `positive` `negative` `warning` / `border` `border-strong`
- Radius: `rounded-sm`(6) `rounded-md`(10) `rounded-lg`(16) `rounded-xl`(20) `rounded-full`
- Alturas interativas: `h-7` `h-8` `h-9` `h-11` `h-12` `h-14`
- Transições: `duration-fast`(120ms) `duration-base`(200ms)
- Focus ring: `focus:shadow-[0_0_0_3px_var(--ring-accent)]` em campos (`Input`, `Select`, `Dialog` close) — foco de mouse e teclado devem parecer iguais; `focus-visible:shadow-[0_0_0_3px_var(--ring-accent)]` em botões (`Button`) — `focus:` deixaria o anel grudado após todo clique de mouse, o que tende a levar a reintroduzir `outline-none` depois

**Formulários complexos:** extrair sub-componentes em `components/forms/<form>/` com `types.ts` para tipos compartilhados. Re-exports são proibidos — mover para `components/ui/` e atualizar imports.

---

## Hierarquia de camadas

Um componente que pertence a uma camada mais alta não pode "pular" uma camada inferior para usar HTML cru.

### Camada 1 — Primitivos
Sem dependências de outros componentes do DS.

`Label` `Input` `Textarea` `Badge` `Card` `HeroPanel` `Chip` `Button` `Switch` `Separator` `Progress`

### Camada 2 — Compostos
Importam e usam primitivos da Camada 1.

- `Field` → usa `<Label>`
- `CurrencyInput` → compartilha `inputBase` e `inputErrorCls` de `input.tsx`
- `Combobox` → usa `<Input>` + `<Button>`
- `MonthSelect` → usa `<Select>`
- `SummaryCard` `EmptyState` (`boxed`) → usam `<Card>`
- `Segment` `BudgetBar` `Section` `PageHeader` `PageLayout` → compostos sem dependência de primitivos externos

### Camada 3 — Modal / Complexo
Radix UI + primitivos.

- `Select` → Radix Select com composição completa
- `Dialog` → Radix Dialog
- `Drawer` → vaul + Radix
- `ResponsiveDialog` → `<Dialog>` (≥1024px) + `<Drawer>` (mobile) com header e corpo padronizados
- `DeleteButton` → `<Button>` + `<Dialog>` + `<Drawer>` (responsivo)
- `RowActions` → kebab menu com `<Dialog>`/`<Drawer>` interno
- `MultiselectDropdown` → Radix DropdownMenu com `CheckboxItem` e grupos opcionais; rodapé "Limpar"/"Todos" como `Item`
- `TxList` / `TxGroupHeader` / `TxItem` / `ListFooter` → sistema de lista complexo

---

## Tabela de inventário

| Arquivo              | Componente(s)                   | Props / Uso                                                                       |
| -------------------- | ------------------------------- | --------------------------------------------------------------------------------- |
| `button.tsx`         | `Button`                        | Variantes: `primary` `secondary` `outline` `ghost` `danger` `positive` `warning` `surface`; Tamanhos: `lg` `md` `sm` `xs` `icon` |
| `badge.tsx`          | `Badge`                         | Variantes: `positive` `negative` `accent` `warning` `muted`                      |
| `chip.tsx`           | `Chip`                          | Toggle com prop `active`                                                         |
| `input.tsx`          | `Input`                         | Prop `error` disponível; exporta `inputBase` e `inputErrorCls`                   |
| `textarea.tsx`       | `Textarea`                      | Prop `error` disponível                                                          |
| `label.tsx`          | `Label`                         | Padrão: `text-caption font-medium text-text-secondary`                           |
| `field.tsx`          | `Field`                         | Props: `label` `hint` `error` `required` — envolve qualquer campo de formulário e injeta `id`/`aria-*` no filho direto, que tem de ser **um só** controle — sem `<p>`, Fragment ou `<div>` no meio (controle próprio precisa declará-los e repassá-los). Campo obrigatório **sempre** passa `required`; opcional não leva marcação nenhuma — nunca "Opcional" em `hint` ou `placeholder` |
| `select.tsx`         | `Select` + primitivos Radix     | Mesmo height que Input (`h-12`); repassa `id`/`aria-*` do `<Field>` ao trigger |
| `currency-input.tsx` | `CurrencyInput`                 | Prop `error` disponível; `onValueChange?: (cents: number) => void` retorna centavos inteiros — converter com `(cents / 100).toFixed(2)` para obter string monetária; `preserveExplicitZero` para aceitar 0 como valor legítimo; `currency={false}` exibe só o número (sem `R$`) — usar em hero cards com prefixo separado |
| `month-select.tsx`   | `MonthSelect`                   | Select de mês em pt-BR (`formatMonthYear`); popula `FormData` via hidden input com `YYYY-MM`; props `name` `defaultValue` `error` `back` `forward` |
| `switch.tsx`         | `Switch`                        | Props: `label` `checked` `onChange` `disabled` — para toggles booleanos          |
| `card.tsx`           | `Card`                          | Superfície `rounded-lg` com borda + shadow-sm. Props: `padding` (`none` `sm` `md` `lg`) `bar` (barra no topo: `accent` `positive` `negative` `warning`) `as` (`div` `section` `article`). **Nunca** montar `rounded-lg border bg-bg-surface` à mão, exceto em link com hover próprio (`DashboardLinks`), `TxList` e conteúdo flutuante; variação vai por `className` (`cn()`) |
| `hero-panel.tsx`     | `HeroPanel`                     | Casco do painel hero com gradiente e texto branco. Prop `variant`: `blue` (dashboard, Parcelas; texto opaco) / `navy` (patrimônio, panorama; texto com opacidade mínima de 90%). Padding e conteúdo são da tela |
| `separator.tsx`      | `Separator`                     | `<div aria-hidden>`; prop `orientation`: `horizontal` (default) / `vertical`                   |
| `progress.tsx`       | `Progress`                      | Props: `value` `max` `indicatorClassName`; `className` dimensiona o container (ex: `h-1.5`); sem `aria-label`/`aria-labelledby` a barra é decorativa |
| `budget-bar.tsx`     | `BudgetBar`                     | Props: `current` `target` `label` `tone` (`ok`/`warn`/`over`/`accent`) `hint`    |
| `segment.tsx`        | `Segment`                       | Props: `options` `value` `onChange`; cada opção aceita `activeClassName` para cor ativa por item |
| `summary-card.tsx`   | `SummaryCard`                   | Props: `variant` (`balance`/`positive`/`negative`) `label` `amount` `footer` `icon` — rótulo + valor + rodapé; outra estrutura usa `<Card bar>`. `amount`/`footer` são `ReactNode`: em tela autenticada passar `<SensitiveAmount>`; a página pública `/e/[token]` passa string |
| `empty-state.tsx`    | `EmptyState`                    | Props: `icon` `title` `description` `action` `boxed`; `action?: ReactNode` — sempre passar `<Button>` diretamente (nunca objeto `{ label, onClick }`) |
| `section.tsx`        | `Section`                       | Props: `title` `action` `badge` (colado ao título) `size` (`sm` label caixa-alta, default / `lg` `text-h3`, usado no dashboard) `id` (âncora) `tabIndex` (`-1` no alvo de âncora, para o foco acompanhar o salto; link de fragmento é `<a>` nativo, nunca `<Link>`) — renderiza `<section>` |
| `page-header.tsx`    | `PageHeader`                    | Props: `title` `description` — cabeçalho de página                               |
| `page-layout.tsx`    | `PageLayout`                    | Wrapper com `space-y-8` para layout de página; `className` sobrescreve o ritmo (dashboard usa `space-y-5 lg:space-y-6`) |
| `combobox.tsx`       | `Combobox`                      | Props: `groups?` (agrupado) ou `options?` (flat), `value`, `onValueChange`, `placeholder`, `error?` — lista filtrada inline (sem dropdown flutuante); exporta `ComboboxOption` e `ComboboxGroup` |
| `delete-button.tsx`  | `DeleteButton`                  | Confirmação inline responsiva. **Nunca** criar botão de delete ad-hoc            |
| `row-actions.tsx`    | `RowActions`                    | Kebab menu (⋮). Props: `onEdit?` `onDelete?` (omitir remove o item do menu); `additionalActions?: Array<{label, icon?, onClick, variant?}>` renderizadas antes do separador Editar/Excluir; `triggerClassName` para override do hover em fundo colorido; requer `group` na div pai |
| `dialog.tsx`         | `Dialog` + sub-componentes      | Radix Dialog — usar em desktop (≥1024px); combinar com Drawer para responsivo |
| `drawer.tsx`         | `Drawer` + sub-componentes      | vaul Drawer — usar em mobile (<1024px); combinar com Dialog para responsivo      |
| `responsive-dialog.tsx` | `ResponsiveDialog` | Props: `open` `onOpenChange` `title` `className?` (DialogContent) `drawerClassName?` (DrawerContent) `drawerBodyClassName?` (default `px-4 pb-6`) `children` — padrão para todo modal de mutação; não repetir `useMediaQuery` + Dialog/Drawer à mão |
| `multiselect-dropdown.tsx` | `MultiselectDropdown`      | Props: `label` `options` `selected` `onChange` `className`; `MultiselectOption` tem `value` `label` `group?` (agrupa itens com separador e label) |
| `tx-list.tsx`        | `TxList` `TxGroupHeader` `TxItem` `ListFooter` | Sistema de lista de transações |

---

## Gotchas de tokens e utilitários

- Modificador de opacidade `/N` (ex: `text-negative-text/60`) **não funciona** com CSS vars opacas (`oklch(...)`) — usar `opacity-N` no elemento em vez disso
- Qualquer componente que aceita e forwarda `className`: **sempre** via `cn()` de `lib/utils/cn` — nunca template string ou concatenação manual; exceção: `CurrencyInput` usa `array.filter(Boolean).join(' ')` com `inputBase`/`inputErrorCls` (padrão legado aceito)
- `tabular-nums` obrigatório em qualquer elemento que exiba valor numérico em contexto de comparação (contagens, percentuais, totais — não só valores monetários)
- `text-negative` vs `text-negative-text` (idem `text-positive` vs `text-positive-text`): `text-negative` é vermelho vibrante para texto sobre fundo neutro (células de tabela, spans de valor, itens de dropdown) — `text-negative-text` é exclusivo para texto sobre fundo vermelho (ex: interior de `<Badge variant="negative">`); a nomeação `*-text` sempre indica "sobre fundo colorido"; usar `text-negative` em qualquer contexto de fundo neutro, inclusive `<td>` com valores de resgate/despesa
- Rótulo caixa-alta (título de `Section` `sm`, rótulo de KPI, `<th>`, grupo da Sidebar) é sempre **`text-label uppercase`**, sem `tracking-*`; `uppercase` sobre `text-caption` ou outro token é violação
- Qualquer `tracking-*` acumulado sobre token tipográfico é proibido — a regra de `tracking-wide` aplica-se igualmente a `tracking-widest`, `tracking-wider` etc.; todos sobrescrevem o letter-spacing configurado no token; para "caixa alta espaçada" usar `text-label uppercase`, que já tem o tracking
- `rounded` sem sufixo não é token DS válido — o menor border-radius permitido é `rounded-sm` (6px); `rounded` nativo Tailwind (4px) não consta na lista de tokens de border radius e será bloqueado pelo ds-reviewer
- Sub-grid de espaçamento permitido termina em `p-2.5` (10px): `p-3.5` (14px) é inválido — não está no grid de 4px nem na lista de sub-grid `p-0.5`/`p-1.5`/`p-2.5`
- `[grid-template-columns:...]` é valor arbitrário proibido — usar `flex` com `flex-1`/`flex-shrink-0` para layouts de 3-4 colunas com largura variável
- `transition` do Tailwind já inclui `border-color` e `box-shadow` no conjunto padrão — `transition-[border-color,box-shadow]` é valor arbitrário proibido; usar `transition` diretamente
- Alturas de elementos fixos (navbars, headers com `position: fixed/sticky`) devem usar classe Tailwind no grid de 4px, não `style={{ height: 'Xpx' }}` — a Regra 3 (zero valores arbitrários) aplica-se também a `style={}`, não só a `className`
- `h-auto` não é altura válida de controle interativo (`<Button>`, `SelectTrigger`): em toolbar usar `h-7`/`h-8` + `w-auto`; item de lista ghost usa `h-9 justify-start`
- Campo de digitação e `SelectTrigger` usam `text-field`, nunca `text-body`/`text-small`: abaixo de 16px o Safari do iOS dá zoom no foco
- Botão só de ícone precisa de `aria-label`, `aria-labelledby` ou `title` **na tag de abertura**
- Animação espacial (`zoom-*`, `slide-*`) **sempre** atrás de `motion-safe:`; `fade-*` e `animate-in/out` ficam sem guarda
- `ds-reviewer`: ao implementar múltiplos componentes novos numa sessão, executar **uma vez ao final** com todos os arquivos — não após cada arquivo individualmente
