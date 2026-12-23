# Modern Web Guidance × Maré — análise de lacunas

Data: 2026-12-01. Fonte: 32 guias de [Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance) (`modern-web-guidance@1.0.3`, `retrieve`), cruzados com o código por leitura. **Nada foi reproduzido em navegador ou leitor de tela** — itens marcados *(inferido)* vêm de leitura do código do Radix/vaul/sonner em `node_modules`; os marcados *(conferido)* tiveram o trecho relido na consolidação.

Classificação: **A** = já alinhado · **B** = melhoria sem trocar biblioteca · **C** = exige trocar a base.

## Conclusão

- A maior parte do ganho está em **B**: a11y de formulário, movimento, tema escuro no PWA, tabelas no mobile. Tudo P/M dentro da base atual.
- **Não migrar Radix/vaul para `<dialog>`/`popover` nativos agora.** Radix já entrega o que os guias pedem (inert, focus trap, Esc, devolução de foco, scroll lock com iOS). As peças nativas que fariam diferença não têm Safari (`closedby`, `overscroll-behavior` no backdrop) ou só existem no Chrome (`focusgroup`, `overlay`), e o drawer arrastável não tem equivalente nativo.
- `legacy-scan` (52 regras determinísticas) achou só 4 trocas cosméticas `slice().reverse()` → `toReversed()` — descartadas (`tsconfig` `target: ES2017`, ganho nulo).

## Prioridade sugerida

Estado em 2026-12-01: 9 dos 10 itens mergeados; o 7 está aberto na #255.

| # | Item | Área | Custo | Estado |
|---|------|------|-------|--------|
| 1 | Erro do valor no card principal é invisível | Forms | P | #248 |
| 2 | `Select` do DS não recebe `id`/aria do `Field` (~14 sites sem label) | Forms/a11y | P/M | #248 |
| 3 | Confirmação de exclusão foca "Excluir" primeiro | Overlays | P | #248 |
| 4 | Esc no `Combobox` aberto fecha o dialog inteiro | Overlays | P | #248 |
| 5 | `prefers-reduced-motion` ignorado no app logado | Motion | P/M | #251 |
| 6 | Input 14px → zoom do iOS a cada foco | Forms | P | #254 |
| 7 | Foco no 1º campo inválido + limpar erro no `onChange` + `aria-required` | Forms/a11y | M | aberto (#255) |
| 8 | `theme-color` fixo azul no tema escuro | Tema/PWA | P | #252 |
| 9 | `WithdrawalTable` corta a coluna de ações no mobile | Tabelas | P | #253 |
| 10 | Menus/Select sem teto de altura do viewport | Overlays | P | #250 |

## Formulários e acessibilidade

**1. Erro do valor nunca é exibido** — B, P *(conferido)*
`HeroAmountCard.tsx:76,98,122` passa só `error={!!errors.amount}` (booleano) e nenhum texto; o `border-0` dos inputs anula a borda vermelha. Investimento com aporte e rendimento vazios: o `refine` com `path: ['amount']` (`lib/validations/investments.ts`) vira `setErrors` e a tela não muda. O `_root` de `formatZodErrors` também não é renderizado em lugar nenhum. Guia: `accessible-error-announcement`.

**2. `Field` + `Select`: label e erro não chegam ao controle** — B, P/M *(conferido)*
`field.tsx:25-30` injeta `id`/`aria-describedby`/`aria-invalid` via `cloneElement` no filho direto; quando o filho é `<Select>` (= `SelectPrimitive.Root`, `select.tsx:9`), o Root ignora. O `<Label htmlFor>` aponta para id inexistente e o leitor de tela lê só o valor ("Nubank"). ~14 sites, ex.: `TransactionForm` (Tipo de investimento, Conta/Cartão), `ResgateFields`, `AccountDialog`, `CategoryDialog` (também o `<input type="color">`), `InstallmentGroupEditDialog`, `WithdrawalDialog`, `FaturaPaymentDialog`, `FeedbackDialog`. `MonthSelect` e `Combobox` já repassam corretamente. Correção única: o `Select` do DS repassar `id`/aria para o `SelectTrigger`. Guia: `accessibility §7`, `forms §2`.

**6. Fonte de input < 16px** — B, P
`inputBase` usa `text-body` (14px, `input.tsx:4`); no iOS cada foco em Input/Combobox/Select dá zoom e desloca o layout. Mexe no visual do DS. Guia: `forms §5`.

**7. Ciclo de erro** — B, M
Nenhum form move o foco ao falhar (zero `.focus(`); nenhum `aria-live`/`role="alert"` para erros de campo; erro só some no próximo submit. `Field` com `required` só desenha `*` (sem `aria-required`, `*` sem `aria-hidden`). Mistura de balão nativo (`required` em alguns inputs, sem `noValidate`) com mensagem do Zod nos demais. Guias: `required-field-feedback`, `validate-input-after-interaction`.

Menores (B, P): telefone em `PersonDialog` sem `type="tel"` (não usar `autocomplete`, são dados de terceiros); valor principal (`HeroAmountCard`) sem label — nome acessível vira o placeholder "0,00"; stepper de parcelas com botões −/+ sem `aria-label`; `SplitSection` só rotula a 1ª linha; `Switch` sem `role="switch"`; `Segment`/chips como `aria-pressed` em vez de `radiogroup` (M, ganho baixo); `textarea` com `resize-none` (candidato a `field-sizing: content`, Newly available 2026-06).

Já alinhados: `CurrencyInput` com `inputMode="numeric"`; `aria-invalid`/`aria-describedby` no `Field` para inputs simples; checkboxes com `<Label>` + `accent-accent`.

## Overlays e menus

**3. Foco inicial na ação destrutiva** — B, P *(conferido)*
`row-actions.tsx` renderizava "Excluir" antes de "Cancelar" no Dialog de desktop; o Radix foca o primeiro focável → Enter acidental exclui. Correção: reordenar (mesma ordem do `DeleteButton`). O drawer **não** tem o problema — a análise inicial errou: o vaul faz `preventDefault` no `onOpenAutoFocus` por padrão e não foca nada. Guia: `dialog`.

**4. Esc no Combobox fecha o formulário** — B, P *(inferido; conferido o handler)*
`combobox.tsx:143-146` trata Esc só fechando a lista; o Radix escuta Esc em `document` na fase de captura, então o dialog/drawer do `TransactionForm` fecha junto e o lançamento é perdido. Afeta `CategoryPicker`, `TripPicker`, `SplitSection`. Correção: `onEscapeKeyDown` no `DialogContent`/`DrawerContent` com `preventDefault()` quando o alvo é `[role=combobox][aria-expanded=true]`. Guia: `light-dismiss-a-dialog`.

**10. Menus sem teto de altura** — B, P *(conferido em multiselect)*
`multiselect-dropdown.tsx:66` sem `max-h`/`overflow-y-auto` — filtro de categorias do Histórico (~17+ itens) pode passar do viewport com o rodapé "Limpar/Todos" inalcançável. `select.tsx` usa `max-h-96` fixo (o `MonthSelect` tem 25 opções; com teclado aberto no mobile 384px pode não caber). Correção: `max-h-[var(--radix-…-content-available-height)]` — precisa virar exceção registrada no `ds-components.md` (mesmo caso do `calc()` do Dialog). Guia: `viewport-aware-dropdowns`.

Outros B:
- **Form sujo fecha por toque no backdrop/Esc/arrasto** — nenhum `onInteractOutside`/`dismissible` no projeto. Prop `preventDismiss` no `ResponsiveDialog`; consumidor decide o "sujo". M.
- **Toast com modal aberto** — `<Toaster>` fora do portal recebe `aria-hidden` do `hideOthers` do Radix, então o live region provavelmente não é anunciado *(inferido)*. Ex.: `CobrancaDialog` "Mensagem copiada!". Preferir feedback inline (como `CopyPixButton`) ou disparar depois do fechamento. P/M.
- `drawer.tsx:9` `shouldScaleBackground` sem `[vaul-drawer-wrapper]` no app — no-op. Remover o default. P.

Já alinhados: semântica modal, scroll lock (Radix `RemoveScroll` + vaul cobre iOS, o CSS do guia não cobre Safari), colisão de lado dos menus.

C (não fazer agora): `<dialog>`/`popover`/`commandfor` no lugar de Radix Dialog/DropdownMenu; `appearance: base-select` no lugar de Radix Select (sem Firefox, perde o picker nativo no mobile).

## Tema, tipografia, movimento, tabelas, PWA

**5. `prefers-reduced-motion`** — B, P/M
O app logado não trata a preferência; só marketing e `/login` (`TideChart`, `TideCanvas`). Sem guarda: `dialog.tsx:37` (zoom + slide), `select.tsx:84-87`, `BottomNav.tsx` (sheet), `segment.tsx` (`scrollIntoView` smooth incondicional), drawer do vaul (sem suporte no dist). `motion-safe:` nas classes; `matchMedia` no `segment`. Todo registro passa por Dialog/Drawer, então é o item de maior alcance desta área. Guias: `motion`, `animate-to-from-top-layer`.

**8. `theme-color` fixo** — B, P *(conferido)*
`app/layout.tsx:91` `themeColor: '#006fa3'` e `manifest.ts:13-14` fixos: no escuro, barra de status do Android/título do PWA azul vivo sobre app quase preto. `viewport.themeColor` com `media` segue só o tema do sistema, não o toggle do next-themes (classe) — atualizar a `<meta name="theme-color">` num efeito do `ThemeProvider`. Splash do manifest continua uma cor só (limitação do formato). Item fora dos guias; motivado por `dark-mode`.

**9. Tabelas largas no mobile** — B, P *(conferido)*
`WithdrawalTable.tsx:34-35` (`min-w-[480px]`, 6 colunas) é renderizada no mobile (`investimentos/page.tsx:210`): o kebab de editar/excluir fica fora da tela. `ComparisonTable.tsx` (landing) idem com a coluna "Maré". Correção: lista mobile no padrão do `PanoramaTable` (que já é alinhado), ou 1ª coluna `sticky` + wrapper `tabIndex={0} role="region" aria-label`. Guia: `responsive-table`.

Outros B:
- `deriveBgColor` (`lib/utils/color.ts`) mistura 12% com **branco** fixo → tile quase branco no escuro (`InvestmentTypeCard`, `InvestmentTypeAccordion`). `color-mix(in oklab, <cor> 12%, var(--bg-surface))` acompanha o tema. P/M.
- Tokens de fonte em `px` (`tailwind.config.ts`) → não respeitam o tamanho de fonte padrão do navegador; conversão para `rem` é idêntica a 16px mas tem risco visual. P.
- `PageHeader` sem `text-balance`/`text-pretty` (landing já usa). P.
- Manifest sem `id` explícito — usar `'/dashboard'` (o valor implícito atual) para não duplicar instalações; confirmar antes. P. Botão de instalar via `beforeinstallprompt`: M, só Chromium.
- `scrollbar-color`/`accent-color` globais ligados aos tokens: cosmético. P.

Já alinhados: `color-scheme` via next-themes (`enableColorScheme`), landing/offline forçando claro; fallback métrico de fonte do `next/font` (CLS 0 medido); `tabular-nums`; contraste com gate de teste; `NetworkOnly` no SW é decisão de privacidade, não lacuna.

## Próximo passo

Os itens que mudam convenção do DS (2, 6, 10 e motion) já entraram como regra em `.claude/ds-components.md` nos próprios PRs (os detalhes estão hoje em `.claude/ds-gotchas.md`). Falta o item 7 (#255). Os itens "Outros B" e "Menores" seguem sem dono: o de maior valor é o `preventDismiss` em formulário sujo. Fora da análise e também sem dono: `ComparisonTable` da landing no mobile e `DestinationBadge` do `WithdrawalTable`, que mostra "Transferência" para `'reinvest'`.
