---
description: Roteia aprendizados da sessão para o MD correto
allowed-tools: Read, Edit, Write, Bash(git:*)
---

Atividade desta sessão:
!`git log --oneline -8`

Escopo desta sessão (trabalho commitado na branch + working tree):
!`git diff $(git merge-base HEAD origin/main 2>/dev/null || echo HEAD) --stat 2>/dev/null || echo "(nenhuma)"`

Diff completo (truncado em 400 linhas):
!`git diff $(git merge-base HEAD origin/main 2>/dev/null || echo HEAD) 2>/dev/null | head -400`

---

O diff acima parte do **merge-base com `origin/main`**, não de `HEAD`. Isto é
deliberado: `git diff HEAD` mostra só o que ainda não foi commitado, e é vazio
justamente no momento em que esta triagem mais importa — ao fim de uma
implementação, com o trabalho já commitado, antes de abrir o PR. Foi assim que a
defasagem se acumulou no #136 (`.claude/domain.md` descrevendo 3 fases quando o
código passou a ter 4, e `assertMekConfigured` fora da § API do `.claude/crypto.md`):
o comando existia e não enxergava nada. Em branch já mergeada ou sem `origin/main`
o `merge-base` falha e o fallback devolve o comportamento antigo.

Leia os arquivos destino antes de extrair qualquer aprendizado:
- `CLAUDE.md` — seções Architecture e Gotchas
- `.claude/ds-components.md` — todas as seções
- `.claude/ds-gotchas.md` — todas as seções
- `.claude/auth.md` — todas as seções
- `.claude/db.md` — todas as seções
- `.claude/crypto.md` — todas as seções
- `.claude/domain.md` — todas as seções
- `.claude/domain-fatura.md` — todas as seções
- `.claude/testing.md` — todas as seções

## Passo 1 — Extraia aprendizados candidatos

Com base no diff acima e no histórico desta conversa, liste aprendizados concretos e não-óbvios que ajudariam sessões futuras.

Descarte silenciosamente:
- Qualquer item já presente nos arquivos lidos
- Correções pontuais que dificilmente vão se repetir
- Informação derivável pelo nome do código, arquivos ou convenções óbvias do projeto
- Conteúdo genérico não específico do Maré

## Passo 2 — Classifique com roteamento explícito

Para cada aprendizado, determine o destino. Se não couber com clareza em nenhuma regra abaixo, marque como **INCERTO**.

### Destinos existentes

**`.claude/ds-components.md` → `## Gotchas de tokens e utilitários`**
Só regra curta que vale para **qualquer** componente (token permitido ou proibido, `cn()`, `tabular-nums`, uso do ds-reviewer). Este arquivo carrega em toda sessão: na dúvida, use o `ds-gotchas.md`.

**`.claude/ds-gotchas.md` → seção do assunto**
Quirks de Radix/vaul (rendering, foco, backgrounds nativos), Recharts, `twMerge`/`extendTailwindMerge`, `preserveExplicitZero` em inputs, layout, movimento, histórico de issue e exceção aceita da Regra 3. Regra prática: se envolve token, classe CSS ou comportamento de **um** componente do DS Maré → vai aqui.

**`.claude/ds-components.md` → `## Tabela de inventário` ou `## Hierarquia de camadas`**
Novo componente adicionado em `components/ui/`, nova prop relevante em componente DS existente, mudança de hierarquia de camadas.

**`CLAUDE.md` → `### Gotchas`**
Next.js quirks (`params`/`searchParams` como `Promise`, Turbopack, `error.tsx`, `'use server'` inline em Client Component), ESLint `react-hooks`, comportamento dos hooks `PostToolUse:Edit`/`PostToolUse:Write`, git/build/deploy. Subseção **`**UI:**`**: padrões de layout (PageLayout, padding global, header com ações), dialogs de mutação, privacy mode, filtros booleanos via URL, paginação acumulada com `key`, input de busca com debounce. Regra prática: se é comportamento do framework Next.js ou padrão de UI fora do DS → vai aqui.

**`.claude/auth.md`**
Padrões de action com mutação (`requireUserId`, `assertOwns*`, ordem obrigatória), paralelização de ownership + fetch com `.then()`, schemas de amount (`positiveAmountSchema`, `nonNegativeAmountSchema`, `nullishNonNegativeAmountSchema`), rotas de cron sem sessão. Regra prática: envolve auth, sessão ou segurança em server actions → vai aqui.

**`.claude/db.md`**
Schema Drizzle (indexes, FK self-referente, `uniqueIndex`), migrations (prettier pós-generate, backfill manual), queries (`inArray` vazio, `findFirst` em transaction, `OR IS NULL` com `or()`), `db.transaction()`, tipo de retorno com `Awaited<ReturnType<...>>`, `toAmount`. Regra prática: envolve ORM, schema ou banco de dados → vai aqui.

**`.claude/crypto.md`**
MEK/DEK, `encryptField`/`decryptField`/`encryptOptional`/`decryptOptional`, `getDekForUser`, ORDER BY em colunas encriptadas (quebra), SUM/GROUP BY em ciphertext (quebra), busca textual em campos encriptados (mover para JS). Regra prática: envolve criptografia de campo → vai aqui.

**`.claude/domain.md`**
Regras de negócio: parcelas (`installmentGroup`, `calcBaseReferenceMonth`), devedores (`people`/`debtorEntries`, `settleCharge`, `archivePerson`), investimentos (saldo, `excludeFromCashFlow`, resgates), metas (`GoalWithProgress`, `projectedCompletionYearMonth`), panorama (`activeMonths`, YTD), histórico (feed multi-tabela, cursor pagination, `parseHistoricoParams`). Regra prática: envolve lógica de produto de um domínio → vai aqui.

**`.claude/domain-fatura.md`**
Regime de fatura: `billingCycleDateRange`, `FaturaState`/`OpenFatura`/`HistoricalUnpaidCycle`, `getOpenFaturas`, `createFaturaPayment`, `isFaturaMode`/`isCycleView`, check constraint `(faturaAccountId, categoryId)`. Regra prática: envolve cartão de crédito ou ciclo de faturamento → vai aqui.

**`.claude/testing.md`**
Vitest 4.x (`.mts`, `vi.useFakeTimers({ toFake: ['Date'] })`, `maxWorkers`), neon-testing (`makeNeonTesting`, `parentBranchId`, branches sem migrations), factories (isolamento por ID, `userSettings` constraint, `categoryId` obrigatório), dynamic import em testes de integração, `revalidatePath` mock, spy em `db.transaction()`. Regra prática: envolve configuração de teste ou padrão de factory → vai aqui.

### Criar novo arquivo

Quando 3 ou mais aprendizados formam um domínio coeso sem lar nos arquivos existentes (exemplo: `.claude/playwright.md`), proponha criar um novo arquivo. Se aprovado, adicione `@.claude/<domínio>.md` no `CLAUDE.md` na seção `### UI` ou onde couber.

Não crie novos arquivos por menos de 3 itens — prefira encaixar no MD mais próximo.

### Zona cinzenta — marque como INCERTO

Padrões de layout responsivo que podem ser token DS ou gotcha de UI geral, qualquer item que genuinamente se encaixa em dois destinos, qualquer item onde a confiança no roteamento é baixa.

## Passo 3 — Apresente o plano antes de escrever

Mostre a tabela completa e aguarde aprovação. Não escreva nada antes disso.

**Exceção — execução sem humano** (Routine agendada, como a `implementacao`): não há quem aprove, então não espere. Aplique os itens da tabela "Roteamento proposto" seguindo o Passo 4; a aprovação é o review do PR. Não aplique os INCERTOS nem crie arquivo novo: liste-os na seção "Doc" do PR para decisão humana.

```
## Roteamento proposto

| # | Aprendizado (1 linha concisa) | Destino | Seção | Raciocínio |
|---|-------------------------------|---------|-------|------------|
| 1 | ...                           | ds-gotchas.md | Tokens e classes | envolve comportamento de token Tailwind |
| 2 | ...                           | CLAUDE.md | Gotchas | padrão de auth em actions |

## Incertos — requerem decisão

| # | Aprendizado | Candidatos | Por que é ambíguo |
|---|-------------|------------|-------------------|
| 3 | ...         | ds-gotchas.md / CLAUDE.md | layout responsivo sem token específico |

## Descartados (motivo)
- "X" — já documentado em CLAUDE.md linha N
- "Y" — correção pontual sem recorrência esperada
```

Pergunte explicitamente: há itens para reclassificar, descartar ou mover para INCERTO?

## Passo 4 — Aplique apenas o aprovado

Para cada item aprovado:
1. Releia o trecho da seção destino para confirmar posição exata
2. Adicione uma linha de bullet no final da seção — concisa, no estilo dos bullets existentes
3. Não reescreva, não reorganize, não altere conteúdo já presente

Se nenhum aprendizado for identificado ou todos forem descartados, informe e encerre sem modificar nenhum arquivo.
