# Domínios — Regras de Negócio

Referenciado por `CLAUDE.md` via `@`. Para o domínio de fatura (regime de cartão): **@domain-fatura.md**

---

## Parcelas

- 1 `installmentGroup` + N `transaction` rows com nome `"<name> (i/N)"`
- `closingDay` da conta define se a 1ª parcela pertence ao mês atual ou seguinte: compra **no** dia do fechamento já é do mês seguinte, pois `closingDay` é o primeiro dia do novo ciclo — a base é o mês do ciclo de `billingCycleDateRange` que contém a data da compra (`billingCycleYearMonthOf`, clamp do `closingDay` 29–31 incluído), nunca o dia comparado ao `closingDay` cru — usar `calcBaseReferenceMonth`/`calcInstallmentDate` em `lib/utils/date.ts`; `closingDay <= 1` é tratado como calendário
- `updateInstallmentGroup` re-deriva `referenceMonth`/`date` das filhas com `calcBaseReferenceMonth`/`calcInstallmentDate` do `closingDay` da conta **nova** quando o `accountId` muda (a partir do `startDate` do grupo); com a mesma conta o calendário não é tocado. As cobranças de split (`debtorEntries`) acompanham o `name` e, quando a conta muda, `entryDate`/`referenceMonth` (o valor não é redistribuído); `updateTransaction` propaga nome e data para as cobranças da transação
- `paidInstallments` usa `referenceMonth < currentMonthStr` (mês atual é pendente) — `<=` faria o mês corrente aparecer como "pago" e sumir do gráfico Compromissos por mês
- Valor das parcelas: `splitIntoInstallmentCents(totalCents, n)` (`lib/utils/installments.ts`) — centavos inteiros, `floor(total / n)` em todas e a **última absorve o resto**, então Σ parcelas = total por construção (decisão da #195). Mesma regra em `createInstallmentPurchase` (transações e cobranças de split), `updateInstallmentGroup` e na criação de cada parte do split; `remainingAmount` de `getActiveInstallmentGroups` soma as parcelas reais não pagas em vez de recalcular pelo total. Resíduo: a parte da pessoa é dividida pela mesma regra sobre o próprio total, então com split quase integral a cobrança da última parcela pode exceder a parcela em até (n−1) centavos
- Card "Por mês" de `/parcelas` ("comprometido este mês") = `committedThisMonth(timeline, currentYM)` (`lib/utils/parcelas-totals.ts`), lido da mesma série do gráfico "Compromissos por mês" — nunca somar `installmentAmount` dos grupos ativos: grupo com 1ª parcela só no mês seguinte (compra após o fechamento) é ativo e não cobra nada no mês corrente
- `getActiveInstallmentGroups` filtra por `remainingInstallments > 0`; `getInstallmentTimeline` cobre os próximos 12 meses via `futureNMonths(12)`
- `installmentGroups` FK para `transactions` é `set null`, mas semântica de produto é excluir tudo — `deleteInstallmentGroup` usa `db.transaction()`: deleta as cobranças de split das parcelas (`debtorEntries.sourceTransactionId`), depois as transactions, depois o grupo
- Mesma assimetria em `debtorEntries.sourceTransactionId` (FK `set null`): apagar a transação de origem apaga as cobranças do split. `deleteTransaction` e `deleteInstallmentGroup` fazem isso explicitamente — action nova que apague transação precisa do mesmo passo, senão a cobrança sobrevive órfã e o devedor continua devendo um gasto que não existe

## Devedores

- `people` (cadastro) + `debtorEntries` (lançamentos); `type`: `charge` | `payment` | `adjustment`
- `balance > 0` = pessoa deve a você; `status` `null`/`'open'` são equivalentes (pré-migration ficaram como `null`)
- Sinal no saldo vem de `signedDebtAmount` (`lib/utils/debt-sign.ts`, reexportado por `lib/queries/debtors.ts`; fica em `utils` para Client Components importarem sem puxar `db`): pagamento abate, cobrança e ajuste somam (ajuste já tem sinal). Lista, detalhe, gráfico e export usam o helper — não reescrever o ternário. `DebtEntryList` exibe linha e total do mês pela perspectiva inversa, `debtDisplayDelta` (= `-signedDebtAmount`, mesmo arquivo): abatimento de conciliação sai `+`, igual ao pagamento (#194)
- `buildBalanceEvolution` (gráfico de `/devedores/[id]`) soma em centavos inteiros e preenche os meses sem lançamento com o saldo anterior; série esparsa faz o gráfico desenhar quitação gradual que não houve
- `settleCharge` (Fluxo A) é atômico via `db.transaction`; `createDebtPayment` aceita `settleChargeIds[]` (Fluxo B)
- **Conciliação (Fluxo B com `reconcileRemainder`)**: quando o pagamento é menor que a soma das cobranças quitadas, `createDebtPayment` cria um `adjustment` **negativo** (`"Abatimento — conciliação de pagamento"`) com `settledByPaymentId` apontando para o pagamento. É o único fluxo que cria `adjustment` hoje; `updateDebtEntry` permite editar o sinal (`sign: 'negative'`)
- `createDebtPayment` só quita cobranças ainda abertas (`status` `null`/`'open'`): se alguma de `settleChargeIds` já foi quitada devolve `charge_already_settled` e a transação inteira (pagamento + entrada) é desfeita; `settleCharge` aplica o mesmo filtro no UPDATE. A recusa revalida `/devedores` antes de voltar, senão a aba velha reabre o dialog com a mesma lista. `updateDebtEntry` de um pagamento **ou de uma cobrança quitada por ele** recalcula o ajuste de conciliação (`max(0, cobranças quitadas − pagamento)`); quando zera, o ajuste fica `0.00` em vez de ser apagado — é o vínculo que permite recalcular numa edição seguinte — e some da lista do detalhe e do export (`isZeroAdjustment`). Só regrava `incomes.source` quando a descrição mudou
- Saldo/total de devedor soma em centavos inteiros (`sumSignedDebtCents`): em float, `balance === 0` falha por resíduo ~1e-15
- `adjustment` mexe só no saldo: **não** entra em `totalCharged`/`chargeCount` de `getPersonDebtDetails` (os docs de `docs/devedores/` anteriores à conciliação diziam o contrário)
- Split: transação avulsa ou parcelada com divisão cria `charge` com `sourceTransactionId` (uma por parcela, ver Parcelas)
- Ao deletar payment, no mesmo `db.transaction`: (1) apagar os `adjustment` de conciliação com `settledByPaymentId` = o pagamento, (2) `UPDATE status='open'` nas cobranças quitadas **antes** do DELETE — `ON DELETE SET NULL` não reseta `status` e apagaria o vínculo do ajuste em vez do ajuste
- `deletePersonIfEmpty` deleta; se houver histórico, usar `archivePerson` (archived: true)
- `createDebtPayment` com `createIncome: true` cria income — ao deletar, passar `alsoDeleteIncome: true`
- **Link público de extrato (`/e/[token]`)**: `generateShareLink` gera 32 bytes base64url; `people.shareTokenHash` (sha256, `hashShareToken`) é o **único** caminho de lookup — hash, não cifra, porque AES-GCM com IV aleatório não é determinístico. `people.shareToken` guarda o token cifrado com a DEK só para reexibir a URL ao dono. Gerar de novo rotaciona (não há "revogar" separado); `generateShareLink` devolve `ActionResult` e recusa pessoa arquivada (`person_archived`, o `archived = false` vai no próprio UPDATE) — o detalhe também esconde "Compartilhar extrato" para arquivada; `archivePerson` zera os dois campos e `getSharedDebtStatement` filtra `archived = false`. A página não tem sessão: valida o formato com `shareTokenSchema` antes de tocar no banco e lê com o `userId` vindo da linha de `people`. O "Total em aberto" do link é o **saldo** (`balance` de `getSharedDebtStatement`, `sumSignedDebtCents`), não a soma das cobranças abertas — pagamento sem vínculo e conciliação desligada fazem as duas divergirem; a diferença aparece como "Pagamentos já recebidos" (`statementSummary`). URL montada por `getRequestOrigin` (`lib/utils/request-origin.ts`), fixa no domínio canônico em produção — o deployment também responde em `*.vercel.app`
- `pixKey` em `userSettings.pixKey`; `getUserPixKey(userId)` / `updatePixKey(pixKey | null)` (upsert por userId); exibido via `PixKeyCard` em `/devedores`
- `getOpenChargesForPeople(userId, personIds)` — variante batch de `getOpenChargesForPerson`; retorna `Record<string, OpenChargeForLinking[]>`; usar em list pages para evitar N queries por pessoa
- `CobrancaDialog` (`components/devedores/CobrancaDialog.tsx`): recebe `openCharges: OpenChargeForLinking[]` + `pixKey: string | null` + `onEditPhone?`; quando `person.phone` é null exibe botão "Copiar mensagem" em vez de "Abrir WhatsApp"; usa `buildDebtMessage(name, charges, pixKey)` e `formatPhoneForWhatsApp(phone)` de `lib/utils/`
- `OpenChargesPicker` (`components/devedores/OpenChargesPicker.tsx`): componente compartilhado que renderiza a lista de cobranças em aberto com filtro de mês (`Select`, só quando >1 mês) + scroll (`max-h-48`) + checkboxes; usado por `CobrancaDialog` e `DebtPaymentDialog`. Seleção via `Set<string>` controlada pelo pai (`selectedIds`/`onSelectionChange`); `showBulkControls` opcional adiciona "Selecionar tudo/Limpar" (usar na cobrança, não no pagamento). O filtro de mês afeta só a exibição; a seleção e o total somam todas as cobranças marcadas entre meses

## Investimentos

- `upsertInvestment` exige `mode`: `'create'` usa `onConflictDoNothing` e devolve `entry_exists` se o mês já tem registro daquele tipo (nunca sobrescreve rendimento/aporte existente); só `'edit'` faz upsert
- `destination` em `investmentWithdrawals`: `'income'` = caixa (cria income); `'reinvest'` = rolagem (cria income com `investmentReturnCapital`); `'transfer'` = entre tipos (sem income). `'transfer'` é legado: nenhum form oferece mais (`WithdrawalDialog` e `ResgateFields` só listam caixa e reinvestimento), mas os registros antigos continuam válidos — ver `docs/investimentos/09-fluxo-destino-resgate.md`
- `deleteWithdrawal` remove income vinculado via `db.transaction`; nunca deletar income diretamente de um resgate
- `deleteIncome` recusa (`ActionResult`, `income_owned_by_withdrawal` / `income_owned_by_debt_payment`) entrada apontada por `investmentWithdrawals.incomeId` ou `debtorEntries.incomeId` — os FKs são `SET NULL`, então apagar a entrada desvincularia o par em silêncio. A linha de entrada do feed do dashboard (`TransactionList`) mostra a mensagem em toast; para remover, exclua o resgate/pagamento
- `updateIncome` recusa (`ActionResult`, `income_is_derived`) entrada com `investmentReturnCapital` não-nulo (rolagem): o invariante `capital <= amount` e `investmentWithdrawals.amount` pertencem a `updateWithdrawal`; editar só `amount` pela lista de Entradas deixaria `totalIncomes` negativo. Resgate para o caixa e entrada comum seguem editáveis. Resgates para o caixa anteriores a `6ec05c0` também gravaram capital e caem na recusa (por isso a mensagem diz só "resgate"). O `TransactionList` do dashboard omite o "Editar" dessas linhas pelo mesmo predicado (`investmentReturnCapital != null`, já exposto por `getMonthIncomes`)
- `incomes.source` do resgate é regravado por `updateWithdrawal` **apenas** quando o `investmentTypeId` muda — o campo é editável pelo usuário via `IncomeEditDialog`, então editar valor/data/imposto não pode sobrescrever um rótulo customizado
- `incomes.investmentReturnCapital` deve ser subtraído de `totalIncomes` em: `getDashboardData`, `getAnnualOverview`
- `investmentReturnCapital != null` **não** identifica entrada de reinvestimento: antes de `'reinvest'` existir (`6ec05c0`, 2026-06-11), o destino `'income'` também gravava o campo, e não houve backfill. Para saber a origem de uma entrada, ler `investmentWithdrawals.destination` pelo `incomeId`
- Saldo em JS: usar `Math.round(balance * 100)` para comparar com zero (float precision)
- `getPatrimonyTimeline` — `aporte` é capital líquido: desconta resgates brutos (`amount + taxAmount`); `PatrimonyHero` exibe `totalYield` só de tipos ativos
- `investments.excludeFromCashFlow` — quando `true`, o aporte é excluído do fluxo de caixa em `getDashboardData` e `getAnnualOverview`; usar em reinvestimentos (resgate de A que vira aporte em B) para evitar dupla contagem
- `investmentWithdrawals.amount` é valor líquido (bruto − imposto); saldo deve somar bruto: `amount + coalesce(taxAmount, 0)`
- `DEFAULT_INVESTMENT_TYPE_COLOR` / `DEFAULT_INVESTMENT_TYPE_BG_COLOR` em `lib/utils/color.ts` — usar quando `investmentType.color` é null; `deriveBgColor(hex)` gera bgColor como mix 12% cor + 88% branco

## Metas

- `GoalWithProgress` tem dois modos de saldo: vinculado a `investmentType` (total aportes + rendimentos − resgates brutos) vs manual (soma de `goalContributions`)
- `projectedCompletionYearMonth`: soma dos lançamentos dos 3 meses-calendário que terminam no mês atual, dividida por 3 fixo (mês sem lançamento vale 0; `projectGoalCompletion` em `lib/utils/goal-projection.ts`); `null` se a média é <= 0 (sem lançamento na janela) ou a meta já foi atingida
- "Meta atingida" é decidida em centavos por `goalProgress` (`lib/utils/goal-progress.ts`), que devolve `{ progress, remaining, isComplete }`; `getGoalsWithProgress` expõe `isComplete` e `MetasList` lê o campo — nunca comparar `progress >= 100` na UI: o saldo soma em float (199,90 + 299,90 = 499,7999…) e fica abaixo do alvo com centavos iguais (#262)
- `goalContributions.source = 'manual'` — único valor atual; campo reservado para futuras integrações automáticas
- Assimetria de FK: `investmentTypes.goalId` e `trips.goalId` são `ON DELETE SET NULL`; `goalContributions.goalId` é `ON DELETE CASCADE`

## Viagens

- `trips` agrupa `transactions`, `installmentGroups` e `incomes` via `tripId`; `goalId` opcional liga a uma meta
- Todos os `tripId` são `ON DELETE SET NULL`: `deleteTrip` preserva os lançamentos e só desfaz o vínculo
- `TripPicker` aparece em saída avulsa/parcelada, entrada e resgate com destino caixa — gasto fixo fica de fora (`fixedExpenses` não tem `tripId`). A lista vem de `getTripOptions` → `getActiveTrips`, que apesar do nome devolve **todas** as viagens do usuário
- Resgate não tem `tripId`: o vínculo mora na **entrada** que o resgate cria (`investmentWithdrawals.incomeId → incomes.tripId`); `mapWithdrawal` expõe `tripId` lendo `income.tripId`. Só destino `'income'` aceita viagem — `'reinvest'` não vira dinheiro gastável e `'transfer'` não cria entrada. São **três** caminhos de escrita e os três rejeitam o resto: `withdrawalSchema` (refine), `updateWithdrawal` e `updateIncome` — este porque a entrada do resgate aparece no dashboard e é editável pelo `IncomeEditDialog`. Na UI, `getMonthIncomes` expõe `canLinkTrip` (lido do `destination` do resgate) e o `TransactionForm` esconde o picker e não reenvia a viagem quando é `false`
- Para gastar dinheiro da caixinha, o destino tem que ser `'income'`: com `'reinvest'` o capital some das entradas e o mês fica negativo pelos gastos da viagem
- `goalSaved` ("Guardado para a viagem") = saldo atual da meta + resgates **brutos** (`amount + taxAmount`) marcados com a viagem **e do mesmo `investmentTypeId` da meta**. Resgate da caixinha para outro fim continua descontado; resgate de outro investimento marcado com a viagem entra só em `totalWithdrawn`
- `totalIncome` do detalhe exclui entradas que vieram de resgate (senão o resgate conta duas vezes); o total de resgate usa `investmentWithdrawals.amount`, não `incomes.amount` — editar a entrada pelo `IncomeEditDialog` não atualiza o resgate

## Panorama

- **activeMonths**: `overview.filter(m => m.month <= currentYearMonth())` — nunca `m.totalIncomes > 0`
- Totais do Panorama vêm de `lib/utils/panorama-totals.ts` e têm **dois períodos**: `annualTotals` (12 meses — rodapé "Total" da tabela, soma a coluna que encabeça) e `annualTotalsToDate` (meses decorridos — cards "Acumulada", com `monthsElapsed`/`monthsWithInvestment` como divisores). Nunca passar um conjunto à superfície do outro (#125); saldo: `income - expenses - invested`
- `getAnnualExpensesByGroup` devolve `{ groupNames, months }`: a ordem dos grupos (e a cor/empilhamento do gráfico) sai da query por `sortOrder` com desempate por nome decifrado (`compareGroupOrder`, `lib/utils/group-order.ts`) — a page não monta a ordem pela primeira aparição
- Comparações YTD: filtrar `prevOverview` pelos meses ativos do ano atual (`.slice(5)` para extrair `MM` antes de montar o Set)
- `getAnnualOverview` soma `transactions` **e** `fixedExpenses` para despesas mensais — toda action que revalida `/dashboard` por dado financeiro (incomes, transactions, fixedExpenses, investments, withdrawals) deve também chamar `revalidatePath('/panorama')`; exceção: budget overrides em `categories.ts`

## Histórico

- Feed multi-tabela: `getHistoricoFeed` agrega `transactions`, `fixedExpenses`, `incomes`, `investments`, `investmentWithdrawals` em memória, ordena por data e aplica cursor-based pagination (`PAGE_SIZE = 50`)
- Cursor: string `"YYYY-MM-DD_uuid"` — retoma do último item; a ordem do feed é total `(date desc, id asc)` (`mergeAndSortFeedItems`) e `startIndexAfterCursor` busca o primeiro item depois do par, sem exigir que o item do cursor ainda exista; `fetchMoreHistorico` (action) executa no servidor
- Valor em caixa de um item do feed vem de `cashAmount` (`lib/utils/historico-totals.ts`), usada pelo extrato `.xlsx` e por `sumHistoricoItems`: entrada desconta `investmentReturnCapital`, aporte com `excludeFromCashFlow` vale 0, `resgate` vale 0 (o caixa entra pela entrada que ele cria). O `net` do dia no dashboard usa `incomeCashAmount`, a mesma regra. Não reimplementar o sinal por `kind`
- Filtro textual `q`: aplicado em JS após decrypt, não no SQL — não tentar mover para `WHERE`
- `parseHistoricoParams`/`buildHistoricoUrl` em `lib/utils/historico-params.ts` — normaliza e serializa os 6 filtros (`de`, `ate`, `tipos`, `categorias`, `contas`, `q`); defaults: últimos 90 dias, todos os `TipoKind`
- `referenceMonthsInRange(de, ate)` e `fixedExpenseDate(referenceMonth, dueDay)` em `lib/queries/historico.ts` — helpers para buscar e mapear gastos fixos no feed; necessários porque `fixedExpenses` não têm coluna `date`
- `collectHistoricoItems` busca `incomes`/`investments`/`fixedExpenses` por **mês inteiro** (`refMonths`) e filtra pela data de exibição em JS, sobre os 5 tipos: entradas e aportes são datados no dia 1º do `referenceMonth` e vazariam em recorte que começa depois do dia 1º. `fixedExpenseDate` prende `dueDay` ao último dia do mês do `referenceMonth` (fev + `dueDay` 31 → 28/02, #175), então o gasto fixo nunca é datado fora do próprio mês. A busca do mês **anterior** a `de` (`fxRefMonths`) nasceu do transbordo antigo e ficou como rede de segurança — redundante agora; remover só com o caso de integração verde. Não estreitar `referenceMonthsInRange`: o filtro de precisão é que decide

## Dashboard

- Tela de relance desde o redesenho "Refinado" (2026-10-09): seletor de mês → `BalanceHero` → `PendencyBanner` → [Últimas transações | Faturas + Gastos fixos] → `DashboardLinks`. Orçamento por categoria, entradas, investimentos e vencimentos **saíram da tela** e viraram links no rodapé — não reintroduzir como seção; `getMaturityAlerts`/`MaturityAlerts` foram removidas (vencimento vive só nos cards de `/investimentos`)
- "Últimas transações" (`TransactionList`) é um feed de `transactions` + `incomes`: entrada não tem coluna `date` e entra datada no dia 1º do `referenceMonth`, mesma convenção de `collectHistoricoItems`. Mostra 10 e expande no lugar; edição/exclusão inline continuam
- Visão de ciclo (`?cycleAccount=`): o herói é `CycleHero` — total da fatura do cartão (`summary.totalExpenses` de `getDashboardDataBillingCycle`, a mesma soma das linhas listadas), sem saldo nem "% da renda": `incomes` não tem conta, então não existe "entrada do ciclo" e `BalanceHero` misturaria a renda do mês inteiro com os gastos de um cartão só (#215). O feed do ciclo lista só os gastos do cartão; os links do rodapé (Entradas, Investimentos, Orçamento) seguem sendo do mês
- `BalanceHero`: "Saídas" = `totalExpenses + totalInvested` — o `balance` já desconta o aporte, então só assim entradas − saídas fecha com o saldo exibido
- Links para o Histórico (`buildHistoricoUrl`) e o export usam o mesmo `range` da tela — ciclo de fatura em `isCycleView`, mês de calendário fora dele. O card "Histórico" não mostra contagem de propósito: o Histórico filtra pela data da compra e o dashboard pelo `referenceMonth`, e parcela de cartão com fechamento cai em meses diferentes (#203)
- "Revisar" do `PendencyBanner` aponta para `#gastos-fixos` (âncora do `Section id`, com `scroll-mt-6`) quando há gasto fixo pendente; só com rendimento pendente vai para `/investimentos`, único lugar onde ele se resolve

## Cron

- Neon não suporta `pg_cron`; jobs em `vercel.json` (`"crons": [{ "path": "...", "schedule": "..." }]`); autenticação via `Authorization: Bearer ${CRON_SECRET}`
- Rotas de cron não têm sessão — operam direto no `db`; usar `Promise.allSettled` por usuário
- `autoRolloverFixedExpenses` (cron, **só dia 1**): por usuário, roda em `db.transaction` com `pg_advisory_xact_lock(hashtext(userId || mês))` para que execuções sobrepostas não dupliquem; pula se já há gastos fixos no mês; falha de usuário vai para `console.error` e a rota responde 500; manual (`copyFixedExpensesFromPrevMonth`) substitui tudo. Não agendar repescagem nos dias seguintes: a guarda é "o mês tem algum gasto fixo", e o usuário que apagou os copiados de propósito os veria voltar — recuperar execução perdida é pelo botão manual

## Reset de Conta

- `assertMekConfigured()` **antes** de tudo: MEK ausente/malformada aborta sem apagar nada — a Fase 2 não conseguiria provisionar DEK nova (`encryptDek` chama `getMek` antes de qualquer I/O), então seguir adiante só trocaria "reset recusado" por "conta destruída **e** reset recusado"
- 4 fases: (1) delete completo em `db.transaction` incluindo `userSettings`/`encryptedDek`; (2) `getDekForUser` provisiona nova DEK (cria `userSettings` do zero); (3) seed de categorias padrão com nomes encriptados; (4) recifra `feedback` com a DEK nova
- `feedback` é a única tabela com coluna cifrada por DEK que **sobrevive** ao reset (é dado de produto, não financeiro) — a DEK antiga e as linhas pendentes são capturadas antes da Fase 1 e recifradas na Fase 4, senão ficariam ilegíveis para sempre e derrubariam o `/admin`
- Captura da DEK antiga lê `userSettings.encryptedDek` direto + `decryptDek` — **nunca** `getDekForUser`: ele é `cache()` por request, então a chamada da Fase 2 devolveria a DEK já deletada e as categorias da Fase 3 sairiam cifradas com uma chave inexistente
- Ordem de delete importa por FK: `debtorEntries` → `people`; `goalContributions` → `investmentWithdrawals` → `investments` → `investmentTypes` → `goals` → `trips`; `transactions` → `installmentGroups`; depois `incomes`, `fixedExpenses`, `userSettings`, `monthlyBudgetOverrides`, `paymentAccounts`, `categories`, `categoryGroups`
- `revalidatePath('/', 'layout')` ao final — invalida todo o shell autenticado

## Feedback

- `feedback.category`: `'melhoria' | 'implementacao' | 'outros'`; `feedback.status`: `'new' | 'read' | 'done' | 'dismissed'` (default `'new'`)
- `feedback.message` é criptografado via DEK do usuário; `feedback.page` é plaintext
- Admin: `updateFeedbackStatus` autentica via `session.user.email === process.env.ADMIN_EMAIL` (não usa `requireUserId`)
- `getAllFeedbacks` agrupa DEK lookups por `userId` para minimizar roundtrips ao KMS
