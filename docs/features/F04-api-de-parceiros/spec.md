# F04: spec

## Escopo

As três rotas do contrato fixo. Esta feature traduz HTTP e JSON; ela não decide regra de venda.

## Decisões

| # | Decisão | Motivo |
| --- | --- | --- |
| D1 | Listagem usa `listSellableEvents` e compra usa `purchase` | a API não pode ter outra definição de vaga nem de evento à venda |
| D2 | A chave é conferida antes de tudo, para qualquer caminho sob `/api/partner`, com comparação de tempo constante | 401 vem primeiro na ordem do contrato |
| D3 | A chave vem de `PARTNER_API_KEY`, com valor de demonstração no Compose | nenhuma chave real; trocar não exige mudar código |
| D4 | O corpo inteiro é validado antes de buscar o evento: JSON, e-mail e cartão | 422 vem antes de 404 |
| D5 | Cookie de sessão é ignorado | a chave é a única credencial da API |
| D6 | Ingresso da API fica com `user_id` nulo e `channel` igual a `partner` | o brief diz que não há vínculo com conta |

## Rotas

| Rota | Sucesso | Erros |
| --- | --- | --- |
| `GET /api/partner/events` | 200, lista | 401 |
| `POST /api/partner/events/:id/purchases` | 202 | 401, 422 `invalid_request`, 404 `event_not_available`, 409 `sold_out` |
| `GET /api/partner/tickets/:id` | 200 | 401, 404 `ticket_not_found` |

Corpos exatamente como no brief, com `Content-Type: application/json`.

## Arquivos

`src/features/parceiros.js`, `test/f04-parceiros.test.js` e uma linha na lista de `src/app.js`.
