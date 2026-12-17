# F05: spec

## Escopo

Cancelar um evento publicado e acertar os ingressos dele.

## Decisões

| # | Decisão | Motivo |
| --- | --- | --- |
| D1 | Evento e ingressos mudam na mesma `db.tx` | não existe instante com evento cancelado e ingresso confirmado; os 10 segundos do brief viram imediato |
| D2 | O `UPDATE` do evento exige `status = 'published'` | rascunho e evento já cancelado são recusados sem conferência separada |
| D3 | `confirmed` vira `refunded` e `pending` vira `cancelled`; `declined` não muda | R11 |
| D4 | Nada é feito na cobrança em andamento | o gateway só altera `pending` (F03, D7), então a resposta tardia não encontra o que mudar |
| D5 | O bloqueio de editar e publicar continua em F02 | a regra do estado mora com o estado |
| D6 | A tela pede uma marcação explícita antes de cancelar | a ação não tem volta |

## Contrato interno que esta feature provê

```js
cancelEvent(db, eventId, organizerId)
// lança 404 se não é do organizador e 409 se não está publicado
```

## Rota

`POST /organizador/eventos/:id/cancelar`: 303 para a gestão; rascunho ou já cancelado responde 409; evento de outro responde 404.

## Arquivos

`src/features/cancelamento.js`, com a seção da gestão registrada em `manageSections`, `test/f05-cancelamento.test.js` e uma linha na lista de `src/app.js`.
