# Domínio — Regime de Fatura

Referenciado por `CLAUDE.md` via `@`. Cobre toda a lógica de cartão de crédito no modo fatura.

---

## Conceitos fundamentais

- `userSettings.creditMode`: `'accrual'` | `'fatura'`; `faturaActiveFrom` (`YYYY-MM-01`) — data de início do regime
- Contas de crédito precisam de `closingDay > 1`; `closingDay <= 1` é tratado como conta de calendário normal
- Pagamento de fatura é uma `transaction` com `faturaAccountId` + `faturaCycleMonth` (e `categoryId = null`)
- `FaturaContext` (`{ creditMode, faturaActiveFrom, creditAccountIds, firstCycleStarts }`) é 3º argumento de `getDashboardData`, `getAnnualOverview`, `getAnnualExpensesByGroup` — construir no page level **sempre com `buildFaturaContext(creditMode, creditAccounts)`** (`lib/queries/fatura.ts`), nunca à mão
- **Fronteira accrual × fatura é por data no primeiro ciclo (#98)**: o primeiro ciclo cobrável é o do próprio mês de `faturaActiveFrom` e recua até o `closingDay` do mês anterior (`firstCycleStarts[conta]` = `billingCycleDateRange(mês de ativação, closingDay).start`). Compra de crédito é da fatura (fora de despesa/orçamento/Panorama) se `referenceMonth >= faturaActiveFrom` **ou** `date >= start` da conta; gasto fixo, sem `date`, se no mês anterior à ativação tiver `dueDay >=` dia do `start`. Predicados únicos: `isCreditTransactionViaFatura` / `isCreditFixedExpenseViaFatura` — usados por `getCategoryGroupProgress`, `getDashboardData`, `getAnnualOverview` e `getAnnualExpensesByGroup`; sem eles a compra do trecho conta como despesa do mês anterior e de novo no pagamento da fatura. A primeira fatura continua completa (bate com o extrato do banco). `isFaturaMonth` segue sendo só o predicado do **mês** (selo "via fatura" na lista)
- `isFaturaMode` e `isCycleView` são mutuamente exclusivos: `isFaturaMode = !isCycleView && creditMode === 'fatura'`
- `isFaturaMode` é o modo **do usuário**, não o do mês: serve para montar o `faturaCtx` e decidir se busca faturas. Para saber se um **mês** está sob fatura, usar `isFaturaMonth(referenceMonth, faturaCtx)` (`lib/queries/fatura.ts`, exige `referenceMonth >= faturaActiveFrom`) ou, no dashboard, `data.creditFilteredFromBudget` — nunca reexpressar o predicado na page (meses pré-ativação mantêm accrual)
- Em **mês de fatura** (`data.creditFilteredFromBudget`), `fixedForPendency` exclui gastos fixos de crédito das pendências; `unpaidFixedCount` e `pendingFixed` derivam de `fixedForPendency`. No dashboard e em `/configuracao-mes`, o `FixedExpenseList` recebe as mesmas contas (`viaFaturaAccountIds`) e troca o botão de pago por um anel inerte + selo "via fatura", com a linha no fim da lista e fora da barra de progresso — não há UI para alternar `paid` de gasto fixo de crédito em mês de fatura (o pagamento é a fatura)
- `getUserCreditMode(userId)` nunca retorna null — default `{ creditMode: 'accrual', faturaActiveFrom: null }`

## Ciclo de faturamento

- `billingCycleDateRange(yearMonth, closingDay)` em `lib/utils/date.ts` — retorna `{ start, end, label }` ou `null` se `closingDay <= 1`
- O `closingDay` é o **primeiro dia do novo ciclo**: ciclo de `yearMonth` vai de `closingDay` do mês anterior até `closingDay - 1` do mês atual
- Exemplo com `closingDay=8` e `yearMonth="2025-03"`: `start=2025-02-08`, `end=2025-03-07`
- `closingDay` é clampado ao último dia do mês quando o mês é mais curto (ex: fevereiro); `end` é derivado do `start` do ciclo seguinte menos 1 dia (não de um clamp próprio) — garante por construção que o ciclo `M` termina exatamente no dia anterior ao início do ciclo `M+1`, mesmo com `closingDay` 29-31. Quando o mês é curto, o ciclo daquele mês fica mais curto e o seguinte compensa; é o comportamento correto de fatura, não um bug (ver #91)
- `currentBillingCycleYearMonths(closingDay)` em `lib/utils/date.ts` — qual ciclo está aberto e qual acabou de fechar, hoje. Compara a data cheia de hoje contra o `start` do ciclo seguinte, **nunca** `day < closingDay`: a comparação crua não dispara quando `closingDay` excede os dias do mês (31 em fevereiro) e deixa o dia fora dos dois ciclos (#91/#173). `closedYearMonth` é sempre `prevMonth(openYearMonth)`; retorna `null` para `closingDay <= 1`, mesmo contrato de `billingCycleDateRange` — as duas são feitas para encadear (`billingCycleDateRange(currentBillingCycleYearMonths(cd)!.openYearMonth, cd)`)

## Tipos

- `FaturaState` — estado de um ciclo específico de uma conta: `account`, `cycleStart/End/Month`, `total`, `transactionTotal`, `fixedExpenseTotal`, `payment | null`
- `OpenFatura` — visão consolidada de uma conta com faturas abertas: `account`, `overdueCycles[]`, `openCycle`, `closedCycle`
- `HistoricalUnpaidCycle` — ciclo histórico sem pagamento: `cycleMonth`, `cycleStart/End`, `total`, `transactionTotal`, `fixedExpenseTotal`
- `overdueCycles`: ciclos históricos com atividade (`total > 0`) mas sem pagamento registrado — distintos do ciclo aberto (em construção) e do ciclo fechado (aguardando pagamento)

## Queries

- `getFaturaState(userId, accountId, referenceMonth)` — estado de um único ciclo; retorna `null` se conta inválida ou `closingDay <= 1`
- `getOpenFaturas(userId, faturaActiveFrom)` — 3 queries bulk (`transactions`, `fixedExpenses`, `payments`) + agregação JS por conta; evita N queries por conta
- `getOpenFaturas` filtra `fixedExpenses` via `referenceMonth IN (...)` com dois meses por ciclo (mês anterior para `dueDay >= corte`, mês atual para `dueDay < corte`), onde o corte é `fixedExpenseCycleCutoff(mês, closingDay)` — o `closingDay` clampado ao tamanho do mês, mesmo clamp de `billingCycleDateRange`. Os 3 sites em `getOpenFaturas` (via `fixedExpenseCycleMonth`), `getFaturaState` e `getFixedExpensesByBillingCycle` usam o corte; comparar com `closingDay` cru põe o gasto fixo de 28/fev (`closingDay=31`) na fatura de fevereiro e a compra do mesmo dia na de março (#173)
- `getOpenFaturas` não reimplementa a fronteira: a escolha do ciclo vem de `currentBillingCycleYearMonths`

## Actions

- `createFaturaPayment` e `updateCreditMode` devolvem `ActionResult` (`lib/actions/types.ts`) — falha esperada é `{ ok: false, code, message }`, **nunca** `throw` (a mensagem de exceção não chega ao cliente em produção, #34). Os `code` abaixo são o contrato com a UI
- `createFaturaPayment` valida que total do servidor == total do cliente em centavos (`Math.round(x * 100)`) — `stale_total` ("O valor da fatura mudou...") se divergir; cliente deve fechar e reabrir o dialog
- `createFaturaPayment` recusa pagamento se `payment.date <= cycleState.cycleEnd` (`invalid_date`) — data deve ser posterior ao fechamento do ciclo
- `createFaturaPayment` recusa se `total <= 0` (`empty_cycle`) — ciclo sem atividade
- `syncFaturaPayment` regrava o valor do pagamento com o total atual do ciclo (`getFaturaState`). O invariante pagamento == total só é imposto na criação; `getOpenFaturas` expõe `paymentMismatches` (ciclo pago cujo total em centavos difere do pagamento, histórico ou fechado) e o dashboard mostra `PaymentMismatchCard` com "Atualizar pagamento". Ciclo zerado com pagamento: sem botão, o usuário exclui o pagamento (#242)
- `createFaturaPayment` recusa duplicata (`duplicate_payment`) — só um pagamento por `(faturaAccountId, faturaCycleMonth)`
- `updateCreditMode` para `'fatura'` exige pelo menos uma conta de crédito com `closingDay > 1`
- `updateCreditMode` bloqueia se houver pagamentos de fatura existentes (`faturaAccountId IS NOT NULL`) — usuário deve deletar os pagamentos antes de trocar de regime
- Nome do pagamento gerado: `"Pagamento fatura <nome da conta>"` — criptografado via DEK

## Gotchas

- `transactions` tem check constraint: `(faturaAccountId IS NULL AND categoryId IS NOT NULL) OR (faturaAccountId IS NOT NULL AND categoryId IS NULL)` — pagamentos de fatura sempre têm `categoryId = null`; transações comuns sempre têm `categoryId`
- `faturaCycleMonth` é `YYYY-MM-01` (referenceMonth format), não `YYYY-MM`
- Ciclo fechado zerado (`total == 0`) **não** deve entrar em estado de alerta — verificar `total > 0` antes de exibir badge de pendência
- `getOpenFaturas` não usa `faturaStartYearMonth` para filtrar contas — carrega todas as contas de crédito independente de quando o regime foi ativado; o filtro é só para `historicalYearMonths`
