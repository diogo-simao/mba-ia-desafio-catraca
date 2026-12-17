# F03: contrato

## Pré-requisitos

- Ambiente no ar por `./catraca subir`, com os tempos padrão do gateway.
- Organizador A da seed para criar e publicar eventos; contas de participante criadas pela tela.

## Itens

- **F03-V1**: `POST /eventos/<id>/comprar` com cartão final `0003` responde 303 em menos de 1 segundo; "Meus ingressos" mostra o ingresso "Pendente" e a vitrine mostra uma vaga a menos.
- **F03-V2**: cartões com 15 dígitos, 17 dígitos, vazio e com letras respondem 422, e as vagas e "Meus ingressos" não mudam.
- **F03-V3**: compra com final `0001` aparece "Pendente" logo em seguida e "Confirmado" em até 5 segundos. Repetir 5 vezes.
- **F03-V4**: compra com final `0002` e com final `9999` continua "Pendente" antes de 2 segundos e fica "Recusado" até 5 segundos; a vaga volta para a vitrine.
- **F03-V5**: compra com final `0003` está "Pendente" aos 29 segundos e "Confirmado" aos 41; com final `0004`, "Pendente" aos 29 e "Recusado" aos 41, com a vaga ocupada até a resposta e livre depois.
- **F03-V6**: em evento de lotação 1 já vendido, a vitrine e a página do evento mostram "Ingressos esgotados" sem formulário de compra, e um `POST` direto responde 409 com "Ingressos esgotados".
- **F03-V7**: em 3 rodadas, cada uma em evento novo de lotação 5, 30 `POST` simultâneos de compra pela vitrine criam exatamente 5 ingressos; a vitrine nunca mostra vaga negativa.
- **F03-V8**: `./catraca gates` roda o teste de concorrência com mais de um processo no mesmo banco e mostra que ele passou.
- **F03-V9**: cada ingresso tem código diferente; "Meus ingressos" mostra evento, status e código, e outra conta não vê esses ingressos.
- **F03-V10**: com uma compra final `0001` pendente, reiniciar o container do produto não perde a resposta: o ingresso fica "Confirmado" depois que o produto volta.
- **F03-V11**: `POST` de compra sem sessão leva para `/entrar` e, com a sessão do organizador, responde 403; nenhum ingresso é criado.
- **F03-V12**: conta criada na hora por `/cadastro` compra e vê o ingresso.
- **F03-V13**: `POST` de compra em rascunho responde 404 e não cria ingresso.
- **F03-V14**: com 2 compras confirmadas em evento de lotação 3, editar a lotação para 1 é rejeitado e para 2 é aceito. Mudar o preço depois da compra não muda `price_cents` do ingresso já vendido (conferir no banco do container).

## Mapeamento

| Critério do PRD | Itens |
| --- | --- |
| F03-C1 | F03-V1 |
| F03-C2 | F03-V2 |
| F03-C3 | F03-V3 |
| F03-C4 | F03-V4 |
| F03-C5 | F03-V5 |
| F03-C6 | F03-V6 |
| F03-C7 | F03-V7, F03-V8 |
| F03-C8 | F03-V9 |
| F03-C9 | F03-V10 |
| F03-C10 | F03-V11 |
| X-F03-F01 | F03-V9, F03-V12 |
| X-F03-F02 | F03-V1, F03-V13, F03-V14 |
