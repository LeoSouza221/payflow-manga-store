# PayFlow Manga Store — Backend

Backend demonstrativo de uma loja de mangás. A fundação e a autenticação estão implementadas; catálogo, pedidos e pagamentos ainda não foram implementados.

## Stack e requisitos

- Node.js 22.18+ na série 22, série 24 ou 26+ e npm;
- TypeScript, HTTP nativo do Node.js, PostgreSQL/`pg`, migrations SQL e Vitest;
- Docker com Docker Compose para o banco local.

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

Para executar o código compilado: `npm run build` e `npm start`. `npm run db:migrate` deve ser executado separadamente antes de iniciar. As migrations ficam em `src/database/migrations/`; o executor registra nomes em `schema_migrations`, usa lock do PostgreSQL e executa cada arquivo em transação. A primeira migration cria usuários e sessões. Execute o comando a partir desta pasta com os arquivos de migration disponíveis.

## Configuração

| Variável                                                  | Descrição                                                   |
| --------------------------------------------------------- | ----------------------------------------------------------- |
| `NODE_ENV`                                                | `development`, `test` ou `production`; padrão `development` |
| `PORT`                                                    | Porta HTTP, padrão `3000`                                   |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Conexão PostgreSQL; todos obrigatórios                      |
| `FRONTEND_ORIGIN`                                         | Origem HTTP(S) permitida pelo CORS, sem caminho             |
| `JWT_SECRET`                                              | Segredo obrigatório, mínimo de 32 bytes                     |
| `JWT_ACCESS_TOKEN_TTL`                                    | Validade do access token: `1m` a `60m`; padrão `15m`        |
| `REFRESH_TOKEN_TTL_DAYS`                                  | Validade da sessão: 1 a 90 dias; padrão 7                   |

O Compose usa `DB_NAME`, `DB_USER`, `DB_PASSWORD` e `DB_PORT` do `.env`. Alterar credenciais depois da criação do volume não altera automaticamente o usuário ou banco já existentes.

## Qualidade e testes

```sh
npm test
npm run typecheck
npm run lint
npm run format:check
```

Os testes de integração PostgreSQL são opcionais e exigem um banco isolado cujo nome termine em `_test`. Para preparar `.env.test` em uma instalação nova, copie `.env.example` e ajuste `NODE_ENV=test`, `DB_NAME=payflow_manga_test`, `DB_PORT=15435`, as credenciais locais e um `JWT_SECRET` próprio. Não sobrescreva um `.env.test` existente.

Suba o banco de testes com um projeto Compose separado e execute os testes:

```sh
docker compose --env-file .env.test -p payflow-manga-test up -d --wait
NODE_ENV=test DB_INTEGRATION_TEST=1 npm test
docker compose --env-file .env.test -p payflow-manga-test stop
```

O projeto Compose separado usa outro volume e a porta 15435; não use os dados de produção ou desenvolvimento para testes. A variável `NODE_ENV=test` deve ser definida no comando, pois determina qual arquivo a aplicação carrega. O teste de migrations cria e remove um schema próprio; o teste de autenticação aplica as migrations no banco de teste e remove os usuários e sessões criados. Os demais testes não precisam de conexão PostgreSQL.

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

## Integrações

MangaDex, pedidos e Juntos Se Faz ainda não foram implementados nem validados; configuração de sandbox, webhook e contratos serão documentados nas etapas correspondentes. Não há deploy documentado nesta etapa.

## Uso de IA

As etapas de fundação e autenticação tiveram auxílio do GitHub Copilot via Copilot SDK no VS Code para estrutura, código, testes e documentação, usando o backend Food Project local como referência. A revisão humana e a validação manual pelo responsável pelo projeto ainda estão pendentes.
