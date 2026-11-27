# PayFlow Manga Store — Backend

Backend demonstrativo de uma loja de mangás. A etapa atual contém apenas a fundação; autenticação, catálogo, pedidos e pagamentos ainda não foram implementados.

## Stack e requisitos

- Node.js 22.18+ na série 22, série 24 ou 26+ e npm;
- TypeScript, HTTP nativo do Node.js, PostgreSQL/`pg`, migrations SQL e Vitest;
- Docker com Docker Compose para o banco local.

## Instalação e execução

Na pasta `payflow-manga/backend`:

```sh
npm install
cp .env.example .env
```

Edite `.env` e defina uma senha local para `DB_PASSWORD`. Não compartilhe nem versione esse arquivo. `DB_PORT` é a porta **do host**; o padrão 15434 evita conflito com o banco do Food Project. Se necessário, escolha outra porta livre.

```sh
docker compose up -d --wait
npm run db:migrate
npm run dev
```

O servidor valida a configuração e a conexão com PostgreSQL antes de aceitar requisições. Consulte `GET http://localhost:3000/health` para verificar o processo HTTP; esse endpoint não verifica continuamente a disponibilidade do banco.

Para produção local: `npm run build` e `npm start`. `npm run db:migrate` deve ser executado separadamente antes de iniciar. As migrations ficam em `src/database/migrations/`; o executor registra nomes em `schema_migrations`, usa lock do PostgreSQL e executa cada arquivo em transação. Ainda não existem migrations de entidades: elas serão criadas nas respectivas etapas. Execute o comando a partir desta pasta com os arquivos de migration disponíveis.

## Configuração

| Variável                                                  | Descrição                                                   |
| --------------------------------------------------------- | ----------------------------------------------------------- |
| `NODE_ENV`                                                | `development`, `test` ou `production`; padrão `development` |
| `PORT`                                                    | Porta HTTP, padrão `3000`                                   |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Conexão PostgreSQL; todos obrigatórios                      |
| `FRONTEND_ORIGIN`                                         | Origem HTTP(S) permitida pelo CORS, sem caminho             |

O Compose usa `DB_NAME`, `DB_USER`, `DB_PASSWORD` e `DB_PORT` do `.env`. Alterar credenciais depois da criação do volume não altera automaticamente o usuário ou banco já existentes.

## Qualidade e testes

```sh
npm test
npm run typecheck
npm run lint
npm run format:check
```

Os testes de integração PostgreSQL são opcionais e exigem um banco isolado cujo nome termine em `_test`. Configure suas variáveis em `.env.test` (ou no ambiente) e execute:

```sh
NODE_ENV=test DB_INTEGRATION_TEST=1 npm test
```

O teste cria e remove um schema próprio nesse banco. Não use um banco com dados importantes para testes. Os demais testes não precisam de conexão PostgreSQL.

## Endpoints e integrações

- `GET /health`: estado do processo HTTP.

MangaDex, autenticação, pedidos e Juntos Se Faz ainda não foram implementados nem validados; configuração de sandbox, webhook e contratos serão documentados nas etapas correspondentes. Não há deploy documentado nesta etapa.

## Uso de IA

Esta fundação teve auxílio do GitHub Copilot via Copilot SDK no VS Code para estrutura, código, testes e documentação, usando o backend Food Project local como referência. A revisão humana e a validação manual pelo responsável pelo projeto ainda estão pendentes.
