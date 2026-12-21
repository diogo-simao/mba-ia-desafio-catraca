# Fluxo do avaliador na main
- Data: 2026-12-21 15:43 -03:00
- Commit: 9f503e17f838b13231f0128bb8f25c8654e17e15
- Ferramenta: Claude Code (subagente novo, sem acesso à conversa de quem implementou)
- Modelo: Opus 5.5
- Ambiente: projeto catraca-fluxo, porta 22850
- Resultado: PASSOU

## Passos
| Passo | Resultado | Resumo |
| --- | --- | --- |
| 1 | PASSOU | `./catraca subir` em 3 s, produto em 200, as 3 contas da seed logam |
| 2 | PASSOU | E1 criado como rascunho; vitrine deslogada sem E1 e API devolve `[]` |
| 3 | PASSOU | Data de ontem rejeitada: "A data de início precisa estar no futuro."; evento não criado |
| 4 | PASSOU | E1 publicado; vitrine e API com `availableSeats` 2 e `priceCents` 10000 |
| 5 | PASSOU | Conta nova criada pela interface; compra com 0001 nasce Pendente e fica Confirmado na 5ª recarga (~4,5 s); C1 = GVC44X8K |
| 6 | PASSOU | API 202 `pending` com 0004; C2 = GJWPAJUC; listagem passa a `availableSeats` 0 |
| 7 | PASSOU | 3 s depois: 409 `sold_out`; vitrine mostra "Ingressos esgotados" para o participante novo |
| 8 | PASSOU | +46 s: T2 `declined`, E1 `availableSeats` 1; T3 confirmado em 4 s |
| 9 | PASSOU | Lotação 1 rejeitada (422); preço R$ 150,00 e lotação 3 aceitos; painel 3/0/0/0/R$ 350,00/0 |
| 10 | PASSOU* | "Ingresso já utilizado", "Ingresso não confirmado", "Ingresso inválido para este evento"; Check-ins 1. *A mensagem da primeira leitura de C1 não foi capturada (erro do avaliador, ver Observações); "Entrada liberada" foi vista com C3 no E2 |
| 11 | PASSOU | B: lista vazia, endereço de E1 404 sem dados, POSTs em E1 404; participante 403, deslogado 303 para /entrar; C3 no check-in de E1: "Ingresso inválido para este evento" |
| 12 | PASSOU | E3 criado e publicado; T5 (0003) e T6 (0001) 202; T6 confirmado em 4 s; E3 cancelado 4 s após T5 |
| 13 | PASSOU | E3 fora da vitrine e da API; compra 404 `event_not_available`; em 6 s T6 `refunded` e T5 `cancelled`; gestão sem formulário de edição, POST de edição 409 |
| 14 | PASSOU | +46 s: T5 `cancelled`, T6 `refunded`; C6 → "Evento cancelado"; painel 0/0/0/0/R$ 0,00/1 |
| 15 | PASSOU | 5 rodadas (E4 a E8), cada uma 5×202 e 25×409; painel Confirmados 5 e Vagas 0 em todas |
| 16 | PASSOU | 6 chamadas sem chave ou com chave errada: 401 `unauthorized`; cartão "123" 422 `invalid_request`; ticket inexistente 404 `ticket_not_found` |
| 17 | PASSOU | Gates exit 0 (sintaxe, artefatos, 53/53 testes); derrubar sem container e porta sem resposta; subida de novo sem erro, seed idempotente, logins da seed funcionam e os dados persistiram |
| 18 | PASSOU com ressalva | AGENTS.md, PRD, spec/plano/contrato, relatórios e estado conferem; cada relatório em um commit só; wave paralela F04/F05 confere. README ainda sem mapa dos artefatos, links dos PRs e Decisões (sabido, versão inicial) |

## Rajadas do passo 15
| Evento | 202 | 409 | Confirmados | Vagas disponíveis |
| --- | --- | --- | --- | --- |
| E4 (evt_adq19bswqqqh) | 5 | 25 | 5 | 0 |
| E5 (evt_mvwwm174g8vy) | 5 | 25 | 5 | 0 |
| E6 (evt_wl6xrikruppx) | 5 | 25 | 5 | 0 |
| E7 (evt_6typh2d87j35) | 5 | 25 | 5 | 0 |
| E8 (evt_mv55cx852z0q) | 5 | 25 | 5 | 0 |

Todas disparadas às 15:42:20; painéis lidos às 15:42:30 (Pendentes 0, Receita R$ 50,00, Estornados 0 em todos).

## Evidências

### Passo 1
- `docker ps -a --filter name=catraca-fluxo` vazio e `curl :22850` → 000 antes de subir.
- `CATRACA_PROJETO=catraca-fluxo CATRACA_PORTA=22850 ./catraca subir`: 15:38:54 → 15:38:57, `Container catraca-fluxo-app-1 Healthy`, "Produto e API no ar em http://localhost:22850".
- `GET /` 200 ("Nenhum evento à venda."). `POST /entrar`: organizador A 303 → /organizador, B 303 → /organizador, participante 303 → /.

### Passo 2
- `POST /organizador/eventos` (name=E1 Fluxo, capacity=2, price=100,00, startsAt=2027-01-21T20:00) → 303 /organizador/eventos/evt_vrgk1uj222yz; lista de A: "Rascunho", vagas 2.
- Vitrine deslogada: "Nenhum evento à venda." `GET /api/partner/events` com chave → `[]`.

### Passo 3
- `POST /organizador/eventos` com startsAt=2026-12-20T20:00 → formulário de volta com `<p class="card error" role="alert">A data de início precisa estar no futuro.</p>`; lista de A sem o evento.

### Passo 4
- `POST .../evt_vrgk1uj222yz/publicar` → 303. Vitrine lista E1 com "Vagas disponíveis: 2".
- API: `[{"id":"evt_vrgk1uj222yz","name":"E1 Fluxo","startsAt":"2027-01-21T20:00:00-03:00","priceCents":10000,"availableSeats":2}]`.

### Passo 5
- `POST /cadastro` (conta nova fluxo.novo@example.com) → 303 /.
- 15:39:22.657 `POST /eventos/evt_vrgk1uj222yz/comprar` cardNumber=4000000000000001 → 303 /meus-ingressos: "Compra recebida. Recarregue a página para ver a resposta do pagamento.", linha E1 Fluxo, R$ 100,00, **Pendente**, `GVC44X8K`.
- Recargas a cada 1 s: 15:39:23 a 15:39:26 Pendente; 15:39:27 **Confirmado**. Gateway rápido configurado em 2000–4500 ms (`src/features/gateway-simulado.js`, variáveis vazias).

### Passo 6
- 15:39:35 `POST /api/partner/events/evt_vrgk1uj222yz/purchases` (t2@example.com, 0004) → HTTP 202 `{"ticketId":"tkt_d697t6b5hvd4","code":"GJWPAJUC","status":"pending"}`.
- Listagem logo depois: `"availableSeats":0`.

### Passo 7
- 15:39:38 compra com 0001 → HTTP 409 `{"error":"sold_out"}`.
- Participante do passo 5, página do evento: "Vagas disponíveis: 0" e `<strong>Ingressos esgotados</strong>`; vitrine também mostra "Ingressos esgotados" no card de E1.

### Passo 8
- 15:40:21 (+46 s) `GET /api/partner/tickets/tkt_d697t6b5hvd4` → 200 `{"ticketId":"tkt_d697t6b5hvd4","code":"GJWPAJUC","eventId":"evt_vrgk1uj222yz","status":"declined","checkedIn":false}`; listagem `"availableSeats":1`.
- 15:40:21 T3 (0001) → 202 `tkt_eks6zs50t66a`, code 5QDB5XLD; pending em +1/+2/+3 s, **confirmed** em +4 s (15:40:25).

### Passo 9
- `POST .../editar` capacity=1 → HTTP 422, "A lotação não pode ficar menor que as vagas ocupadas (2)."
- capacity=3, price=150,00 → 303; gestão "Lotação: 3", "Vagas disponíveis: 1"; API `"priceCents":15000`.
- T4 (0001) → 202 `tkt_97kdk7o0gblc` (ZRPPKR8F); após 6 s `confirmed`.
- Painel: Confirmados 3, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 350,00, Estornados 0 (100 + 100 + 150, bate com os ingressos: T1, T3 e T4 confirmados, T2 recusado).

### Passo 10
- `POST .../checkin` code=GVC44X8K (primeira vez): 303; o avaliador não guardou o cookie da mensagem, mas o painel passou a Check-ins 1.
- GVC44X8K de novo → `Ingresso já utilizado`; GJWPAJUC → `Ingresso não confirmado`; ZZZZZZZZ → `Ingresso inválido para este evento`. Na recarga seguinte a mensagem some.
- Painel: Confirmados 3, Pendentes 0, Check-ins 1, Vagas 0, Receita R$ 350,00, Estornados 0.
- Endereço copiado: `/organizador/eventos/evt_vrgk1uj222yz`.

### Passo 11
- B, `/organizador`: "Você ainda não criou nenhum evento."
- B, endereço de E1: HTTP 404 "Evento não encontrado"; 0 ocorrências de "E1 Fluxo", "Teatro", "GVC44X8K", "350", "Confirmados".
- Extra: B em POST checkin/editar/publicar/cancelar de E1 → 404 nas quatro, sem dados; E1 intacto (API e painel iguais).
- B cria e publica E2 (evt_4bb1el22f4fq, lotação 1, `priceCents` 2000 na API); compra pela API com 0001 → 202 `tkt_i930bjvafskb`, C3 = CMH4JAR8, `confirmed` em 6 s.
- Participante da seed: endereço de E1 → 403 "Você não tem acesso a esta área", 0 ocorrências de dados; `/organizador` → 403.
- Deslogado: endereço de E1 → 303 /entrar, 0 ocorrências de dados; `/organizador` → 303 /entrar.
- A, check-in de C3 em E1 → `Ingresso inválido para este evento`.
- Complementar: B, check-in de C3 em E2 → `Entrada liberada`.

### Passo 12
- E3 = evt_26aojk0xqdr7 (lotação 5, R$ 50,00), publicado (303).
- 15:41:29 T5 (0003) → 202 `tkt_gewr4ahcfd9k` (LYVDVCKC); 15:41:29 T6 (0001) → 202 `tkt_p8b5mfaoie2e`, C6 = YMH7MU2G.
- 15:41:33 T6 `confirmed`, T5 `pending`; painel 1/1/0/3/R$ 50,00/0.
- 15:41:33 (+4 s da compra de T5) `POST .../cancelar` confirm=sim → "Evento cancelado."

### Passo 13
- 15:41:39: T6 `refunded`, T5 `cancelled`.
- API lista só E1 e E2; vitrine sem "E3 Fluxo"; `/eventos/evt_26aojk0xqdr7` → 404.
- Compra em E3 → HTTP 404 `{"error":"event_not_available"}`.
- Gestão de E3: "Situação: Cancelado", seção "Evento cancelado", sem o formulário "Editar evento" e sem botão de publicar ou cancelar.
- POST direto em `.../editar` → HTTP 409 "Evento cancelado não pode ser alterado"; nome continua "E3 Fluxo".

### Passo 14
- 15:42:15 (+46 s de T5): T5 `cancelled`, T6 `refunded`.
- Check-in C6 (YMH7MU2G) em E3 → `Evento cancelado`.
- Painel E3: Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 0,00, Estornados 1.

### Passo 15
- Para cada evento (lotação 5, R$ 10,00, publicado): `seq 30 | xargs -P 30 -I{} curl ... -d '{"buyerEmail":"carga{}-En@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c` → `5 202` / `25 409` nas 5 rodadas.
- Painéis 10 s depois (15:42:30): todos `Confirmados 5 Pendentes 0 Check-ins 0 Vagas disponíveis 0 Receita R$ 50,00 Estornados 0`.
- Compra extra em E4 → `{"error":"sold_out"}` (409).

### Passo 16
- Sem cabeçalho: GET events, POST purchases, GET tickets → `{"error":"unauthorized"} 401` nas três.
- `X-Api-Key: errada`: as três → `{"error":"unauthorized"} 401`.
- `"cardNumber":"123"` → `{"error":"invalid_request"} 422`.
- `GET /api/partner/tickets/tkt_naoexiste000` → `{"error":"ticket_not_found"} 404`.
- Corpo do ticket só com `ticketId, code, eventId, status, checkedIn`.

### Passo 17
- `./catraca gates` (15:42:40 → 15:42:51) exit 0: "== Sintaxe", "== Artefatos: 6 features, 54 critérios, 14 dependências: tudo ligado.", "== Testes": tests 53, pass 53, fail 0.
- `./catraca derrubar` exit 0 (container e rede removidos); `docker ps -a --filter name=catraca-fluxo` vazio; `curl :22850` → 000, exit 7 (conexão recusada). O volume `catraca-fluxo_dados` ficou, como o AGENTS.md descreve.
- `./catraca subir` de novo (15:43:00 → 15:43:03) exit 0, Healthy; log: "Seed: organizador.a@catraca.test já existia" (idem B e participante), "Catraca ouvindo na porta 3000".
- Login A, B e participante da seed → 303. Lista de A com E1, E3, E4 a E8; API com os eventos à venda; participante novo loga e vê C1 Confirmado.

### Passo 18
- `CLAUDE.md` aponta para `AGENTS.md`; AGENTS.md tem subir, derrubar, gates e o mapa (PRD, spec/plano/contrato, relatórios, avaliação, estado, código, testes).
- PRD: seções 5 (F01 a F06), 6 (grafo e waves), 7 (critérios cross-feature), 9 (fora de escopo). O gate de artefatos confirma 54 critérios e 14 dependências ligados.
- Cada pasta `docs/features/F0n-*` tem spec.md, plano.md, contrato.md e relatorios/.
- `docs/estado.json`: F01 a F06 `concluida`; os 6 caminhos de relatório existem.
- `git log --format="%h %ad" --date=iso -- <relatório>`: uma linha só para cada um: F01 8f1a49c, F02 72f6cb9, F03 4613630, F04 680a048, F05 323da3f, F06 1ffff21.
- Cabeçalho dos 6 relatórios: Data, Commit avaliado, Ferramenta (Claude Code 2.1.318), Modelo (Claude Opus 5.5), Resultado APROVADO.
- Wave paralela (wave 4, F04 e F05): PR #4 do primeiro commit 8caac0a (11:17:53) ao último 680a048 (11:24:49); PR #5 do primeiro 1cce582 (11:18:05) ao último d27ecd4 (11:30:08). Os dois primeiros commits são anteriores ao último commit do outro PR. Merges #4 (38ddf52) e #5 (74d4e6a) com merge commit na main.
- README da main tem Como rodar, Endereços e Credenciais. **Faltam**: Mapa dos artefatos, links dos PRs da wave paralela e Decisões (stack, R07 sob concorrência, resposta assíncrona do gateway, isolamento da avaliação). É sabido que esse README é a versão inicial e será trocado.

### Limpeza
- `./catraca limpar` exit 0: container, volume `catraca-fluxo_dados` e rede `catraca-fluxo_default` removidos.
- `docker ps -a`, `docker volume ls` e `docker network ls` sem nada de catraca-fluxo; `curl :22850` → 000.

## Observações
- Passo 10: a mensagem do check-in é um flash guardado em cookie e mostrado depois do 303. Na primeira leitura de C1 o curl do avaliador não gravou o cookie, então "Entrada liberada" não foi visto para C1. O painel subiu para Check-ins 1 e a segunda leitura deu "Ingresso já utilizado", o que prova que C1 entrou. "Entrada liberada" foi visto letra por letra com C3 no E2 do organizador B. Não é falha do produto.
- Passo 5: a confirmação apareceu na 5ª recarga, perto do limite de 5 s (gateway rápido sorteia entre 2 e 4,5 s, mais a latência das recargas). Passou, mas com pouca folga. Uma recarga feita exatamente em 5,0 s depois de um sorteio de 4,5 s ainda passa.
- `docs/estado.json` traz `"pr": null` na F06, mas o PR #6 já foi mergeado (9f503e1). Vale preencher o link.
- O relatório da F05 avaliou bd84916; depois dele a branch recebeu o merge d27ecd4 (F04 da main) antes do PR #5. O estado integrado é coberto por este fluxo na main, que passou.
- Os passos 2, 3 e 4 também mostraram mensagens e estados coerentes na interface: rascunho fora da vitrine, erro de data e publicação.
- `./catraca limpar` não remove as imagens `catraca-fluxo-app:latest` e `catraca-fluxo-gates:latest` (172 MB cada). Ficaram no host; não são container, volume nem rede.
- Os endereços do README usam a porta 22800; o fluxo rodou na 22850 com `CATRACA_PORTA`, como o README e o AGENTS.md orientam.
