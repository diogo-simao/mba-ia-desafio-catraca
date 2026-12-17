# Catraca: guia dos agentes

Venda de ingressos para eventos pequenos. Comece por aqui, depois leia o [PRD](docs/PRD.md) e a pasta da sua feature.

## Comandos

| Comando | O que faz |
| --- | --- |
| `./catraca subir` | constrói, sobe e carrega a seed; volta quando o produto responde |
| `./catraca derrubar` | encerra tudo que a subida iniciou; os dados ficam no volume |
| `./catraca gates` | sintaxe, rastreabilidade dos artefatos e testes automatizados, em container |
| `./catraca seed` | roda a seed de novo no ambiente que está no ar |
| `./catraca limpar` | derruba e apaga os dados deste ambiente |

Para um segundo ambiente ao mesmo tempo (worktree, avaliação), troque nome e porta:

```bash
CATRACA_PROJETO=catraca-f04 CATRACA_PORTA=22804 ./catraca subir
```

Use a mesma dupla de variáveis para derrubar. As portas deste projeto vão de 22800 a 22899.

## Mapa

| O quê | Onde |
| --- | --- |
| PRD | `docs/PRD.md` |
| Spec, plano e contrato | `docs/features/<ID>-<nome>/{spec,plano,contrato}.md` |
| Relatórios de avaliação | `docs/features/<ID>-<nome>/relatorios/` |
| Roteiro do avaliador | `docs/avaliacao.md` |
| Estado do projeto | `docs/estado.json` |
| Código compartilhado | `src/core/` |
| Código por feature | `src/features/` |
| Testes | `test/`, um arquivo por feature |

## Regras do projeto

1. **Sem dependências.** Só Node 24 e a biblioteca padrão. Não há `npm install`.
2. **Uma definição, um lugar.** Vagas, compra e mudança de status têm uma função cada. Não escreva outra consulta que recalcule a mesma coisa.
3. **Toda mudança de ingresso ou evento acontece dentro de `db.tx`**, que abre `BEGIN IMMEDIATE`. Dentro dela não há `await`.
4. **O gateway só altera ingresso `pending`.** A condição fica no `UPDATE`.
5. **Evento de outro organizador é igual a evento inexistente:** 404, sem nenhum dado. Use `ownedEvent`.
6. **Os textos do brief são contrato:** mensagens do check-in, "Ingressos esgotados" e rótulos do painel são copiados letra por letra.
7. **O contrato da API de parceiros é fixo.** Nem campo a mais.
8. **HTML só pelo `html\`\``**, que escapa os valores.
9. Textos e documentos em português; identificadores de código em inglês.

## Como uma feature anda

1. Spec, plano e contrato existem antes do código.
2. O implementador trabalha só na feature dele, escreve os testes e deixa os gates passando.
3. Outro agente, de contexto vazio, avalia contra o contrato seguindo `docs/avaliacao.md` e grava um relatório novo.
4. Item reprovado volta para correção e gera outra avaliação. Relatório commitado não muda mais.
5. `docs/estado.json` é atualizado com o status e o relatório mais recente.

Quem implementou não avalia. Cada feature tem a própria branch e entra na `main` por PR, com merge commit: squash e rebase trocam o hash citado nos relatórios. Na wave paralela, cada branch tem também o próprio worktree.
