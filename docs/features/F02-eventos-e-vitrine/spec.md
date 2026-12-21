# F02: spec

## Escopo

Evento, vagas, vitrine e página de gestão. A tabela de ingressos nasce aqui, vazia, porque as vagas são calculadas a partir dela. Quem cria e muda ingresso é F03 em diante.

## Decisões

| # | Decisão | Motivo |
| --- | --- | --- |
| D1 | Vagas são sempre calculadas a partir dos ingressos, por uma expressão SQL única em `src/features/eventos.js` | contador à parte é o que diverge |
| D2 | Dinheiro em centavos, inteiro | soma exata no painel |
| D3 | Início guardado em UTC; tela e API usam `-03:00` | o Brasil não tem horário de verão, então o deslocamento é fixo |
| D4 | Editar valida e grava dentro de `db.tx` | uma compra não entra entre a conferência da lotação e a gravação |
| D5 | O banco também recusa: `CHECK` nos campos e gatilho que impede lotação abaixo das vagas ocupadas | segunda barreira, caso outra feature esqueça a regra |
| D6 | `ownedEvent` busca por evento **e** dono; sem resultado, a página é a mesma 404 de evento inexistente | R13, sem revelar que o evento existe |
| D7 | Página de gestão com seções registradas por feature (`manageSections`) | features paralelas acrescentam blocos sem editar o mesmo trecho |
| D8 | O estado `cancelled` já faz parte do modelo e já bloqueia edição e publicação; a ação de cancelar é de F05 | quem consulta o evento não precisa mudar quando F05 chegar |
| D9 | Publicar exige início no futuro; evento já publicado continua à venda depois da data | rascunho vencido não deve entrar na vitrine; apontado na primeira avaliação da F02. Rejeição responde 422 |

## Contrato interno que esta feature provê

```js
eventWithSeats(db, id)            // evento + occupied + available, ou undefined
listSellableEvents(db)            // só 'published', com available, por data de início
ownedEvent(db, id, organizerId)   // ou lança 404
manageSections.push(({ event, ctx, db }) => html)
toApiDate(utc)                    // 2026-12-05T21:00:00-03:00
formatMoney(cents)                // R$ 100,00, com espaço comum
```

## Dados

`events(id, organizer_id, name, venue, starts_at, capacity, price_cents, status, created_at)`
`tickets(id, code único, event_id, user_id?, buyer_email, channel, status, price_cents, checked_in_at?, created_at)`

IDs: `evt_` e `tkt_` mais caracteres aleatórios.

## Rotas

| Rota | Resultado |
| --- | --- |
| `GET /` | vitrine |
| `GET /eventos/:id` | página do evento à venda; rascunho, cancelado ou inexistente responde 404 |
| `GET /organizador` | lista dos próprios eventos |
| `GET /organizador/eventos/novo`, `POST /organizador/eventos` | cria rascunho e vai para a gestão |
| `GET /organizador/eventos/:id` | gestão |
| `POST /organizador/eventos/:id/editar` | edita |
| `POST /organizador/eventos/:id/publicar` | publica |

Campos do formulário: `name`, `venue`, `startsAt` (`AAAA-MM-DDTHH:MM`), `capacity`, `price` (`100`, `100,00` ou `100.00`). Rejeição de campo responde 422 com a mensagem; mudança em evento cancelado responde 409.
