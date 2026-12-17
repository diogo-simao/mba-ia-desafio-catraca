# F05: contrato

## Pré-requisitos

- Ambiente no ar por `./catraca subir`, com os tempos padrão do gateway.
- Organizadores A e B da seed e participante criado pela tela. As compras são feitas pela vitrine.
- O status e as vagas também podem ser lidos no banco do container, em `/data/catraca.db`.

## Itens

- **F05-V1**: evento publicado com um ingresso confirmado, um recusado e um pendente (final `0003`). Ao cancelar como A, em até 10 segundos "Meus ingressos" mostra "Estornado", "Recusado" e "Cancelado", nessa ordem de correspondência.
- **F05-V2**: 45 segundos depois da compra com final `0003` do item anterior, o ingresso continua "Cancelado".
- **F05-V3**: depois de cancelado, `GET /` não mostra o evento, `GET /eventos/<id>` responde 404 e `POST` de compra responde 404 sem criar ingresso.
- **F05-V4**: depois de cancelado, `POST` de editar e de publicar respondem 409 e os dados continuam os mesmos; a página de gestão mostra "Cancelado" e não traz formulário de edição nem de publicação.
- **F05-V5**: cancelar de novo responde 409 e os ingressos não mudam.
- **F05-V6**: cancelar um rascunho responde 409, e ele continua rascunho e pode ser publicado.
- **F05-V7**: como B, `POST` de cancelar no evento de A responde 404; como participante, 403; sem sessão, leva para `/entrar`. O evento continua na vitrine nos três casos.
- **F05-V8**: a página de gestão do evento cancelado mostra 0 vagas disponíveis, mesmo com lotação maior que os ingressos vendidos.
- **F05-V9**: em 3 rodadas, com lotação 30, disparar 30 compras pela vitrine e o cancelamento ao mesmo tempo. Ao final, e de novo depois de 6 segundos, o evento não tem ingresso `pending` nem `confirmed`.

## Mapeamento

| Critério do PRD | Itens |
| --- | --- |
| F05-C1 | F05-V1 |
| F05-C2 | F05-V4, F05-V5 |
| F05-C3 | F05-V6 |
| F05-C4 | F05-V8 |
| X-F05-F01 | F05-V7 |
| X-F05-F02 | F05-V3, F05-V4 |
| X-F05-F03 | F05-V2, F05-V9 |
