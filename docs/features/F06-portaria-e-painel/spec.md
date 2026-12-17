# F06: spec

## Escopo

Check-in e painel na página de gestão. É a última feature porque lê o que todas as outras produzem.

## Decisões

| # | Decisão | Motivo |
| --- | --- | --- |
| D1 | `checkIn` roda em `db.tx` e testa as situações na ordem de R10, com um `return` por situação | a ordem do código é a ordem do brief |
| D2 | A entrada grava `checked_in_at` com `WHERE checked_in_at IS NULL` | a segunda leitura simultânea encontra "já utilizado" |
| D3 | O painel é uma consulta só sobre `tickets`, mais o cálculo de vagas de F02 | nenhum contador guardado |
| D4 | Check-ins contam só ingressos `confirmed` | definição de R12; estornado sai da conta |
| D5 | O campo de check-in continua visível em evento cancelado | a lista de R10 vale nesse caso |
| D6 | O resultado aparece depois de um redirecionamento, uma vez só | recarregar a página não repete o check-in |
| D7 | O código informado perde espaços e vira maiúsculo | digitação na porta |

## Contrato interno

```js
checkIn(db, eventId, code)        // devolve uma das cinco mensagens
dashboard(db, eventId)            // { confirmed, pending, checkedIn, available, revenueCents, refunded }
```

## Rota

`POST /organizador/eventos/:id/checkin` (`code`): 303 para a gestão, que mostra a mensagem.

## Arquivos

`src/features/portaria.js`, com duas seções em `manageSections`, `test/f06-portaria.test.js` e uma linha na lista de `src/app.js`.
