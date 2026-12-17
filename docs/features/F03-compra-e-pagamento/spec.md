# F03: spec

## Escopo

A operação de compra, o gateway simulado, a compra na vitrine e "Meus ingressos".

## Decisões

| # | Decisão | Motivo |
| --- | --- | --- |
| D1 | Existe uma função `purchase` e todo canal passa por ela | vitrine e API disputam as mesmas vagas |
| D2 | `purchase` roda inteira em `db.tx` (`BEGIN IMMEDIATE`): confere o evento, conta as vagas ocupadas e insere o ingresso | o SQLite deixa um escritor por vez; a segunda compra só conta depois que a primeira gravou |
| D3 | Gatilho no banco recusa ingresso que passe da lotação | segunda barreira, independente do código |
| D4 | `busy_timeout` de 5 s | a compra que encontra a trava espera a vez em vez de falhar |
| D5 | A cobrança é gravada em `gateway_charges` na mesma transação do ingresso, já com a resposta e a hora de responder | não existe ingresso pendente sem cobrança, nem cobrança perdida se o servidor reiniciar |
| D6 | Um laço a cada 200 ms entrega as respostas vencidas | respeita os tempos do brief sem prender a requisição |
| D7 | A resposta do gateway faz `UPDATE ... WHERE status = 'pending'` | resposta tardia não muda ingresso já cancelado, nem repete efeito |
| D8 | Espera sorteada de 2,0 a 4,5 s e de 30,5 a 39,5 s | fica dentro das faixas do brief com folga para o laço e para o limite de 5 s |
| D9 | O número do cartão não é gravado | só o final decide a resposta, e ela já sai calculada |

Os tempos podem ser encurtados em teste por `GATEWAY_RAPIDO_MS` e `GATEWAY_LENTO_MS` (`min-max`). O padrão é o do brief.

## Contrato interno que esta feature provê

```js
purchase(db, { eventId, cardNumber, buyerEmail, userId, channel })
// devolve { id, code, status: 'pending' }
// lança PurchaseError com code: 'invalid_card' | 'event_not_available' | 'sold_out'
// confere nesta ordem: cartão, evento, vaga

isCardNumber(valor)               // texto com exatamente 16 dígitos
settleDue(db, agora)              // entrega respostas vencidas do gateway
```

## Dados

`gateway_charges(id, ticket_id único, outcome, respond_at, responded_at?)`.

Código do ingresso: 8 caracteres sorteados de um alfabeto sem `I`, `O`, `0` e `1`, com unicidade garantida pelo banco e novo sorteio em caso de colisão.

## Rotas

| Rota | Resultado |
| --- | --- |
| `GET /eventos/:id` | ganha o formulário de compra, ou "Ingressos esgotados" no lugar dele |
| `POST /eventos/:id/comprar` (`cardNumber`) | 303 para `/meus-ingressos`; cartão inválido 422; sem vaga 409 com "Ingressos esgotados"; evento fora de venda 404 |
| `GET /meus-ingressos` | ingressos do participante |
