# F01: spec

## Escopo

Base sobre a qual as outras features encaixam: processo, banco, HTTP, sessão, papéis, seed e comandos.

## Decisões

| # | Decisão | Motivo |
| --- | --- | --- |
| D1 | Node 24 LTS, um processo, sem dependências: `node:http`, `node:sqlite`, `node:test` | nada para instalar, imagem pequena, pouca memória; HTML no servidor basta porque recarregar a página atende ao brief |
| D2 | SQLite em arquivo, num volume Docker, modo WAL | um escritor por vez é exatamente o que a regra R07 precisa, sem subir outro container |
| D3 | `db.tx(fn)` abre `BEGIN IMMEDIATE`, roda `fn` síncrona e confirma ou desfaz | leitura e escrita da mesma decisão ficam na mesma trava |
| D4 | Senha com `scrypt` e sal por conta | biblioteca padrão |
| D5 | Sessão no banco; o cookie leva um token aleatório e o banco guarda só o hash dele; `HttpOnly`, `SameSite=Lax` | `SameSite=Lax` impede que outro site envie os formulários em nome do usuário |
| D6 | O papel sai sempre do banco, nunca do formulário | R13 |
| D7 | Seed com e-mails fixos e `INSERT ... ON CONFLICT DO NOTHING`, rodada a cada subida | pode repetir sem duplicar nem apagar |
| D8 | Porta publicada só em `127.0.0.1`, padrão 22800 | máquina local |
| D9 | O tamanho da senha conta caracteres Unicode, não unidades UTF-16 | um emoji valia por dois; apontado na primeira avaliação da F01 |

## Contrato interno que esta feature provê

```js
// cada feature exporta isto e entra na lista de src/app.js
export default { id, migrations: [sql], register(app) }

app.get(path, handler)            // path com :param
app.post(path, handler)
app.guard(prefixo, fn)             // roda antes de qualquer rota do prefixo; devolve resposta para barrar
handler(ctx)                      // ctx: params, body, user, req; devolve resposta
ctx.user                          // null ou { id, name, email, role }
requireRole(ctx, 'organizer')     // visitante vai para /entrar; papel errado recebe 403
setFlash(ctx, mensagem)           // aparece uma vez na próxima página
navLinks.push({ role, href, label })  // item do menu por papel
db.tx(fn)
```

## Dados

`users(id, name, email único, password_hash, role, created_at)` com `role` em `participant` ou `organizer`.
`sessions(token_hash, user_id, flash, expires_at)`.

## Rotas

| Rota | Resultado |
| --- | --- |
| `GET /saude` | 200 quando o produto está pronto |
| `GET /cadastro`, `POST /cadastro` (`name`, `email`, `password`) | cria participante e já entra; erro responde 422 com o formulário |
| `GET /entrar`, `POST /entrar` (`email`, `password`) | entra; erro responde 401 |
| `POST /sair` | encerra a sessão no banco e apaga o cookie |

Senha com 8 caracteres ou mais. E-mail é guardado em minúsculas.
