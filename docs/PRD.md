# PRD: Catraca, MVP

## 1. Problema e objetivo

A Catraca vende ingressos para eventos pequenos. Na primeira tentativa, cada feature funcionava sozinha e o conjunto falhava: evento cancelado deixava gente entrar, o painel somava estorno como receita e um show de 100 lugares vendeu 112 ingressos.

O MVP precisa vender, cancelar, conferir na porta e prestar contas **sobre os mesmos dados e as mesmas definições**. Por isso este PRD dá tanto peso às ligações entre as features quanto às features.

Sucesso é o fluxo completo valer na `main`, com as 13 regras do brief (R01 a R13) juntas.

## 2. Quem usa

| Perfil | Conta | O que faz |
| --- | --- | --- |
| Visitante | sem login | vê a vitrine |
| Participante | cria a própria | compra e vê os próprios ingressos |
| Organizador | vem da seed | cria e opera os próprios eventos |
| Parceiro | chave de API | vende pela API de parceiros |

## 3. Vocabulário comum

Estas definições valem para todas as features. Nenhuma feature recria uma delas por conta própria.

- **Estado do evento:** `draft`, `published`, `cancelled`. Só `published` vende e aparece na vitrine e na API.
- **Status do ingresso:** `pending` (pendente), `confirmed` (confirmado), `declined` (recusado), `cancelled` (cancelado), `refunded` (estornado). Passagem pelo check-in é um dado à parte, não um status.
- **Vagas ocupadas:** ingressos `pending` mais `confirmed`.
- **Vagas disponíveis:** lotação menos vagas ocupadas; zero em evento cancelado.
- **Valor pago:** preço do evento copiado para o ingresso no momento da compra.

## 4. Regras do brief

| Regra | Resumo |
| --- | --- |
| R01 | Evento tem nome, início, local, lotação (inteiro, mínimo 1) e preço maior que zero; início no futuro ao criar e ao editar |
| R02 | Nasce rascunho; só publicado e não cancelado aparece e vende |
| R03 | Lotação nunca abaixo das vagas ocupadas; preço novo vale só para compras seguintes |
| R04 | Página de gestão com endereço próprio |
| R05 | Definição de vagas ocupadas e disponíveis |
| R06 | Um ingresso por compra, nasce pendente, ocupa vaga e responde sem esperar o gateway |
| R07 | Sem vaga, a compra é recusada; ocupadas nunca passam da lotação, nem com compras simultâneas |
| R08 | Aprovado vira confirmado; recusado vira recusado e libera a vaga |
| R09 | Código único; "Meus ingressos" mostra evento, status e código |
| R10 | Check-in com cinco mensagens, em ordem |
| R11 | Cancelamento irreversível, com estorno e cancelamento dos ingressos em até 10 s; resposta tardia do gateway não muda nada |
| R12 | Painel com seis números |
| R13 | Cada organizador só vê e opera os próprios eventos; os demais não entram na área |

## 5. Features

| ID | Feature | Pasta |
| --- | --- | --- |
| F01 | Contas, acesso e ambiente | `docs/features/F01-contas-e-ambiente` |
| F02 | Eventos, vagas e vitrine | `docs/features/F02-eventos-e-vitrine` |
| F03 | Compra e pagamento | `docs/features/F03-compra-e-pagamento` |
| F04 | API de parceiros | `docs/features/F04-api-de-parceiros` |
| F05 | Cancelamento de evento | `docs/features/F05-cancelamento` |
| F06 | Portaria e painel | `docs/features/F06-portaria-e-painel` |

### F01: Contas, acesso e ambiente

**Provê:** servidor HTTP com rotas e layout; banco com migrações por feature; sessão com o usuário e o papel dele; guarda de acesso por papel; seed; comandos de subir, derrubar e gates.
**Consome:** nada.

- **F01-C1** (ambiente): em um clone limpo, um comando deixa o produto acessível com a seed carregada.
- **F01-C2** (ambiente): derrubar encerra todos os containers e portas; subir de novo funciona e as credenciais da seed continuam valendo.
- **F01-C3** (ambiente): um comando roda os gates, com testes automatizados, e passa.
- **F01-C4** (ambiente): a seed cria dois organizadores e um participante e pode rodar de novo sem erro, sem duplicar e sem apagar dados.
- **F01-C5** (R13): o participante cria conta com nome, e-mail e senha, sai e entra de novo.
- **F01-C6** (R13): cadastro com campo vazio, e-mail mal formado, senha curta ou e-mail já usado é rejeitado sem criar conta.
- **F01-C7** (R13): visitante e participante não acessam a área de organizador.
- **F01-C8** (R13): não existe cadastro de organizador; mandar um papel no formulário não muda o papel da conta.

### F02: Eventos, vagas e vitrine

**Provê:** modelo do evento e seus estados; tabela de ingressos e o cálculo único de vagas ocupadas e disponíveis; lista de eventos à venda; página de gestão com endereço próprio, onde outras features encaixam seções; busca de evento restrita ao dono; vitrine e página do evento.
**Consome:** de F01, sessão, guarda por papel, rotas e banco.

- **F02-C1** (R01, R02, R04): organizador cria evento válido; ele nasce rascunho e tem página de gestão com endereço próprio.
- **F02-C2** (R01): nome ou local vazio, data inválida ou no passado, lotação menor que 1 ou não inteira e preço zero, negativo ou inválido são rejeitados ao criar.
- **F02-C3** (R01): as mesmas validações valem ao editar, e a edição rejeitada não muda o evento.
- **F02-C4** (R02): rascunho fica fora da vitrine; publicado aparece com nome, data, local, preço e vagas disponíveis.
- **F02-C5** (R03, R05): lotação menor que as vagas ocupadas é rejeitada; igual ou maior é aceita.
- **F02-C6** (R04, R13): a lista do organizador só tem os eventos dele, e o endereço direto do evento de outro não mostra nenhum dado.

### F03: Compra e pagamento

**Provê:** operação única de compra, usada por qualquer canal; gateway simulado com resposta assíncrona; transições do ingresso a partir de `pending`; compra na vitrine; "Meus ingressos".
**Consome:** de F01, a sessão do participante; de F02, evento à venda, preço, lotação e cálculo de vagas.

- **F03-C1** (R05, R06): a compra responde sem esperar o gateway, com o ingresso pendente e a vaga já ocupada.
- **F03-C2** (R06): cartão sem exatamente 16 dígitos é rejeitado e nenhum ingresso é criado.
- **F03-C3** (R08): final 0001 fica confirmado em até 5 segundos.
- **F03-C4** (R05, R08): final 0002 e qualquer final fora da lista ficam recusados em 2 a 5 segundos e liberam a vaga.
- **F03-C5** (R05, R08): finais 0003 e 0004 respondem entre 30 e 40 segundos, e a vaga fica ocupada até lá.
- **F03-C6** (R07): sem vaga, a vitrine mostra "Ingressos esgotados" no lugar da compra e também como resposta à tentativa.
- **F03-C7** (R07): em compras simultâneas, inclusive de processos diferentes sobre o mesmo banco, as vagas ocupadas nunca passam da lotação e todas as vagas são vendidas.
- **F03-C8** (R09): cada ingresso tem código único, e "Meus ingressos" mostra evento, status e código só dos ingressos do próprio participante.
- **F03-C9** (R08): uma compra pendente recebe a resposta do gateway mesmo que o servidor reinicie no meio.
- **F03-C10** (R06): visitante e organizador não compram pela vitrine.

### F04: API de parceiros

**Provê:** as três rotas do contrato fixo do brief.
**Consome:** de F01, rotas e banco; de F02, a lista de eventos à venda; de F03, a operação de compra e o status do ingresso.

- **F04-C1** (R02, R05): a listagem traz só eventos à venda, com exatamente `id`, `name`, `startsAt`, `priceCents` e `availableSeats`.
- **F04-C2** (R06): a compra responde 202 com exatamente `ticketId`, `code` e `status` igual a `pending`.
- **F04-C3** (R02, R07): os erros saem na ordem 401, 422, 404 e 409, com os corpos do contrato.
- **F04-C4** (R13): sem chave ou com chave errada, as três rotas respondem 401 com `unauthorized`.
- **F04-C5** (R08, R09): a consulta traz exatamente `ticketId`, `code`, `eventId`, `status` e `checkedIn`, para ingresso de qualquer canal; inexistente responde 404 com `ticket_not_found`.
- **F04-C6** (R07): 30 compras simultâneas em evento novo de lotação 5 dão 5 respostas 202 e 25 respostas 409, em rodadas repetidas.

### F05: Cancelamento de evento

**Provê:** passagem do evento para `cancelled` e, junto, dos ingressos para `refunded` ou `cancelled`.
**Consome:** de F01, sessão do organizador; de F02, estado do evento, página de gestão e busca restrita ao dono; de F03, ingressos pendentes e confirmados e a garantia de que o gateway só altera `pending`.

- **F05-C1** (R11): ao cancelar um evento publicado, confirmados viram estornados e pendentes viram cancelados em até 10 segundos; recusados não mudam.
- **F05-C2** (R11): o cancelamento é irreversível: o evento não pode ser editado, publicado nem cancelado de novo.
- **F05-C3** (R11): só evento publicado pode ser cancelado; rascunho não.
- **F05-C4** (R05, R11): evento cancelado tem zero vagas disponíveis.

### F06: Portaria e painel

**Provê:** check-in pelo código e os seis números do evento.
**Consome:** de F01, sessão do organizador; de F02, página de gestão, busca restrita ao dono e cálculo de vagas; de F03, código, status e valor pago; de F04, as vendas do canal de parceiros; de F05, evento cancelado e ingressos estornados.

- **F06-C1** (R10): cada situação mostra a mensagem exata: "Ingresso inválido para este evento", "Evento cancelado", "Ingresso não confirmado", "Ingresso já utilizado" e "Entrada liberada".
- **F06-C2** (R10): quando mais de uma situação é verdadeira, vale a primeira da ordem.
- **F06-C3** (R10): dois check-ins simultâneos do mesmo código liberam uma entrada só.
- **F06-C4** (R12): o painel mostra Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita e Estornados conforme as definições do brief.
- **F06-C5** (R05, R12): o painel é calculado a partir dos ingressos a cada abertura; não há contador à parte que possa divergir.

## 6. Grafo de dependências e waves

```mermaid
graph LR
  F01[F01 Contas e ambiente] --> F02[F02 Eventos e vitrine]
  F01 --> F03[F03 Compra e pagamento]
  F02 --> F03
  F01 --> F04[F04 API de parceiros]
  F02 --> F04
  F03 --> F04
  F01 --> F05[F05 Cancelamento]
  F02 --> F05
  F03 --> F05
  F01 --> F06[F06 Portaria e painel]
  F02 --> F06
  F03 --> F06
  F04 --> F06
  F05 --> F06
```

| Feature | Depende de |
| --- | --- |
| F01 | nenhuma |
| F02 | F01 |
| F03 | F01, F02 |
| F04 | F01, F02, F03 |
| F05 | F01, F02, F03 |
| F06 | F01, F02, F03, F04, F05 |

| Wave | Features | Como é entregue |
| --- | --- | --- |
| 1 | F01 | direto na sequência |
| 2 | F02 | direto na sequência |
| 3 | F03 | direto na sequência |
| 4 | F04, F05 | em paralelo, uma branch, um worktree e um PR por feature |
| 5 | F06 | depois da integração da wave 4 |

F04 e F05 não dependem uma da outra: as duas usam a lista de eventos à venda de F02 e a operação de compra de F03. O encontro das duas só existe depois dos dois merges, e por isso tem um critério de integração próprio (I-F04-F05), verificado no contrato de F06.

## 7. Critérios cross-feature

Um por dependência do grafo. O nome segue `X-<quem consome>-<quem provê>`.

- **X-F02-F01** (R13): com a sessão criada em F01, o organizador A cria e vê o evento; B, participante e visitante não veem nenhum dado dele pelo endereço direto.
- **X-F03-F01** (R06, R09): uma conta recém-criada pelo cadastro compra e encontra o ingresso em "Meus ingressos"; outra conta não o vê.
- **X-F03-F02** (R02, R03, R05): compra em evento publicado reduz as vagas mostradas na vitrine; rascunho não aceita compra; a lotação não pode ficar abaixo de compras reais; mudar o preço não altera o valor já pago.
- **X-F04-F01** (R13): a sessão de organizador não substitui a chave da API, e a chave funciona sem sessão.
- **X-F04-F02** (R02, R03): evento criado na tela só entra na listagem da API depois de publicado, e edição de preço e lotação aparece em `priceCents` e `availableSeats`.
- **X-F04-F03** (R05, R06, R07, R08): vitrine e API disputam as mesmas vagas; esgotado em um canal é esgotado no outro; a compra da API recebe a resposta do gateway; ingresso da vitrine é consultável pela API.
- **X-F05-F01** (R13): o organizador B não consegue cancelar o evento de A, nem mandando a requisição direto.
- **X-F05-F02** (R02, R11): evento cancelado some da vitrine, e editar ou publicar pelas rotas de F02 é rejeitado.
- **X-F05-F03** (R08, R11): resposta do gateway que chega depois do cancelamento não muda o ingresso, e compras simultâneas ao cancelamento não deixam ingresso pendente nem confirmado.
- **X-F06-F01** (R13): o organizador B não vê o painel nem faz check-in no evento de A, nem mandando a requisição direto.
- **X-F06-F02** (R04, R05, R10): código de ingresso de outro evento é inválido, e mudar a lotação muda "Vagas disponíveis" no painel.
- **X-F06-F03** (R03, R08, R10, R12): ingresso pendente não entra e, depois de confirmado, entra; a receita soma o preço vigente em cada compra.
- **X-F06-F04** (R10, R12): ingresso comprado pela API conta no painel, passa no check-in e depois aparece com `checkedIn` verdadeiro na API.
- **X-F06-F05** (R10, R11, R12): depois do cancelamento, o código confirmado responde "Evento cancelado", e o painel zera confirmados, pendentes, check-ins, vagas e receita e conta os estornados.

Critério de integração da wave paralela, sem dependência no grafo:

- **I-F04-F05** (R02, R11): evento cancelado sai da listagem da API, a compra responde 404 com `event_not_available`, e a consulta mostra `refunded` e `cancelled`, inclusive depois da resposta tardia do gateway.

## 8. Decisões onde o brief deixa aberto

| Ponto | Decisão |
| --- | --- |
| Evento publicado cuja data já passou | continua à venda, porque R02 só fala em publicado e não cancelado |
| Quem compra na vitrine | só participante; organizador vê o evento, mas não compra |
| Check-in antes do dia do evento | permitido; o brief não fixa janela |
| Ingresso que passou pelo check-in em evento cancelado | vira estornado como os demais confirmados e sai da conta de check-ins; `checkedIn` continua verdadeiro na API |
| Fuso | horário de Brasília, `-03:00` |
| Espaços e minúsculas no código do check-in | são normalizados antes da busca |
| `cardNumber` numérico em vez de texto na API | corpo inválido, porque o contrato mostra texto |

## 9. Fora de escopo

- Deploy e qualquer ambiente além do local.
- Gateway real, e-mail e notificações.
- App mobile e qualidade visual.
- Cadastro de organizador pelo produto.
- Mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência pelo participante.
- Atualização em tempo real: recarregar a página basta.
- Recuperação de senha e edição de perfil.
- Excluir evento ou despublicar.
