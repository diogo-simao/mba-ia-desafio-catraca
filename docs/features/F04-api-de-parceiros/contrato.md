# F04: contrato

## Pré-requisitos

- Ambiente no ar por `./catraca subir`; `$API` é `http://localhost:$CATRACA_PORTA` e `$KEY` é a chave do README.
- Organizador A da seed para criar, editar e publicar eventos pela tela, e um participante para comprar na vitrine.

## Itens

- **F04-V1**: `GET $API/api/partner/events` responde 200 com JSON; cada item tem exatamente `id`, `name`, `startsAt` (com `-03:00`), `priceCents` e `availableSeats`, com os tipos do contrato.
- **F04-V2**: rascunho não aparece na listagem; publicado pela tela, aparece com preço e vagas corretos; depois de editar preço e lotação, a listagem mostra os valores novos.
- **F04-V3**: compra válida responde 202 com exatamente `ticketId`, `code` e `status` `pending`, em menos de 1 segundo.
- **F04-V4**: respondem 422 com `{"error":"invalid_request"}`: corpo que não é JSON, corpo vazio, lista no lugar de objeto, falta de `buyerEmail`, falta de `cardNumber`, e-mail `semarroba`, cartão `123`, com 17 dígitos e com letras.
- **F04-V5**: respondem 404 com `{"error":"event_not_available"}`: evento inexistente e rascunho. Corpo inválido em evento inexistente responde 422, e corpo inválido em evento esgotado também.
- **F04-V6**: evento sem vaga responde 409 com `{"error":"sold_out"}`.
- **F04-V7**: as três rotas, sem o cabeçalho e com chave errada, respondem 401 com `{"error":"unauthorized"}`, inclusive com corpo inválido ou recurso inexistente.
- **F04-V8**: com o cookie de um organizador e sem chave, as três rotas respondem 401; com a chave e sem cookie, funcionam.
- **F04-V9**: `GET $API/api/partner/tickets/<id>` responde 200 com exatamente `ticketId`, `code`, `eventId`, `status` e `checkedIn` booleano; um ID inexistente responde 404 com `{"error":"ticket_not_found"}`.
- **F04-V10**: compra pela API com final `0001` fica `confirmed` em até 5 segundos e com final `0002` fica `declined`, com a vaga de volta na listagem.
- **F04-V11**: em evento de lotação 2, uma compra na vitrine e uma pela API deixam `availableSeats` em 0; a terceira compra é recusada nos dois canais.
- **F04-V12**: o ingresso comprado na vitrine é consultável pela API. O ID está no banco do container, na tabela `tickets`.
- **F04-V13**: em 5 rodadas, cada uma em evento novo de lotação 5, a rajada do passo 15 do brief dá exatamente 5 respostas 202 e 25 respostas 409, e `availableSeats` termina em 0.

## Mapeamento

| Critério do PRD | Itens |
| --- | --- |
| F04-C1 | F04-V1, F04-V2 |
| F04-C2 | F04-V3 |
| F04-C3 | F04-V4, F04-V5, F04-V6, F04-V7 |
| F04-C4 | F04-V7 |
| F04-C5 | F04-V9, F04-V12 |
| F04-C6 | F04-V13 |
| X-F04-F01 | F04-V8 |
| X-F04-F02 | F04-V2 |
| X-F04-F03 | F04-V10, F04-V11, F04-V12 |
