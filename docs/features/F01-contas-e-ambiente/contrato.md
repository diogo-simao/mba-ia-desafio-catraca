# F01: contrato

## Pré-requisitos

- Docker com Compose e Git. Clone limpo do commit avaliado.
- `CATRACA_PROJETO` e `CATRACA_PORTA` próprios do avaliador. `$WEB` é `http://localhost:$CATRACA_PORTA`.
- `curl` com arquivo de cookies (`-c` e `-b`) ou um navegador.

## Itens

- **F01-V1**: num clone limpo, `./catraca subir` termina com código 0 e `GET $WEB/` responde 200, sem outro comando.
- **F01-V2**: logo após a subida, as três contas da seed que estão no README entram: `POST /entrar` responde 303 e grava cookie de sessão.
- **F01-V3**: `./catraca derrubar` termina com código 0; `docker ps` não lista container do projeto e a porta não responde.
- **F01-V4**: subir de novo depois de derrubar termina com código 0, e as três contas da seed continuam entrando.
- **F01-V5**: `./catraca gates` termina com código 0 e mostra quantos testes rodaram, com número maior que zero e nenhuma falha.
- **F01-V6**: `./catraca seed`, duas vezes seguidas, termina com código 0; as contas da seed continuam entrando e uma conta criada antes pela tela também.
- **F01-V7**: `POST /cadastro` com nome, e-mail novo e senha de 8 caracteres cria a conta e entra; depois de `POST /sair` o cookie antigo não vale mais; `POST /entrar` com as mesmas credenciais funciona.
- **F01-V8**: `POST /cadastro` responde 422 e não cria conta para: nome vazio, e-mail `semarroba`, senha de 7 caracteres e e-mail já usado, inclusive com maiúsculas trocadas.
- **F01-V9**: `GET /organizador` sem sessão não mostra a área e leva para `/entrar`; com a sessão do participante responde 403 sem dados de eventos; com a do organizador responde 200.
- **F01-V10**: `POST /cadastro` com o campo extra `role=organizer` cria uma conta que recebe 403 em `GET /organizador`.

## Mapeamento

| Critério do PRD | Itens |
| --- | --- |
| F01-C1 | F01-V1, F01-V2 |
| F01-C2 | F01-V3, F01-V4 |
| F01-C3 | F01-V5 |
| F01-C4 | F01-V2, F01-V6 |
| F01-C5 | F01-V7 |
| F01-C6 | F01-V8 |
| F01-C7 | F01-V9 |
| F01-C8 | F01-V10 |
