# PayFlow Manga Store

Loja demonstrativa de mangás com catálogo da MangaDex, carrinho, pedidos e integração de pagamento PIX simulado. O objetivo é demonstrar o fluxo de uma compra e a integração com um gateway.

## Funcionalidades

- Catálogo com busca por título, filtro de status, paginação, capas e detalhes dos mangás.
- Carrinho persistido no navegador, com ajuste de quantidades e total estimado.
- Cadastro, login, renovação de sessão, logout e perfil.
- Checkout autenticado com preços validados pelo backend e histórico de pedidos.
- Pagamento PIX simulado pelo gateway Juntos Se Faz ou aprovação local para testes.

Os preços são fictícios. Pedidos e itens são persistidos no PostgreSQL com um snapshot dos dados e valores no momento da compra. A criação do pedido e a criação do pagamento são etapas separadas.

## Tecnologias

- **Frontend:** React, TypeScript, Vite, React Router, TanStack Query, Tailwind CSS e componentes baseados em Radix UI.
- **Backend:** Node.js, TypeScript, módulo HTTP nativo, PostgreSQL, `pg`, JWT e migrations SQL.
- **Integrações:** API MangaDex e gateway Juntos Se Faz.
- **Ferramentas:** Docker Compose, Vitest, ESLint e Prettier.

## Execução local

### Pré-requisitos

- Node.js 22.18 ou superior na série 22, série 24 ou 26+, e npm.
- Docker e Docker Compose para o banco local.
- Acesso à internet para consultar o catálogo MangaDex.
- Navegador com suporte a Web Locks para autenticação e checkout.

Na raiz de `payflow-manga`:

```sh
npm install
npm install --prefix backend
npm install --prefix frontend
cp -n backend/.env.example backend/.env
cp -n frontend/.env.example frontend/.env
```

Edite `backend/.env`: defina `DB_PASSWORD` e um `JWT_SECRET` aleatório com pelo menos 32 bytes. Para experimentar uma aprovação fictícia sem credencial do gateway, configure também `PAYMENT_TEST_MODE=true`. Se os arquivos `.env` já existirem, preserve-os e ajuste apenas as configurações necessárias.

```sh
npm run dev
```

O comando inicia o PostgreSQL usando `backend/docker-compose.yml`, aguarda sua disponibilidade, aplica as migrations e inicia backend e frontend. Acesse:

- Loja: <http://localhost:5173>
- API: <http://localhost:3000>
- Verificação do processo HTTP: <http://localhost:3000/health>

As portas podem ser alteradas nas configurações de cada aplicação. Para execução separada, migrations, banco de testes e comandos de qualidade, consulte os READMEs do [backend](./backend/README.md) e do [frontend](./frontend/README.md).

## Variáveis de ambiente

Os modelos estão em [backend/.env.example](./backend/.env.example) e [frontend/.env.example](./frontend/.env.example).

### Backend

| Variável                                                  | Finalidade                                                                   |
| --------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `NODE_ENV`                                                | Ambiente: `development`, `test` ou `production`.                             |
| `PORT`                                                    | Porta HTTP da API; padrão `3000`.                                            |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Conexão PostgreSQL; o modelo usa a porta local `15434`.                      |
| `FRONTEND_ORIGIN`                                         | Origem HTTP(S) autorizada pelo CORS, por exemplo `http://localhost:5173`.    |
| `JWT_SECRET`                                              | Segredo obrigatório, com pelo menos 32 bytes.                                |
| `JWT_ACCESS_TOKEN_TTL`                                    | Validade do access token; padrão `15m`.                                      |
| `REFRESH_TOKEN_TTL_DAYS`                                  | Validade da sessão em dias; padrão `7`.                                      |
| `MANGADEX_API_BASE_URL`                                   | Origem HTTPS da API MangaDex.                                                |
| `JUNTOS_SE_FAZ_API_KEY`                                   | Token de staging opcional para usar o gateway simulado.                      |
| `PAYMENT_TEST_MODE`                                       | `true` para aprovação local fictícia; padrão `false` e proibido em produção. |

### Frontend

| Variável                               | Finalidade                                             |
| -------------------------------------- | ------------------------------------------------------ |
| `VITE_API_URL`                         | Endereço da API; padrão `http://localhost:3000`.       |
| `VITE_GITHUB_URL`, `VITE_LINKEDIN_URL` | Links sociais opcionais no rodapé; aceitam URLs HTTPS. |

Variáveis `VITE_*` são públicas no navegador e não devem conter credenciais.

## Gateway de pagamento

O gateway escolhido é o [Juntos Se Faz](https://www.juntosefaz.com.br/gateway/docs). O frontend solicita o pagamento à API PayFlow; somente o backend se comunica com o gateway. O adapter envia o valor derivado do pedido, a moeda, a referência e o método PIX, e valida a resposta antes de registrar a tentativa.

O staging do provedor é **simulado e sem persistência**: o código PIX retornado é fictício e não pode ser pago. A consulta disponibilizada pela aplicação lê apenas a tentativa local; não há webhook nem confirmação automática de pagamento. Sem token e com o modo de teste desligado, a criação retorna `503`. No modo local, o pedido é aprovado ficticiamente sem acessar o gateway. Nenhum desses modos realiza cobrança real. Consulte os detalhes e limitações no [README do backend](./backend/README.md#pagamento-simulado-juntos-se-faz).

## Testes e qualidade

Cada aplicação tem seus próprios scripts. Consulte as instruções de [testes do backend](./backend/README.md#qualidade-e-testes) e [qualidade do frontend](./frontend/README.md#qualidade). Os testes de integração com PostgreSQL exigem um banco isolado de teste.

## Uso de inteligência artificial

O GitHub Copilot via Copilot SDK no VS Code auxiliou em validações, testes, documentação e no desenvolvimento de integrações e adapters. A documentação do backend registra o estado das validações e as limitações conhecidas.

## Aplicação hospedada

Não há link de hospedagem documentado no repositório.
