# Catraca

Venda de ingressos para eventos pequenos, do brief ao produto em modo agente.

## Como rodar

Pré-requisitos: Docker com Compose v2 e Git, em Linux ou macOS.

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

São valores de demonstração, só para uso local.
