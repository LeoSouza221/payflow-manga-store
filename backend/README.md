# PayFlow Manga Store — Backend

Backend demonstrativo de uma loja de mangás. Fundação, autenticação, catálogo, pedidos e criação de pagamentos **simulados** estão implementados. Não há cobrança real.

Consulte também o [README do projeto](../README.md) e o [README do frontend](../frontend/README.md).

## Stack e requisitos

- Node.js 22.18+ na série 22, série 24 ou 26+ e npm;
- TypeScript, HTTP nativo do Node.js, PostgreSQL/`pg`, migrations SQL e Vitest;
- Docker com Docker Compose para o banco local.

## Arquitetura

O backend usa HTTP nativo e está organizado em rotas, controllers, serviços e repositórios: as rotas encaminham as requisições, os controllers traduzem respostas HTTP, os serviços aplicam as regras de negócio e os repositórios acessam o PostgreSQL. As integrações com MangaDex e Juntos Se Faz ficam em `src/integrations/`; migrations, configuração, middlewares, erros e tipos têm diretórios próprios em `src/`.

O backend é a fonte dos preços e totais; o cliente envia identificadores e quantidades, não valores. Os dados dos pedidos são isolados por usuário autenticado.

## Instalação e execução

Na pasta `payflow-manga/backend`:

```sh
npm install
cp -n .env.example .env
```

Se já existir um `.env`, não o sobrescreva. Edite-o e defina uma senha local para `DB_PASSWORD` e um valor aleatório para `JWT_SECRET` com pelo menos 32 bytes. Por exemplo, gere um segredo com `openssl rand -base64 48` e coloque o resultado no arquivo. `.env.example` é apenas um modelo, sem segredos; `.env` e `.env.test` são arquivos locais ignorados pelo Git. Use credenciais diferentes para desenvolvimento e testes e nunca as reutilize em produção. `DB_PORT` é a porta **do host**; o padrão 15434 evita conflito com o banco do Food Project. Se necessário, escolha outra porta livre.

```sh
docker compose up -d --wait
npm run db:migrate
npm run dev
```

O servidor valida a configuração e a conexão com PostgreSQL antes de aceitar requisições. Consulte `GET http://localhost:3000/health` para verificar o processo HTTP; esse endpoint não verifica continuamente a disponibilidade do banco.

Para executar o código compilado: `npm run build` e `npm start`. Ao iniciar o backend separadamente, execute `npm run db:migrate` antes de iniciar e após receber novas migrations. O `npm run dev` na raiz do monorepo aplica as migrations automaticamente antes de iniciar as aplicações. As migrations ficam em `src/database/migrations/`; o executor registra nomes em `schema_migrations`, usa lock do PostgreSQL e executa cada arquivo em transação. Elas criam usuários, sessões, pedidos, itens e tentativas de pagamento simuladas. Execute o comando a partir desta pasta com os arquivos de migration disponíveis.

## Configuração

| Variável                                                  | Descrição                                                                     |
| --------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `NODE_ENV`                                                | `development`, `test` ou `production`; padrão `development`                   |
| `PORT`                                                    | Porta HTTP, padrão `3000`                                                     |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Conexão PostgreSQL; todos obrigatórios                                        |
| `FRONTEND_ORIGIN`                                         | Origem HTTP(S) permitida pelo CORS, sem caminho                               |
| `JWT_SECRET`                                              | Segredo obrigatório, mínimo de 32 bytes                                       |
| `JWT_ACCESS_TOKEN_TTL`                                    | Validade do access token: `1m` a `60m`; padrão `15m`                          |
| `REFRESH_TOKEN_TTL_DAYS`                                  | Validade da sessão: 1 a 90 dias; padrão 7                                     |
| `MANGADEX_API_BASE_URL`                                   | Origem HTTPS da API; padrão `https://api.mangadex.org`                        |
| `JUNTOS_SE_FAZ_API_KEY`                                   | Token de staging opcional para usar o gateway                                 |
| `PAYMENT_TEST_MODE`                                       | `true` para aprovação local sem gateway; padrão `false`; proibido em produção |

O Compose usa `DB_NAME`, `DB_USER`, `DB_PASSWORD` e `DB_PORT` do `.env`. Alterar credenciais depois da criação do volume não altera automaticamente o usuário ou banco já existentes.

## Qualidade e testes

```sh
npm test
npm run typecheck
npm run lint
npm run format:check
```

`npm run test:watch` executa os testes em modo de observação; `npm run build` compila a aplicação e `npm start` executa a versão compilada.

Os testes de integração PostgreSQL são opcionais e exigem um banco isolado cujo nome termine em `_test`. Para preparar `.env.test` em uma instalação nova, copie `.env.example` e ajuste `NODE_ENV=test`, `DB_NAME=payflow_manga_test`, `DB_PORT=15435`, as credenciais locais e um `JWT_SECRET` próprio. Não sobrescreva um `.env.test` existente.

Suba o banco de testes com um projeto Compose separado e execute os testes:

```sh
docker compose --env-file .env.test -p payflow-manga-test up -d --wait
NODE_ENV=test DB_INTEGRATION_TEST=1 npm test
docker compose --env-file .env.test -p payflow-manga-test stop
```

O projeto Compose separado usa outro volume e a porta 15435; não use os dados de produção ou desenvolvimento para testes. A variável `NODE_ENV=test` deve ser definida no comando, pois determina qual arquivo a aplicação carrega. O teste de migrations cria e remove um schema próprio; os testes de autenticação, pedidos e pagamentos aplicam as migrations no banco de teste e removem os registros criados. As chamadas externas nos testes são simuladas.

## Autenticação

- `GET /health`: estado do processo HTTP.
- `POST /api/auth/register`: recebe `{"name":"Leitor","email":"leitor@example.com","password":"senha-segura"}` e retorna `201` com `{"user":{...}}`.
- `POST /api/auth/login`: recebe `{"email":"leitor@example.com","password":"senha-segura"}` e retorna `{"user":{...},"accessToken":"...","refreshToken":"..."}`.
- `POST /api/auth/refresh`: recebe `{"refreshToken":"..."}` e retorna um novo par `{"accessToken":"...","refreshToken":"..."}`.
- `POST /api/auth/logout`: recebe `{"refreshToken":"..."}` e revoga a sessão correspondente.
- `GET /api/users/me`: exige `Authorization: Bearer <accessToken>` e retorna `{"user":{...}}`.

Os endpoints POST aceitam JSON com `Content-Type: application/json`, rejeitam campos desconhecidos e limitam o corpo a 16 KiB. Nome tem até 100 caracteres; email é normalizado para minúsculas e tem até 254 caracteres; senha tem de 8 a 72 unidades UTF-16. Erros de entrada retornam 400, credenciais inválidas 401, email duplicado 409, corpo excedido 413 e tipo de conteúdo inválido 415.

Senhas usam `scrypt`; o banco guarda somente o hash do refresh token. A rotação mantém a expiração original da sessão. Se um refresh já utilizado for apresentado novamente, a sessão inteira é revogada; o cliente deve serializar suas requisições de refresh para evitar revogação por concorrência. Um token desconhecido não revoga a sessão. O logout deve receber o refresh token **mais recente**; ao revogar a sessão, também invalida seus access tokens imediatamente, sem afetar outras sessões. A resposta de logout é idempotente: `200` não confirma que um token desconhecido ou antigo revogou uma sessão.

Cada rota protegida verifica no PostgreSQL se a sessão do access token pertence ao usuário e continua ativa; isso adiciona uma consulta por requisição e torna essas rotas dependentes do banco. Access tokens emitidos antes dessa alteração não contêm o identificador da sessão e serão rejeitados: obtenha um novo access token com o refresh atual ou faça login novamente.

As rotas de autenticação têm limite em memória de 20 requisições por minuto por IP e por endpoint, com resposta 429 e `Retry-After`. O limite é local ao processo e usa o endereço da conexão, sem confiar em cabeçalhos de proxy; em múltiplas instâncias ou atrás de proxy, é necessária proteção compartilhada e configuração apropriada na infraestrutura. Use HTTPS em ambientes externos e não registre tokens ou senhas.

## Catálogo MangaDex

Os metadados são fornecidos por [MangaDex](https://mangadex.org/). Este projeto é pessoal, gratuito e educativo: não comercializa o conteúdo nem processa pagamentos reais. A [política de uso da API](https://api.mangadex.org/docs/) restringe serviços pagos; consulte-a antes de alterar esse escopo. O frontend também deve exibir atribuição visível à MangaDex ao apresentar seus dados.

As rotas são públicas e aceitam somente GET:

- `/api/mangas`: lista com `title` opcional (texto não vazio, até 100 caracteres), `status` opcional (`ongoing`, `completed`, `hiatus` ou `cancelled`), `limit` de 1 a 100 (padrão 10) e `offset` a partir de 0 (padrão 0). A soma de `offset + limit` não pode ultrapassar 10000. Parâmetros desconhecidos ou repetidos são rejeitados.
- `/api/mangas/:id`: detalhes de um mangá pelo UUID MangaDex.
- `/api/mangas/:id/cover`: imagem da capa, quando disponível.
- `/api/mangas/:id/covers/:filename`: versão específica da capa, desde que registrada em um snapshot de pedido.

Exemplo com o servidor iniciado:

```sh
curl 'http://localhost:3000/api/mangas?title=one%20piece&limit=5&offset=0'
# Copie um id da resposta e substitua <id> nos comandos abaixo.
curl 'http://localhost:3000/api/mangas/<id>'
curl -o cover-image 'http://localhost:3000/api/mangas/<id>/cover'
```

A lista responde com `{"data":[...],"limit":10,"offset":0,"total":123}`; o detalhe responde com `{"manga":{...}}`. Cada mangá possui `id`, `title`, `description` (texto ou `null`), `coverUrl` (caminho relativo ou `null`), `authors`, `artists`, `tags`, `status` e `priceInCents`. As listas de autores, artistas e tags podem estar vazias. Título, descrição e tags priorizam português brasileiro, português e inglês, com fallback para outro idioma disponível. Apenas obras classificadas como `safe` são exibidas.

### Como a integração funciona

1. A rota reconhece o caminho e valida o formato do UUID. O serviço valida e normaliza os filtros antes de consultar a API.
2. O cliente em `src/integrations/mangadex.client.ts` envia uma requisição HTTPS ao endpoint `/manga` da MangaDex, com `User-Agent`, filtros de conteúdo e `includes[]` para receber capa, autores e artistas na mesma resposta. O detalhe usa `/manga/:id`. Os parâmetros seguem a [documentação oficial](https://api.mangadex.org/docs/03-manga/search/).
3. Como respostas externas podem mudar ou falhar, o cliente verifica sua estrutura e converte os dados para o DTO próprio do backend. Nenhum catálogo é gravado no PostgreSQL.
4. A MangaDex não informa preço: `priceInCents` é um valor **fictício**, fixado pelo servidor em 2990 centavos (R$ 29,90), sem cobrança real. Centavos inteiros evitam erros de arredondamento com ponto flutuante.
5. A capa passa pelo backend, em vez de fazer hotlink direto. O servidor consulta o nome da imagem na MangaDex, aceita somente um nome seguro e busca a imagem na origem fixa `uploads.mangadex.org`; não aceita URLs arbitrárias. A resposta limita o tamanho a 5 MiB, verifica o tipo de imagem e desabilita redirecionamentos.
6. As chamadas têm timeout de 8 segundos, inclusive durante a leitura da resposta. O limite preventivo local é de quatro chamadas à API por segundo por processo; uma resposta 429 ativa uma pausa baseada em `Retry-After`, sem tentativa automática. Esse controle **não é compartilhado** entre processos ou aplicações no mesmo IP: a [limitação global da MangaDex](https://api.mangadex.org/docs/2-limitations/) exige coordenação externa nesses casos.
7. O controller traduz erros para HTTP: parâmetros inválidos `400`, mangá/capa inexistente ou conteúdo não seguro `404`, resposta externa inválida `502`, indisponibilidade ou limite `503` e timeout `504`. Erros inesperados retornam `500`. Os testes simulam a MangaDex e verificam tanto as camadas isoladas quanto as rotas HTTP sem depender da rede externa.

## Pedidos e snapshots

Todas as rotas de pedido exigem `Authorization: Bearer <accessToken>` de uma sessão ativa:

- `POST /api/orders`: recebe `{"items":[{"mangaId":"<uuid>","quantity":2}]}` e responde `201` com `{"order":{...}}`.
- `GET /api/orders`: responde `{"orders":[...]}` somente com os pedidos do usuário autenticado.
- `GET /api/orders/:id`: responde `{"order":{...}}` somente para o dono; um pedido de outro usuário retorna `404`.

O corpo deve conter apenas `items`; cada item aceita apenas `mangaId` e `quantity`, um inteiro positivo. IDs repetidos são normalizados e suas quantidades somadas. Não há limite comercial de quantidade ou número de itens, mas o corpo HTTP é limitado a 16 KiB e quantidades e valores devem caber nos inteiros seguros do JavaScript. Preços e totais enviados pelo cliente são rejeitados.

Na criação, o backend consulta os mangás em lotes de até 100 IDs na MangaDex, valida sua disponibilidade, obtém os preços definidos no servidor e calcula os subtotais e o total em centavos. Caso qualquer item falhe, nada é salvo. Depois disso, uma única transação PostgreSQL grava o pedido e todos os itens; se alguma gravação falhar, ela é desfeita. O pedido começa em `pending_payment`, com moeda `BRL`; sua criação não inicia pagamento.

Um **snapshot** é uma cópia dos dados relevantes no momento da criação: ID MangaDex, título, URL específica da capa, preço unitário, quantidade e subtotal. O histórico é lido dessa cópia no PostgreSQL, sem consultar novamente a API ou recalcular o preço. Por exemplo, duas unidades a 2990 centavos ficam registradas com subtotal 5980 mesmo que o preço demonstrativo mude depois. A URL da capa aponta para o arquivo específico obtido na criação e só é servida enquanto houver um snapshot correspondente; isso impede usar a rota para contornar o filtro de conteúdo do catálogo. O filtro verifica a classificação na criação do pedido, não reclassificações posteriores. A imagem continua na MangaDex e pode deixar de funcionar se o provedor removê-la. A imagem não é armazenada no banco.

Erros de corpo ou valor inválido retornam `400`, sessão inválida `401`, pedido ou mangá inexistente `404`, corpo maior que 16 KiB `413`, tipo de conteúdo inadequado `415`, resposta externa inválida `502`, indisponibilidade ou limite externo `503` e timeout `504`. `POST /api/orders` não é idempotente: repetir uma requisição bem-sucedida cria outro pedido.

## Pagamento simulado: Juntos Se Faz

A [documentação oficial](https://www.juntosefaz.com.br/gateway/docs) descreve um **staging sem persistência**: a criação retorna uma resposta fictícia e `GET /payments/:id` não consulta o pagamento criado. Mesmo o recurso `/webhooks` da documentação é simulado e não grava dados; não foi encontrado contrato de entrega nem validação de assinatura. Por isso, no modo do gateway não implementamos webhook ou confirmação automática e não alteramos o pedido para `paid`. O Pix retornado é demonstrativo e **não pode ser pago**. Este código não é adequado para transações reais.

Para testar sem credenciais, defina `PAYMENT_TEST_MODE=true` no `backend/.env`, execute `npm run db:migrate` e reinicie o backend. A criação do pagamento não acessa o gateway: grava uma aprovação local (`provider: "local_test"`, `providerStatus: "approved"`, `simulated: true` e `pixCode: null`) e altera o pedido para `paid` na mesma transação. Não há cobrança real nem Pix pagável. O modo é proibido em `NODE_ENV=production` e tem prioridade sobre o token, caso configurado.

Com `PAYMENT_TEST_MODE=false` ou ausente, crie e ative uma conta de staging no site do provedor e configure o token **apenas localmente** no `.env`, em `JUNTOS_SE_FAZ_API_KEY`, sem enviá-lo por chat ou commitá-lo. Se não houver token, a criação retorna `503`; a aplicação continua disponível para as demais rotas. A criação pelo gateway fica desativada em `NODE_ENV=production`. Após atualizar o projeto, execute `npm run db:migrate` e reinicie o servidor.

As rotas exigem access token e pertencimento do pedido:

- `POST /api/orders/:id/payment`: envia `Content-Type: application/json` e corpo `{}`. O valor vem exclusivamente do pedido salvo, não do cliente. Retorna `200` com `{"payment":{...}}`.
- `GET /api/orders/:id/payment`: consulta apenas o registro **local** da tentativa e retorna `{"payment":{...}}`. Não consulta o status no provedor.

O adapter chama `POST https://www.juntosefaz.com.br/gateway/api/v1/payments` com `Authorization: Bearer`, `amount` em reais, `currency: "BRL"`, `reference` com o ID do pedido e `method: "pix"`. O servidor guarda valores em centavos e verifica se o número JSON aceito pelo gateway representa exatamente esses centavos. A resposta precisa confirmar ID, referência, valor, moeda, método, `status: "pending"`, `environment: "staging"`, `simulated: true` e código Pix fictício; o adapter não aceita respostas inconsistentes. Há timeout de 8 segundos, limite de 32 KiB para a resposta e nenhuma tentativa automática.

No modo do gateway, `state: "created"` significa somente que a criação **simulada** retornou dados válidos; `providerStatus: "pending"` é o status dessa resposta, não a confirmação de pagamento. No modo local, `providerStatus: "approved"` identifica somente a aprovação fictícia. Uma repetição após sucesso retorna o mesmo registro, sem chamar o gateway novamente. Durante o processamento, o estado é `creating`; em caso de falha incerta, é `unknown`. Ambos bloqueiam novas tentativas com `409`, inclusive após uma interrupção do processo. Uma falha deve ser analisada antes de qualquer intervenção manual. O POST tem rate limit local por IP, assim como a autenticação.

Erros de entrada retornam `400`, sessão inválida `401`, pedido ou tentativa de outro usuário/inexistente `404`, conflito de tentativa `409`, corpo excedido `413`, tipo de conteúdo inválido `415`, resposta externa inválida `502`, gateway indisponível ou não configurado `503` e timeout `504`.

Não foi feito teste autenticado no staging real sem uma credencial configurada. Os testes automatizados usam respostas simuladas e não demonstram uma cobrança ou confirmação real. Não há deploy documentado nesta etapa.

## Estado da validação e limitações

Uma instalação limpa foi validada em ambiente isolado: instalação, banco, migrations, inicialização, cadastro, login, catálogo MangaDex, pedido, capa histórica e logout. A criação do pagamento retornou `503` sem token, conforme esperado. Testes automatizados com PostgreSQL isolado, typecheck, lint e formatação também passaram. O teste autenticado com o Juntos Se Faz continua bloqueado pela indisponibilidade da credencial.

Esta aplicação é demonstrativa, não está pronta para produção nem processa pagamentos reais. Os rate limits são locais ao processo; limites compartilhados e proteção das rotas públicas, inclusive do proxy de imagens, dependem de infraestrutura adicional antes de qualquer implantação externa.

## Uso de IA

O GitHub Copilot via Copilot SDK no VS Code auxiliou em validações, testes, documentação e no desenvolvimento de integrações e adapters. O fluxo listado acima foi exercitado por um script HTTP; testes manuais e revisão pelo responsável pelo projeto ainda estão pendentes.
