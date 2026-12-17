# F02: contrato

## Pré-requisitos

- Ambiente no ar por `./catraca subir`, com as contas da seed do README.
- Sessões separadas para organizador A, organizador B, participante e visitante.
- Antes de F03 não há compra. Para F02-V7, ingressos podem ser inseridos direto no banco do container; o comando de exemplo está no item.

## Itens

- **F02-V1**: como A, `POST /organizador/eventos` com campos válidos responde 303 para `/organizador/eventos/<id>`; essa página abre, mostra os dados e o estado "Rascunho".
- **F02-V2**: criar é rejeitado com 422, sem aumentar a lista de eventos, para cada caso isolado: nome vazio, local vazio, data vazia, data de ontem, dia inexistente (`2027-02-31T20:00`), lotação `0`, `-1`, `1.5` e vazia, preço `0`, `-10` e `abc`.
- **F02-V3**: editar com os mesmos casos responde 422, e a página de gestão reaberta mostra os valores anteriores.
- **F02-V4**: evento em rascunho não aparece em `GET /`, e `GET /eventos/<id>` responde 404 sem dados dele.
- **F02-V5**: depois de publicar, `GET /` sem sessão mostra nome, data, local, preço no formato `R$ 100,00` e vagas disponíveis iguais à lotação.
- **F02-V6**: editar um evento publicado com dados válidos é aceito e a vitrine mostra os valores novos.
- **F02-V7**: num evento de lotação 5 com 2 ingressos `confirmed`, 1 `pending`, 1 `declined` e 1 `refunded`, editar a lotação para 2 é rejeitado com 422, para 3 é aceito, e a vitrine passa a mostrar zero vagas. Inserção de exemplo: `docker compose -p $CATRACA_PROJETO exec app node -e "..."` usando `node:sqlite` em `/data/catraca.db`.
- **F02-V8**: `GET /organizador` como A mostra o evento de A; como B, não mostra.
- **F02-V9**: `GET` na página de gestão do evento de A, como B, responde 404 sem nome, local, preço nem números do evento. `POST` de editar e de publicar, como B, também respondem 404 e não mudam o evento.
- **F02-V10**: o mesmo endereço, como participante, responde 403, e como visitante leva para `/entrar`; nenhum dos dois mostra dados do evento.

## Mapeamento

| Critério do PRD | Itens |
| --- | --- |
| F02-C1 | F02-V1 |
| F02-C2 | F02-V2 |
| F02-C3 | F02-V3, F02-V6 |
| F02-C4 | F02-V4, F02-V5 |
| F02-C5 | F02-V7 |
| F02-C6 | F02-V8, F02-V9 |
| X-F02-F01 | F02-V8, F02-V9, F02-V10 |
