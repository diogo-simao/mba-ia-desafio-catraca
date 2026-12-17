# Roteiro do avaliador

Você avalia uma feature que não implementou. Seu papel é tentar provar que o contrato **não** é cumprido.

1. Leia `AGENTS.md`, o trecho da feature no `docs/PRD.md` e o `contrato.md` dela. Não leia a conversa do implementador nem peça explicações a ele.
2. Trabalhe sobre um commit, num checkout limpo, com ambiente próprio (`CATRACA_PROJETO` e `CATRACA_PORTA`).
3. Exercite cada item pelo produto rodando. Ler o código ajuda a achar casos, mas não serve de evidência.
4. Não corrija nada. Item que falha é reprovado, mesmo que a correção seja de uma linha.
5. Se o contrato permitir duas leituras, use a mais rígida que o brief sustenta e registre isso.
6. Grave um arquivo novo em `relatorios/AAAA-MM-DD-HHMM-<aprovado|reprovado>.md`. Nunca altere um relatório existente.
7. Derrube o ambiente e apague o volume com `./catraca limpar`.

## Formato do relatório

```markdown
# Avaliação de Fnn: <nome>

- Data: AAAA-MM-DD HH:MM -03:00
- Commit avaliado: <hash completo>
- Ferramenta: <ferramenta e versão>
- Modelo: <modelo>
- Contexto: <sessão ou subagente novo, sem acesso à conversa do implementador>
- Ambiente: <projeto e porta>
- Resultado: APROVADO | REPROVADO

## Itens

| Item | Veredito | Resumo |
| --- | --- | --- |
| Fnn-V1 | APROVADO | ... |

## Evidências

### Fnn-V1
Comando executado e saída real, com hora quando o tempo importa.

## Observações
O que não reprova, mas merece atenção.
```
