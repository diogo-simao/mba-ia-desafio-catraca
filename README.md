# Catraca

Venda de ingressos para eventos pequenos, do brief ao produto em modo agente.

## Como rodar

Pré-requisitos: Docker com Compose v2 e Git, em Linux ou macOS. Não precisa de Node na máquina: o produto, a seed e os gates rodam em container.

| O quê | Comando |
| --- | --- |
| Subir, com a seed carregada | `./catraca subir` |
| Derrubar | `./catraca derrubar` |
| Rodar os gates | `./catraca gates` |

Os dados ficam num volume Docker e continuam lá depois de derrubar. Para apagar tudo e começar do zero, use `./catraca limpar`.

## Endereços

| O quê | Endereço |
| --- | --- |
| Produto (`$WEB`) | `http://localhost:22800` |
| API de parceiros (`$API`) | `http://localhost:22800` |

Se a porta 22800 estiver ocupada, escolha outra: `CATRACA_PORTA=22801 ./catraca subir`.

## Credenciais

| Conta | E-mail | Senha |
| --- | --- | --- |
| Organizador A | `organizador.a@catraca.test` | `catraca-org-a` |
| Organizador B | `organizador.b@catraca.test` | `catraca-org-b` |
| Participante | `participante@catraca.test` | `catraca-participante` |

Chave de parceiro (`$KEY`): `parceiro-demo-catraca`

São valores de demonstração, só para uso local. O gateway de pagamento é simulado e não usa nenhuma chave.

## Mapa dos artefatos

| O quê | Onde |
| --- | --- |
| Guia dos agentes | [`AGENTS.md`](AGENTS.md) (o [`CLAUDE.md`](CLAUDE.md) aponta para ele) |
| PRD | [`docs/PRD.md`](docs/PRD.md) |
| Roteiro do avaliador | [`docs/avaliacao.md`](docs/avaliacao.md) |
| Estado do projeto | [`docs/estado.json`](docs/estado.json) |
| Código compartilhado e por feature | `src/core/` e `src/features/` |
| Testes | `test/`, um arquivo por feature |

Cada feature tem `spec.md`, `plano.md`, `contrato.md` e a pasta `relatorios/`:

| Feature | Pasta | Wave | PR |
| --- | --- | --- | --- |
| F01 Contas, acesso e ambiente | [`docs/features/F01-contas-e-ambiente`](docs/features/F01-contas-e-ambiente) | 1 | [#1](https://github.com/diogo-simao/mba-ia-desafio-catraca/pull/1) |
| F02 Eventos, vagas e vitrine | [`docs/features/F02-eventos-e-vitrine`](docs/features/F02-eventos-e-vitrine) | 2 | [#2](https://github.com/diogo-simao/mba-ia-desafio-catraca/pull/2) |
| F03 Compra e pagamento | [`docs/features/F03-compra-e-pagamento`](docs/features/F03-compra-e-pagamento) | 3 | [#3](https://github.com/diogo-simao/mba-ia-desafio-catraca/pull/3) |
| F04 API de parceiros | [`docs/features/F04-api-de-parceiros`](docs/features/F04-api-de-parceiros) | 4, paralela | [#4](https://github.com/diogo-simao/mba-ia-desafio-catraca/pull/4) |
| F05 Cancelamento de evento | [`docs/features/F05-cancelamento`](docs/features/F05-cancelamento) | 4, paralela | [#5](https://github.com/diogo-simao/mba-ia-desafio-catraca/pull/5) |
| F06 Portaria e painel | [`docs/features/F06-portaria-e-painel`](docs/features/F06-portaria-e-painel) | 5 | [#6](https://github.com/diogo-simao/mba-ia-desafio-catraca/pull/6) |

**Wave paralela:** F04 e F05 foram implementadas ao mesmo tempo, por dois agentes, cada uma no próprio worktree e na própria branch, e entraram na `main` pelos PRs [#4](https://github.com/diogo-simao/mba-ia-desafio-catraca/pull/4) e [#5](https://github.com/diogo-simao/mba-ia-desafio-catraca/pull/5). O primeiro commit da F04 é das 11:17:53 e o da F05 das 11:18:05, ambos de 21/12/2026; os últimos commits são das 11:24:49 e 11:25:48. O PR #5 teve conflito em `src/app.js` e `docs/estado.json` depois do merge do #4, resolvido com um merge da `main` na branch.

## Decisões

### Stack

Node 24 sem nenhuma dependência: `node:http`, `node:sqlite` e `node:test`, com o HTML montado no servidor. Um container só, com limite de 256 MiB, e o banco SQLite num volume. A máquina do avaliador já tem Node e Docker, então não há `npm install`, imagem de banco nem passo extra para subir. O SQLite permite um escritor por vez, que é exatamente a garantia que R07 precisa. Recarregar a página atende ao brief, então não há front-end separado.

### R07 sob concorrência

Toda compra, da vitrine ou da API, passa por uma função só, `purchase` (`src/features/compras.js`). Ela roda dentro de `db.tx`, que abre `BEGIN IMMEDIATE`: a trava de escrita é pega antes de contar as vagas, então a contagem e a inserção do ingresso acontecem sem outra compra no meio. A segunda compra espera a trava (`busy_timeout` de 5 s) e conta depois que a primeira gravou. Um gatilho no banco recusa ingresso acima da lotação, como segunda barreira para qualquer código que esqueça a regra.

A prova está em `test/f03-compra.test.js`: 6 processos separados disputando o mesmo arquivo de banco em 20 rodadas, uma rajada de 30 compras pela vitrine em 10 rodadas e, em `test/f04-parceiros.test.js`, a rajada pela API em 5 rodadas. Um teste de controle, sem a transação e sem o gatilho, precisa vender além da lotação, para mostrar que o teste enxerga o defeito.

### Resposta assíncrona do gateway

A compra grava, na mesma transação do ingresso, uma cobrança em `gateway_charges` já com o resultado e a hora de entregá-lo (2 a 4,5 s ou 30,5 a 39,5 s, dentro das faixas do brief). A requisição responde na hora com o ingresso pendente. Um laço a cada 200 ms entrega as respostas vencidas com `UPDATE ... WHERE status = 'pending'`, então a resposta que chega depois de um cancelamento não encontra o que mudar. Como a cobrança está no banco, um reinício do servidor não perde nenhuma resposta. O número do cartão não é gravado.

### Avaliação isolada do implementador

Cada feature foi avaliada por um subagente novo do Claude Code, de contexto vazio, que não viu a conversa de quem implementou. O avaliador recebe só o roteiro de [`docs/avaliacao.md`](docs/avaliacao.md) e trabalha num clone limpo do commit avaliado, com projeto Compose e porta próprios. Ele exercita cada item do contrato com o produto rodando e grava um relatório novo, com data, commit, ferramenta, modelo e veredito por item com evidência. O implementador só copia o relatório para a branch, sem alterar nada. Parte dos pontos que os avaliadores anotaram sem reprovar foi corrigida na feature seguinte, com teste (`GET //`, tamanho da senha, separador de milhar no preço e publicação de rascunho vencido), e o avaliador dela repetiu os itens afetados. Os que ficaram em aberto estão em [Pendências conhecidas](#pendências-conhecidas).

O roteiro completo do avaliador do brief foi rodado na `main` final, a partir de um clone limpo. O resultado está em [`docs/fluxo-final.md`](docs/fluxo-final.md).

## Pendências conhecidas

Observações dos avaliadores que não reprovaram nenhum item e não foram tratadas:

- o cartão da compra pela vitrine passa por `trim` antes da validação;
- a compra pela API com JSON válido e sem `Content-Type: application/json` é aceita;
- `GET /api/partner/tickets/`, com o ID vazio, responde 404 com `not_found`, rota que o contrato não define;
- senha de 8 espaços, o e-mail `a@b..c` e um nome de evento feito só do caractere U+200B são aceitos;
- republicar um evento já publicado responde 303, sem efeito;
- `./catraca limpar` apaga containers, rede e volume, mas mantém as imagens do projeto.

## Ferramentas

Claude Code (modelo Claude Opus 5.5) na especificação, na implementação e nas avaliações, cada papel num agente separado.
