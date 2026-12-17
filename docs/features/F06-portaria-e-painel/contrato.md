# F06: contrato

## Pré-requisitos

- Ambiente no ar por `./catraca subir`, com os tempos padrão do gateway, a partir da `main` já com F04 e F05.
- Organizadores A e B e participante da seed, e a chave de parceiro do README.

## Itens

- **F06-V1**: código inexistente resulta em `Ingresso inválido para este evento`.
- **F06-V2**: código confirmado de outro evento, do mesmo organizador e de B, resulta em `Ingresso inválido para este evento`.
- **F06-V3**: ingresso pendente e ingresso recusado resultam em `Ingresso não confirmado`; o pendente, depois de confirmado, resulta em `Entrada liberada`.
- **F06-V4**: ingresso confirmado resulta em `Entrada liberada`; o mesmo código de novo, em `Ingresso já utilizado`.
- **F06-V5**: em evento cancelado, o código que já tinha passado, o confirmado que não passou e o que estava pendente resultam em `Evento cancelado`; o código de outro evento resulta em `Ingresso inválido para este evento`.
- **F06-V6**: 10 check-ins simultâneos do mesmo código confirmado deixam o painel com Check-ins 1 e apenas uma resposta `Entrada liberada`. Como a mensagem é guardada por sessão, use uma sessão de A por requisição.
- **F06-V7**: evento novo mostra Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis igual à lotação, Receita R$ 0,00 e Estornados 0.
- **F06-V8**: repetir os passos 2 a 10 do Fluxo do avaliador do brief: o painel mostra exatamente os números do passo 9 (Confirmados 3, Receita R$ 350,00) e Check-ins 1 no passo 10.
- **F06-V9**: com vendas da vitrine e da API no mesmo evento, cada número do painel bate com a contagem dos ingressos no banco do container, também depois de reiniciar o container.
- **F06-V10**: aumentar a lotação aumenta "Vagas disponíveis" no painel no mesmo número.
- **F06-V11**: ingresso comprado pela API entra com `Entrada liberada`, e a consulta pela API passa a mostrar `checkedIn` verdadeiro e `status` `confirmed`.
- **F06-V12**: cancelar um evento com um confirmado, um que já entrou e um pendente deixa o painel com Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 0,00 e Estornados 2.
- **F06-V13**: como B, a gestão do evento de A responde 404 sem números nem mensagens, e `POST` de check-in com código válido de A responde 404 sem marcar a entrada. Como participante, 403; sem sessão, leva para `/entrar`.
- **F06-V14**: repetir os passos 12 a 14 do Fluxo do avaliador: evento cancelado fora da listagem da API, compra 404 com `event_not_available`, `refunded` e `cancelled` em até 10 segundos e `cancelled` mantido 45 segundos depois da compra lenta.

## Mapeamento

| Critério do PRD | Itens |
| --- | --- |
| F06-C1 | F06-V1, F06-V3, F06-V4, F06-V5 |
| F06-C2 | F06-V5 |
| F06-C3 | F06-V6 |
| F06-C4 | F06-V7, F06-V8, F06-V12 |
| F06-C5 | F06-V9 |
| X-F06-F01 | F06-V13 |
| X-F06-F02 | F06-V2, F06-V10 |
| X-F06-F03 | F06-V3, F06-V8 |
| X-F06-F04 | F06-V9, F06-V11 |
| X-F06-F05 | F06-V5, F06-V12 |
| I-F04-F05 | F06-V14 |
