# DS Maré — Inventário de Componentes

> Fonte única de verdade. Referenciado por `CLAUDE.md` (via `@`) e lido pelo agente `ds-reviewer` no início de cada revisão. Ao adicionar um componente a `components/ui/`, atualize **apenas este arquivo**.

---

## Regras obrigatórias

1. **Um componente por arquivo** — nunca juntar dois primitivos independentes no mesmo arquivo
2. **Compostos usam primitivos do DS** — `Field` usa `<Label>`, `DeleteButton` usa `<Button>`, nunca HTML cru
3. **Zero valores arbitrários** — proibido `[...]` para tokens já existentes; usar apenas tokens de tipografia, cor, espaçamento, radius e sombra do `tailwind.config.ts`; `style={{}}` com `oklch(...)` é aceito só em painéis decorativos sem token equivalente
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

`Label` `Input` `Textarea` `Badge` `Card` `Chip` `Button` `Switch` `Separator` `Progress`

### Camada 2 — Compostos
Importam e usam primitivos da Camada 1.

- `Field` → usa `<Label>`
- `CurrencyInput` → compartilha `inputBase` e `inputErrorCls` de `input.tsx`
- `Combobox` → usa `<Input>` + `<Button>`
- `MonthSelect` → usa `<Select>`
- `Segment` `BudgetBar` `EmptyState` `SummaryCard` `Section` `PageHeader` `PageLayout` → compostos sem dependência de primitivos externos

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
| `field.tsx`          | `Field`                         | Props: `label` `hint` `error` `required` — envolve qualquer campo de formulário; clona `id`, `aria-describedby`, `aria-invalid` e `aria-required` (`!!required`) no filho direto — controle com interface fechada (como `CurrencyInput`) precisa declarar e repassar cada um. Campo obrigatório **sempre** passa `required` (renderiza `*`); opcional não leva marcação nenhuma — nunca "Opcional" em `hint` ou `placeholder` |
| `select.tsx`         | `Select` + primitivos Radix     | Mesmo height que Input (`h-12`); `Select` repassa `id`/`aria-describedby`/`aria-invalid`/`aria-required` (injetados pelo `<Field>`) ao `SelectTrigger` via context — o Root do Radix não renderiza DOM. Prop explícita no trigger vence |
| `currency-input.tsx` | `CurrencyInput`                 | Prop `error` disponível; `onValueChange?: (cents: number) => void` retorna centavos inteiros — converter com `(cents / 100).toFixed(2)` para obter string monetária; `preserveExplicitZero` para aceitar 0 como valor legítimo; `currency={false}` exibe só o número (sem `R$`) — usar em hero cards com prefixo separado |
| `month-select.tsx`   | `MonthSelect`                   | Select de mês em pt-BR (`formatMonthYear`); popula `FormData` via hidden input com `YYYY-MM`; props `name` `defaultValue` `error` `back` `forward` |
| `switch.tsx`         | `Switch`                        | Props: `label` `checked` `onChange` `disabled` — para toggles booleanos          |
| `card.tsx`           | `Card`                          | Prop `padding`: `none` `sm` `md` `lg`; superfície com borda + shadow-sm          |
| `separator.tsx`      | `Separator`                     | `<div aria-hidden>`; prop `orientation`: `horizontal` (default) / `vertical`                   |
| `progress.tsx`       | `Progress`                      | Props: `value` `max` `indicatorClassName`; `className` dimensiona o container (ex: `h-1.5`, `w-12 lg:w-20 flex-shrink-0`); sem `aria-label`/`aria-labelledby` a barra é decorativa (`aria-hidden`, sem `role`); com nome vira `progressbar` com `aria-valuenow` limitado a `[0, max]` |
| `budget-bar.tsx`     | `BudgetBar`                     | Props: `current` `target` `label` `tone` (`ok`/`warn`/`over`/`accent`) `hint`    |
| `segment.tsx`        | `Segment`                       | Props: `options` `value` `onChange`; cada opção aceita `activeClassName` para cor ativa por item |
| `summary-card.tsx`   | `SummaryCard`                   | Props: `variant` (`balance`/`positive`/`negative`) `label` `amount` `footer` `icon` — `amount`/`footer` são `ReactNode`: em tela autenticada passar `<SensitiveAmount>`; a página pública `/e/[token]` passa string |
| `empty-state.tsx`    | `EmptyState`                    | Props: `icon` `title` `description` `action` `boxed`; `action?: ReactNode` — sempre passar `<Button>` diretamente (nunca objeto `{ label, onClick }`) |
| `section.tsx`        | `Section`                       | Props: `title` `action` `badge` (colado ao título) `size` (`sm` label caixa-alta, default / `lg` `text-h3`, usado no dashboard) `id` (âncora) — renderiza `<section>` |
| `page-header.tsx`    | `PageHeader`                    | Props: `title` `description` — cabeçalho de página                               |
| `page-layout.tsx`    | `PageLayout`                    | Wrapper com `space-y-8` para layout de página; `className` sobrescreve o ritmo (dashboard usa `space-y-5 lg:space-y-6`) |
| `combobox.tsx`       | `Combobox`                      | Props: `groups?` (agrupado) ou `options?` (flat), `value`, `onValueChange`, `placeholder`, `error?` — lista filtrada inline (sem dropdown flutuante); exporta `ComboboxOption` e `ComboboxGroup` |
| `delete-button.tsx`  | `DeleteButton`                  | Confirmação inline responsiva. **Nunca** criar botão de delete ad-hoc            |
| `row-actions.tsx`    | `RowActions`                    | Kebab menu (⋮). Props: `onEdit?` `onDelete?` (omitir remove o item do menu); `additionalActions?: Array<{label, icon?, onClick, variant?}>` renderizadas antes do separador Editar/Excluir; `triggerClassName` para override do hover em fundo colorido; requer `group` na div pai |
| `dialog.tsx`         | `Dialog` + sub-componentes      | Radix Dialog — usar em desktop (≥1024px); combinar com Drawer para responsivo. `DialogContent`/`DrawerContent` ignoram o Esc quando o foco está num `[role=combobox][aria-expanded=true]` (`keepOpenOnComboboxEscape`) — o Esc fecha só a lista |
| `drawer.tsx`         | `Drawer` + sub-componentes      | vaul Drawer — usar em mobile (<1024px); combinar com Dialog para responsivo      |
| `responsive-dialog.tsx` | `ResponsiveDialog` | Props: `open` `onOpenChange` `title` `className?` (DialogContent) `drawerClassName?` (DrawerContent) `drawerBodyClassName?` (default `px-4 pb-6`) `children` — padrão para todo modal de mutação; não repetir `useMediaQuery` + Dialog/Drawer à mão |
| `multiselect-dropdown.tsx` | `MultiselectDropdown`      | Props: `label` `options` `selected` `onChange` `className`; `MultiselectOption` tem `value` `label` `group?` (agrupa itens com separador e label); "Limpar"/"Todos" no rodapé são `DropdownMenu.Item` (`asChild` + `<Button>`), alcançáveis por seta/End; opções são `DropdownMenu.CheckboxItem` com caixa desenhada (`ItemIndicator`), **nunca** `<input type="checkbox">` dentro do item — o checkbox nativo rouba o foco do roving focus e mata setas/Tab (#243). Altura limitada a `--radix-dropdown-menu-content-available-height`: a lista rola e o rodapé fica fixo |
| `tx-list.tsx`        | `TxList` `TxGroupHeader` `TxItem` `ListFooter` | Sistema de lista de transações |

---

## Gotchas de tokens e utilitários

- `twMerge` (em `lib/utils/cn.ts`) está configurado com `extendTailwindMerge` para reconhecer os tokens customizados de tipografia — sobreposições como `text-display` sobre `text-body` funcionam corretamente
- Modificador de opacidade `/N` (ex: `text-negative-text/60`) **não funciona** com CSS vars opacas (`oklch(...)`) — usar `opacity-N` no elemento em vez disso
- `bg-bg-input` não é gerado pelo Tailwind JIT (conflito com token shadcn `input:` na raiz do `colors`); a classe está declarada manualmente em `globals.css` via `@layer utilities` — não remover
- `SelectTrigger` (Radix) renderiza como `<button>`, que tem background cinza nativo do browser — sempre incluir `bg-bg-input` explicitamente no trigger
- Qualquer componente que aceita e forwarda `className`: **sempre** via `cn()` de `lib/utils/cn` — nunca template string ou concatenação manual; exceção: `CurrencyInput` usa `array.filter(Boolean).join(' ')` com `inputBase`/`inputErrorCls` (padrão legado aceito)
- `tabular-nums` obrigatório em qualquer elemento que exiba valor numérico em contexto de comparação (contagens, percentuais, totais — não só valores monetários)
- `[grid-template-columns:...]` é valor arbitrário proibido — usar `flex` com `flex-1`/`flex-shrink-0` para layouts de 3-4 colunas com largura variável
- `ds-reviewer`: ao implementar múltiplos componentes novos numa sessão, executar **uma vez ao final** com todos os arquivos — não após cada arquivo individualmente
- Hero com 4 colunas + sidebar visível: usar `grid-cols-1 md:grid-cols-2 xl:grid-cols-4` — `lg:grid-cols-4` a 1024px deixa ~148px por coluna, insuficiente; no `xl:` (1280px) cada coluna tem ~250px; valor principal com `text-hero xl:text-h1 2xl:text-hero`
- Botões de ação em headers de seção/card: envolver o label em `<span className="hidden sm:inline">` para icon-only abaixo de 640px; posicionar o botão no header com `lg:hidden` (não solto após a lista)
- Accordion header com badge + valor à direita: nome deve usar `<span className="block truncate">` para não quebrar linha; badge de status vai na linha do subtítulo (substituindo barra de progresso) — não inline com o nome
- Labels de seção em `flex justify-between`: adicionar `whitespace-nowrap` no label esquerdo; texto secundário verboso (ex: "· ordenados por valor") em `<span className="hidden md:inline">` para sumir em mobile
- `select-none` em componentes de navegação (`BottomNav`, `Sidebar`) previne seleção de texto acidental ao clicar em itens de nav
- Rótulo caixa-alta (título de `Section` `sm`, rótulo de KPI, cabeçalho de tabela, grupo da Sidebar) é **`text-label uppercase`** e nada mais: o token já traz o `letterSpacing` de 0.06em pensado para caixa-alta, e `uppercase` não sobrescreve nenhuma propriedade dele (o token não define caixa). É o padrão do código e da referência de design (handoff do dashboard). Rótulo de KPI **acima** do valor também é caixa-alta; `<th>` com `text-label` sem `uppercase` falha `__tests__/unit/th-label-caixa-alta.test.ts` (#205). Metadado **abaixo** do valor (`InstallmentGroupCard`) e rótulo do `HeroAmountCard` ficam fora até decisão humana (#205). `text-caption` **não** tem tracking próprio (só tamanho e line-height) e não serve para esse papel
- Seletores de filho `[&>svg]:h-N [&>svg]:w-N [&>svg]:text-*` para estilizar SVGs filhos sem exigir que callers os estilizem — aceitos como funcionais (mesmo padrão de `[&>span]:line-clamp-1`); não são violação da Regra 3
- `SelectTrigger` em contextos compactos (toolbar, pill): usar `h-7`/`h-8` + `w-auto` via `className` — nunca `h-auto`, que não é altura válida de controle interativo (Regra 3); a proibição de `h-auto` estende-se a qualquer `<Button>` — itens de lista ghost usam `h-9 justify-start` sem padding vertical extra
- `SelectContent` do DS já encapsula `SelectPrimitive.Portal` internamente — não adicionar `Portal` separado ao usar o DS `Select`; props `sideOffset` e `align` passam via `...props` para `SelectPrimitive.Content`
- Sub-grid de espaçamento permitido termina em `p-2.5` (10px): `p-3.5` (14px) é inválido — não está no grid de 4px nem na lista de sub-grid `p-0.5`/`p-1.5`/`p-2.5`
- `Chip` aceita `className` para adaptar shape em toolbars: `rounded-md border text-caption h-8` transforma o pill padrão em chip retangular compacto; use `Chip` quando todos os itens têm a mesma cor active — para cores active variáveis por item, usar raw `<button>`
- `transition` do Tailwind já inclui `border-color` e `box-shadow` no conjunto padrão — `transition-[border-color,box-shadow]` é valor arbitrário proibido; usar `transition` diretamente
- `DrawerContent` não tem padding horizontal próprio: ao exibir formulário dentro de `Drawer`, envolver o conteúdo com `<div className="px-4 pb-6">` (horizontal padding + bottom padding)
- `text-negative` vs `text-negative-text`: `text-negative` é vermelho vibrante para texto sobre fundo neutro (células de tabela, spans de valor, itens de dropdown) — `text-negative-text` é exclusivo para texto sobre fundo vermelho (ex: interior de `<Badge variant="negative">`); a nomeação `*-text` sempre indica "sobre fundo colorido"; usar `text-negative` em qualquer contexto de fundo neutro, inclusive `<td>` com valores de resgate/despesa
- Gráficos Recharts com estado vazio: usar `h-56` (224px) no container do estado vazio e `height={224}` no `ResponsiveContainer` para alinhar sem valor arbitrário; `borderRadius` em `contentStyle` do `Tooltip` deve seguir tokens: `'10px'` = `rounded-md`, `'16px'` = `rounded-lg`
- Listas de multi-select com checkboxes **fora de menu** (ex: `OpenChargesPicker`): usar `<input type="checkbox" className="accent-accent">` dentro de `<Label>` do DS (nunca `<label>` HTML — viola Regra 4 mesmo sem ser um campo `<Field>`); o DS não tem primitivo `Checkbox`; `<Switch>` não substitui checkbox em multi-select (Switch é toggle binário único). Dentro de `DropdownMenu` é o contrário: o elemento focável é o item, então usar `DropdownMenu.CheckboxItem` (ver `MultiselectDropdown`)
- Qualquer `tracking-*` acumulado sobre token tipográfico é proibido — a regra de `tracking-wide` aplica-se igualmente a `tracking-widest`, `tracking-wider` etc.; todos sobrescrevem o letter-spacing configurado no token; para "caixa alta espaçada" usar `text-label uppercase`, que já tem o tracking
- Alturas de elementos fixos (navbars, headers com `position: fixed/sticky`) devem usar classe Tailwind no grid de 4px, não `style={{ height: 'Xpx' }}` — a Regra 3 (zero valores arbitrários) aplica-se também a `style={}`, não só a `className`
- `uppercase` sobre `text-caption` (ou qualquer token que não seja `text-label`) é violação — rótulo caixa-alta é sempre `text-label uppercase`; misturar os dois fazia o mesmo papel de rótulo de KPI sair em 11px e 12px na mesma página (`/parcelas`, corrigido em 2026-10-10)
- Barra colorida 1px no topo de cards customizados: adicionar `relative overflow-hidden` ao container e `before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-{color}` — replica o accent visual do `SummaryCard` sem precisar estender o componente DS
- Badges de comparação com ícone direcional (`<ChevronUp className={cn('h-3 w-3', pct < 0 && 'rotate-180')} strokeWidth={3} />`): usar `Math.abs(Math.round(pct))%` no texto — o ícone já carrega a direção; `fmtPct` (que adiciona `+`/`-`) é redundante e visualmente poluído quando há ícone
- `Progress` implica "progresso em direção a algo" — usar somente quando há um target claro e autoexplicativo sem legenda; se o usuário precisar de legenda para entender a barra, ela não está comunicando sozinha e deve ser removida
- `rounded` sem sufixo não é token DS válido — o menor border-radius permitido é `rounded-sm` (6px); `rounded` nativo Tailwind (4px) não consta na lista de tokens de border radius e será bloqueado pelo ds-reviewer
- Recharts `<Bar>` com `<Cell>` não expõe cor à `<Legend>` nativa (Recharts lê a prop `fill` do `<Bar>`, não dos `<Cell>` filhos) — substituir `<Legend>` por componente customizado com `content` prop: usar `<span>` coloridos para séries de barra e `<svg><line>` sólida/tracejada para séries de linha
- Recharts `ComposedChart` transição linha sólida→tracejada: incluir o mês de junção em ambas as séries com o mesmo valor (âncora visual para manter continuidade no render) e suprimir a entrada duplicada no `Tooltip` retornando `['', '']` no `formatter` quando `props.payload?.isCurrent`
- Recharts dual Y-axis: **todos** os filhos do `ComposedChart` precisam de `yAxisId` explícito — incluindo `ReferenceLine`; omitir causa runtime error "Could not find yAxis by id '0' [number]. Available ids are: left,right"
- Recharts dual Y-axis para combo fluxo+estoque (ex: barras mensais + linha acumulada): usar `yAxisId="left"` nas barras e `yAxisId="right"` na linha; colorir os ticks do eixo direito com `tick={{ fill: COLOR }}` para associação visual sem precisar de label textual rotacionado
- Recharts `tick={{ fontSize: N }}` inline: usar `fontSize: 12` para alinhar com o token `text-caption` (12px) — `fontSize: 11` é valor arbitrário fora do DS
- `.toUpperCase()` em string passada como prop equivale à classe CSS `uppercase` — aplica-se a mesma restrição sobre `text-caption` (iniciais de avatar não são rótulo e ficam de fora); o ds-reviewer não detecta automaticamente por ser JS e não CSS, então a verificação deve ser feita manualmente
- `Combobox` usa lista inline (não `position: absolute` nem portal) para evitar clipping em containers `overflow-y-auto` como Dialog/Drawer — se dropdown flutuante for necessário, instalar `@radix-ui/react-popover` (perguntar antes) ou usar `createPortal` com posicionamento fixed via `getBoundingClientRect`
- `onMouseDown={(e) => { e.preventDefault(); handler() }}` em itens de lista de dropdown custom: `preventDefault()` impede o `onBlur` do input pai de fechar a lista antes do click ser processado — padrão obrigatório em qualquer dropdown sem Radix
- `Segment` é para conjuntos pequenos e fixos (≤4 opções previsíveis); para filtros com N dinâmico/crescente (ex: meses com histórico acumulado), usar `Select` — `Segment` usa `inline-flex` sem wrap e transborda horizontalmente em dialogs; corrigir com `className="w-full"` quando usado dentro de Dialog ou Drawer
- Retorno de foco ao fechar dialog: o Radix só devolve o foco ao `<DialogTrigger>` do próprio Root, e o repo abre dialog por estado (botão solto) — `DialogContent` lembra `document.activeElement` no `onOpenAutoFocus` e o devolve no `onCloseAutoFocus` (se `isConnected`). `RowActions` não abre dialog no `onSelect` (o item de menu focado some): guarda a ação num ref e a executa no `onCloseAutoFocus` do menu, depois de focar o kebab. Gate: `__tests__/unit/row-actions.test.ts` (#212)
- Confirmação destrutiva em `Dialog`: "Cancelar" vem **antes** de "Excluir" no DOM — o Radix foca o primeiro focável ao abrir, e Enter acidental excluiria. No `Drawer` a ordem visual (Excluir em cima) é livre: o vaul não foca nada ao abrir (`autoFocus` default `false`)
- `DialogContent` já tem teto de altura `max-h-[calc(100dvh-2rem)]` + `overflow-y-auto` — todos os dialogs rolam internamente quando o conteúdo excede a viewport; não envolver o form em wrapper de scroll próprio nem cortar conteúdo manualmente. O `max-h-[calc(100dvh-2rem)]` é valor arbitrário aceito pelo ds-reviewer: o DS não tem token de altura viewport-relative e `max-h-screen` nativo usa `100vh` (não `dvh`) sem subtrair o gutter — `calc()` é a única forma (exceção da Regra 3 análoga aos casos `oklch`/`color-mix`)
- Conteúdo flutuante do Radix (`SelectContent`, `DropdownMenu.Content` do `MultiselectDropdown`) limita a altura ao espaço até a borda da tela via `max-h-[var(--radix-…-content-available-height)]` (no `SelectContent`, `max-h-[min(24rem,var(--radix-select-content-available-height))]`, mantendo o teto de 384px), com a lista rolando dentro. Valor arbitrário aceito pelo ds-reviewer, exceção da Regra 3 análoga ao `max-h-[calc(100dvh-2rem)]` do `DialogContent`: a altura disponível só existe nessa CSS var que o Radix mede em runtime, e `max-h-96` fixo passa da tela no mobile com teclado aberto. Menu novo com lista que cresce com os dados do usuário precisa do mesmo teto. Gate: `__tests__/unit/menu-altura-disponivel.test.ts`
- Painel decorativo com texto branco nos **dois** temas (ex: `BalanceHero`): o gradiente parte do accent do tema **claro** fixo (`oklch(50% 0.14 230)`), não de `var(--accent)` — no escuro o token sobe para 58% e o branco por cima cai abaixo de 4,5:1; `--text-inverse` também não serve (quase preto no escuro, reprova contra a ponta de 45% do gradiente). O texto é branco **opaco** (`white/80`/`white/85` reprovavam nos rótulos de 11–13px) e o realce radial claro entra no cálculo (pior caso: parada mais clara ⊕ realce ≤ 0,08 ≥ 4,5:1); gate em `focus-ring-contrast.test.ts`. É a exceção `style={{}}` + `oklch` da Regra 3
- Campo de digitação (`Input`, `Textarea`, `CurrencyInput`, `Combobox`, `<input>` com `inputBase`) e `SelectTrigger` usam `text-field`, nunca `text-body`/`text-small`: o Safari do iOS dá zoom no foco de campo abaixo de 16px e o layout desloca. `text-field` é `var(--text-field)` — 16px abaixo de `lg`, 14px a partir dele (`globals.css`) — e está no grupo `font-size` do `cn()`, então override do chamador (`text-display` do `HeroAmountCard`) o remove inteiro; um par `text-body-lg lg:text-body` não seria removido e venceria no desktop. Trigger compacto de toolbar (`h-8 text-small`) pode ficar abaixo de 16px: é `<button>`, não dá zoom. Nunca resolver travando o zoom no viewport (`maximum-scale`/`user-scalable=no`). Gate: `__tests__/unit/campo-fonte-mobile.test.ts`
- Botão só de ícone (`<button>`/`<Button>` cujo corpo são só componentes auto-fechados) precisa de `aria-label`, `aria-labelledby` ou `title` **na tag de abertura** — rótulo no ícone não conta. Gate repo-wide em `__tests__/unit/a11y-nomes-acessiveis.test.ts` (#131) varre `components/` e `app/` e lista `arquivo:linha`; ícone dentro de expressão (`{a ? <X /> : <Y />}`) escapa dele, então rotular na mão nesse caso
- Animação espacial em primitivo (`zoom-*`, `slide-*` do tailwindcss-animate) **sempre** atrás de `motion-safe:`; `fade-*` e `animate-in/out` ficam sem guarda — sob reduce o overlay ainda entra com fade (reduzir, não zerar) e o Radix continua tendo o `animationend` que desmonta o conteúdo. Exceção: os `slide-*-1/2` do `DialogContent` **não** são movimento — os keyframes `enter`/`exit` substituem o `transform` do elemento e esses tokens só fazem o quadro inicial coincidir com a posição centrada; guardá-los faz o dialog pular 50% sob reduce. Quem sobrescreve a posição do `DialogContent` (sheet do `BottomNav`, repouso em `translate-y-0`) precisa zerar o deslocamento herdado com `motion-reduce:…slide-in-from-top-0`. Drawer do vaul: override em `app/globals.css` troca o slide por fade. `scrollIntoView` com `smooth` condiciona a `matchMedia('(prefers-reduced-motion: reduce)')`. Gate: `__tests__/unit/reduced-motion.test.ts`
