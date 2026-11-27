# Prompt de implementação — Backend do PayFlow Manga Store

> Use este documento como prompt inicial para uma IA de programação. O objetivo é criar o backend do desafio técnico de integração com gateway de pagamento, aproveitando os padrões úteis do projeto `food-project-backend`, sem carregar funcionalidades desnecessárias.

## 1. Contexto e objetivo

Crie o backend de uma loja demonstrativa de mangás chamada provisoriamente **PayFlow Manga Store**.

O projeto será um repositório independente. Use como referência de arquitetura e implementação o projeto:

- Repositório de referência: https://github.com/LeoSouza221/food-project-backend

A aplicação permitirá que uma pessoa:

1. Consulte e pesquise mangás.
2. Veja detalhes de um mangá.
3. Adicione mangás ao carrinho no frontend.
4. Faça login ou crie uma conta.
5. Finalize uma compra.
6. Inicie um pagamento pelo gateway **Juntos Se Faz**, inicialmente em ambiente sandbox/homologação.
7. Consulte seus pedidos e o status dos pagamentos.

O frontend será desenvolvido separadamente em **React + TypeScript + Vite**. Este repositório contém somente o backend e os recursos necessários para executá-lo.

**Prioridade:** entregar um fluxo de compra funcional, persistido no PostgreSQL e integrado ao gateway. O prazo é curto. Não criar abstrações, módulos ou funcionalidades que não contribuam diretamente para esse fluxo.

## 2. Stack definida

- Node.js
- TypeScript
- `node:http` nativo, sem Express, NestJS ou Fastify
- API REST
- PostgreSQL
- `pg` para conexão e queries
- SQL puro para migrations
- JWT para access token
- Refresh token opaco, armazenado no banco somente como hash
- `jose` para JWT
- `dotenv` para variáveis de ambiente
- Vitest para testes
- Docker Compose para subir o PostgreSQL local
- Integração com a API pública do MangaDex
- Gateway de pagamento Juntos Se Faz

Use ES Modules e mantenha a configuração compatível com o padrão do `food-project-backend`.

## 3. Referência ao Food Project: o que reaproveitar

Antes de implementar, examine o repositório de referência e identifique os arquivos equivalentes. Reaproveite os padrões e, quando fizer sentido, o código, adaptando nomes, domínio e regras. Não copie arquivos cegamente nem introduza dependências desnecessárias.

Reaproveitar/adaptar prioritariamente:

| Área | Referência no Food Project | Uso neste projeto |
|---|---|---|
| Inicialização HTTP | `src/server.ts`, `src/app.ts` | Criar e iniciar servidor, tratamento global de erros e encerramento gracioso |
| Roteamento | `src/routes/index.ts` e padrão das rotas | Despachar endpoints e separar rotas por domínio |
| Configuração | `src/config/config.ts` | Validar variáveis de ambiente e centralizar configuração |
| Banco | `src/database/pool.ts` | Pool PostgreSQL |
| Migrations | `src/database/migrate.ts` e diretório de migrations | Executar migrations SQL com controle de versão e lock |
| Autenticação | serviços, controllers e middlewares de auth | Login, access token e refresh token |
| Sessões | `src/repositories/session.repository.ts` e migration de sessões | Rotação, revogação e expiração de refresh tokens |
| Senhas | serviço de password/hash | Hash seguro de senha e comparação em tempo constante |
| Autorização | middlewares de autenticação | Proteger rotas privadas; sem papéis/admin neste escopo |
| Testes | configuração e padrões Vitest | Testes unitários e de integração |
| Erros | classes de erro existentes | Erros de domínio e respostas HTTP consistentes |

A estrutura exata do Food Project pode ter evoluído. Confirme os caminhos e o conteúdo atual no repositório antes de copiar ou referenciar arquivos.

### Não trazer do Food Project

Não implementar neste projeto, a menos que seja indispensável ao fluxo:

- CRUD administrativo de produtos ou categorias.
- Painel administrativo.
- Roles `admin`/`customer` ou autorização por papel.
- Cupons.
- Estoque.
- Frete ou cálculo de entrega.
- Marketplace ou múltiplos vendedores.
- Multi-tenant.
- MCP, chatbot ou integração com WhatsApp/Telegram.
- Sistema genérico de plugins.
- Arquitetura de microserviços.
- Redis, filas ou cache distribuído.
- ORM, se o projeto de referência já utiliza `pg` e SQL puro.

## 4. Catálogo MangaDex

Use a API pública do MangaDex para consultar os dados dos mangás, como:

- Título;
- Sinopse/descrição;
- Capa;
- Autores e artistas, quando disponíveis;
- Tags/gêneros;
- Status de publicação, quando disponível.

A API do MangaDex é a fonte dos metadados do catálogo. **Não crie CRUD local de mangás nem persista o catálogo inteiro no PostgreSQL.**

O backend deve atuar como intermediário para o frontend, evitando que o frontend dependa diretamente da API externa. Crie um módulo/serviço de integração com MangaDex que:

- Centralize as chamadas HTTP;
- Encapsule URLs, parâmetros e transformação de resposta;
- Trate timeout, indisponibilidade e respostas inválidas;
- Não exponha tokens ou segredos;
- Retorne DTOs próprios e estáveis para o frontend;
- Permita testar o serviço com chamadas externas mockadas.

### Preço

Os preços da loja são definidos pelo backend, não pelo cliente e não pela MangaDex.

Como a MangaDex não fornece preço comercial, implemente uma estratégia simples e determinística para obter o preço de demonstração. Por exemplo, um mapa/configuração local por ID do MangaDex, com preço padrão controlado pelo servidor quando não houver preço específico.

Não aceite preço, total ou desconto enviado pelo frontend como valor confiável.

### Snapshot no pedido

No momento da criação do pedido, o backend deve buscar/validar os mangás selecionados e salvar nos itens do pedido um snapshot dos dados relevantes:

- ID externo do mangá;
- Título;
- URL da capa;
- Preço unitário em centavos;
- Quantidade;
- Subtotal em centavos.

Assim, o histórico do pedido continua consistente mesmo que os metadados externos mudem ou o mangá deixe de estar disponível.

Não armazene imagens de capa no banco; armazene apenas a URL.

## 5. Fluxo de compra esperado

Implemente o fluxo nesta ordem:

1. O frontend consulta catálogo e detalhes pela API do backend.
2. O usuário cria uma conta ou faz login.
3. O frontend mantém o carrinho localmente. O carrinho não precisa ser persistido no backend nesta primeira versão.
4. O frontend envia os IDs dos mangás e quantidades para criar um pedido.
5. O backend autentica o usuário, valida os itens, consulta os dados necessários e calcula os preços.
6. O backend cria o pedido e seus itens no PostgreSQL em uma transação.
7. O backend solicita a criação do pagamento ao Juntos Se Faz usando o valor calculado no servidor e uma referência única do pedido.
8. O backend persiste a transação de pagamento e devolve ao frontend os dados necessários para continuar o pagamento (por exemplo, QR Code/copia e cola Pix ou URL de pagamento, conforme o contrato real do gateway).
9. O gateway notifica o backend por webhook, se o provedor oferecer esse recurso no ambiente utilizado. O backend valida a autenticidade da notificação e atualiza o status de forma idempotente.
10. O usuário consulta o pedido e seu status.

**Importante:** não invente endpoints, payloads, cabeçalhos, mecanismos de assinatura ou estados do Juntos Se Faz. Consulte a documentação oficial atual do gateway e implemente exatamente o contrato documentado. Se algum recurso não estiver disponível no sandbox, registre a limitação no README e implemente a alternativa documentada.

## 6. Gateway de pagamento: Juntos Se Faz

Gateway definido para a primeira integração: https://www.juntosefaz.com.br/gateway

Antes de implementar:

1. Consulte a documentação oficial de integração/API.
2. Identifique autenticação, ambiente sandbox/homologação, criação de cobrança, consulta de pagamento, cancelamento (se suportado), webhook e validação de notificações.
3. Confirme os meios de pagamento disponíveis no ambiente, priorizando Pix se estiver disponível.
4. Confirme quais campos são obrigatórios e quais status podem ser retornados.
5. Não suponha que a API funciona como outro gateway conhecido.

Crie uma camada pequena de integração, isolando o gateway do restante da aplicação. O domínio de pedidos não deve conhecer detalhes específicos do payload HTTP do provedor.

Estrutura conceitual sugerida:

- `PaymentGateway` — contrato mínimo para criar/consultar pagamento;
- `JuntosSeFazGateway` — implementação concreta;
- `payment.service.ts` — coordena pedido, transação e gateway;
- `payment.controller.ts` — recebe requisições HTTP e formata respostas.

Não crie uma arquitetura de plugins ou múltiplos gateways agora. O contrato existe apenas para separar a lógica do domínio da implementação do provedor e facilitar uma eventual substituição.

### Segurança de pagamentos

- Nunca confiar no valor calculado pelo frontend.
- Nunca armazenar dados completos de cartão, CVV ou credenciais de pagamento.
- Não registrar secrets, tokens, dados sensíveis ou payloads contendo credenciais nos logs.
- Validar a autenticação/assinatura do webhook conforme a documentação do gateway.
- Tratar webhooks como potencialmente repetidos e fora de ordem.
- Atualizar pagamentos de forma idempotente.
- Não marcar um pedido como pago apenas porque o frontend informou que o pagamento foi concluído.
- Persistir o identificador da cobrança no gateway e a referência interna do pedido.
- Usar valores monetários em centavos (inteiros), nunca `float`.
- Definir uma política clara para falha na criação do pagamento, evitando pedido sem estado coerente.
- Não permitir que um webhook altere um pagamento para um estado anterior ou inválido.

## 7. Escopo de autenticação

Implementar autenticação simples:

- Cadastro de usuário;
- Login;
- Access token JWT de curta duração;
- Refresh token opaco, com rotação;
- Logout com revogação da sessão;
- Endpoint para obter o usuário autenticado;
- Proteção das rotas privadas;
- Histórico de pedidos restrito ao próprio usuário.

Não há painel administrativo nem papéis de usuário neste escopo.

Reaproveite os cuidados do Food Project: hash de senha com algoritmo apropriado, comparação segura, validação de entrada, hash do refresh token no banco, expiração e revogação de sessões.

## 8. Modelo de dados inicial

Ajuste os nomes conforme os padrões do projeto, mas mantenha pelo menos estas entidades:

### `users`
- `id` UUID;
- `name`;
- `email` único;
- `password_hash`;
- `created_at`;
- `updated_at`.

### `sessions`
- `id` UUID;
- `user_id` FK;
- `refresh_token_hash`;
- `user_agent` (opcional);
- `ip_address` (opcional);
- `created_at`;
- `expires_at`;
- `last_used_at`;
- `revoked_at`.

### `orders`
- `id` UUID;
- `user_id` FK;
- `status` (ex.: `pending_payment`, `paid`, `payment_failed`, `cancelled`, conforme estados realmente necessários);
- `subtotal_amount` em centavos;
- `total_amount` em centavos;
- `currency` (BRL);
- `created_at`;
- `updated_at`.

### `order_items`
- `id` UUID;
- `order_id` FK;
- `mangadex_id`;
- `title_snapshot`;
- `cover_url_snapshot`;
- `unit_price` em centavos;
- `quantity`;
- `subtotal_amount` em centavos.

### `payments`
- `id` UUID;
- `order_id` FK;
- `provider` (inicialmente `juntos_se_faz`);
- `provider_payment_id` (quando fornecido);
- `status`;
- `amount` em centavos;
- `currency`;
- `payment_method`;
- `provider_reference`/referência interna;
- campos mínimos necessários para expiração e auditoria;
- `created_at`;
- `updated_at`.

Inclua constraints e índices adequados: FKs, unicidade de email, unicidade do identificador do provedor quando aplicável, índices para consultas por usuário/pedido/status e checks para quantidade e valores não negativos.

Não crie tabelas de catálogo de mangás nesta primeira versão.

## 9. Estrutura base de pastas

Comece com uma estrutura simples e consistente. Ajuste apenas se houver uma justificativa concreta:

```text
backend/
├── src/
│   ├── app.ts
│   ├── server.ts
│   ├── config/
│   │   └── config.ts
│   ├── database/
│   │   ├── pool.ts
│   │   └── migrate.ts
│   ├── migrations/
│   │   └── 001_initial_schema.sql
│   ├── routes/
│   │   ├── index.ts
│   │   ├── auth.routes.ts
│   │   ├── manga.routes.ts
│   │   ├── order.routes.ts
│   │   └── payment.routes.ts
│   ├── controllers/
│   │   ├── auth.controller.ts
│   │   ├── manga.controller.ts
│   │   ├── order.controller.ts
│   │   └── payment.controller.ts
│   ├── services/
│   │   ├── auth.service.ts
│   │   ├── manga.service.ts
│   │   ├── order.service.ts
│   │   └── payment.service.ts
│   ├── repositories/
│   │   ├── user.repository.ts
│   │   ├── session.repository.ts
│   │   ├── order.repository.ts
│   │   └── payment.repository.ts
│   ├── integrations/
│   │   ├── mangadex/
│   │   │   └── mangadex.client.ts
│   │   └── payments/
│   │       ├── payment-gateway.ts
│   │       └── juntos-se-faz.gateway.ts
│   ├── middlewares/
│   │   ├── auth.middleware.ts
│   │   └── rate-limit.middleware.ts
│   ├── errors/
│   │   └── app.errors.ts
│   ├── types/
│   │   ├── user.ts
│   │   ├── manga.ts
│   │   ├── order.ts
│   │   └── payment.ts
│   └── utils/
│       ├── http.ts
│       └── validation.ts
├── tests/
│   ├── unit/
│   └── integration/
├── .env.example
├── .gitignore
├── .prettierrc
├── eslint.config.js
├── tsconfig.json
├── package.json
├── docker-compose.yml
├── Dockerfile
├── README.md
└── AGENTS.md
```

Não é necessário criar todos os arquivos vazios de uma vez. Crie cada arquivo quando a funcionalidade correspondente for implementada. Evite diretórios com um único arquivo sem necessidade.

## 10. Endpoints esperados

Defina e documente os contratos JSON. Sugestão inicial:

### Catálogo público
- `GET /api/mangas`
  - Busca e paginação usando parâmetros suportados pelo MangaDex.
  - Permitir busca textual e filtros úteis, sem expor diretamente a estrutura interna do MangaDex.
- `GET /api/mangas/:id`
  - Detalhes de um mangá.
- `GET /api/mangas/:id/price`
  - Opcional; só criar se o frontend precisar mostrar preço separado do detalhe.

### Autenticação
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `GET /api/users/me`

### Pedidos
- `POST /api/orders`
  - Autenticado. Recebe IDs de mangás e quantidades; backend consulta dados e calcula valores.
- `GET /api/orders`
  - Autenticado. Lista apenas pedidos do usuário.
- `GET /api/orders/:id`
  - Autenticado. Só permite acessar pedido pertencente ao usuário.

### Pagamentos
- `POST /api/orders/:id/payment`
  - Autenticado. Inicia pagamento para um pedido elegível.
- `GET /api/payments/:id`
  - Autenticado. Consulta pagamento pertencente ao usuário, se esse endpoint for necessário.
- `POST /api/webhooks/juntos-se-faz`
  - Público no sentido de não exigir JWT de usuário, mas protegido pela validação específica do gateway.

Ajuste os endpoints se a documentação do gateway ou a arquitetura existente justificar. Não crie endpoints redundantes.

## 11. Regras de implementação

- Separe responsabilidades: routes despacham, controllers tratam HTTP, services aplicam regras, repositories executam SQL, integrations conversam com APIs externas.
- Não coloque SQL em controllers.
- Não coloque regras de negócio em routes.
- Use queries parametrizadas (`$1`, `$2` etc.); nunca concatene input do usuário em SQL.
- Valide e normalize dados na entrada.
- Use transações PostgreSQL quando uma operação envolver múltiplas gravações que precisam ser atômicas.
- Não retorne stack traces ou detalhes internos ao cliente.
- Use status HTTP apropriados.
- Padronize respostas de erro sem criar um framework próprio.
- Evite `any`; use tipos explícitos e DTOs.
- Não duplique tipos de payload do provedor espalhados pelo domínio.
- Defina timeouts para chamadas externas.
- Configure CORS para a origem do frontend via variável de ambiente.
- Configure limites de body e rate limit nos endpoints sensíveis (login, refresh, criação de pagamento).
- Não implemente funcionalidades fora do escopo sem perguntar primeiro.
- Não faça refatorações amplas apenas por preferência estética.
- Não altere o Food Project; este é um projeto/repositório independente.

## 12. Variáveis de ambiente

Crie `.env.example` sem valores secretos. Considere pelo menos:

```env
NODE_ENV=development
PORT=3000

DB_HOST=localhost
DB_PORT=5432
DB_NAME=payflow_manga
DB_USER=postgres
DB_PASSWORD=

JWT_SECRET=
JWT_ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL_DAYS=7

FRONTEND_ORIGIN=http://localhost:5173

MANGADEX_API_BASE_URL=https://api.mangadex.org

JUNTOS_SE_FAZ_BASE_URL=
JUNTOS_SE_FAZ_API_KEY=
JUNTOS_SE_FAZ_WEBHOOK_SECRET=
JUNTOS_SE_FAZ_ENV=sandbox
```

Os nomes finais devem seguir a documentação oficial do gateway. Não invente variáveis que não sejam usadas. Valide as variáveis obrigatórias no startup e falhe com mensagem clara se estiverem ausentes.

## 13. Testes mínimos

Use Vitest. Priorize testes que comprovem os fluxos e os riscos mais importantes:

1. Cadastro e login.
2. Refresh token: rotação, reutilização/revogação e expiração.
3. Acesso negado a rotas privadas sem token.
4. Catálogo MangaDex com HTTP mockado: sucesso, erro e timeout.
5. Criação de pedido: item inválido, quantidade inválida, preço calculado no backend.
6. Persistência de pedido e itens em transação.
7. Não permitir consultar pedido de outro usuário.
8. Criação de pagamento com gateway mockado.
9. Webhook: assinatura inválida, evento duplicado e atualização válida de status.
10. Não marcar pedido como pago a partir de dados enviados pelo frontend.

Não dependa do gateway real nos testes automatizados. Use mocks/fakes para chamadas externas e mantenha testes de integração PostgreSQL separados.

## 14. Docker e execução

Forneça `docker-compose.yml` para PostgreSQL local com volume persistente e healthcheck.

Scripts esperados no `package.json` (ajuste conforme a configuração real):

- `dev`
- `build`
- `start`
- `test`
- `test:watch`
- `typecheck`
- `lint`
- `format`
- `db:migrate`

Documente os comandos de instalação, configuração do `.env`, inicialização do banco, migrations, testes e execução.

## 15. README e uso de IA

O README deve conter:

- Descrição e funcionalidades;
- Stack;
- Pré-requisitos;
- Instalação e configuração;
- Variáveis de ambiente;
- Como subir PostgreSQL;
- Como executar migrations;
- Como iniciar o backend;
- Como executar testes;
- Endpoints principais;
- Como configurar o MangaDex;
- Como configurar o Juntos Se Faz em sandbox/homologação;
- Fluxo de pagamento e webhook;
- Limitações conhecidas;
- Deploy, se realizado;
- Seção de uso de IA.

Na seção de uso de IA, documente honestamente:
- Ferramentas de IA utilizadas;
- Em quais etapas foram usadas;
- Quais trechos, estruturas, testes ou documentação tiveram auxílio/geração;
- Para qual finalidade;
- O que foi revisado, ajustado e testado manualmente.

Não declare que algo foi testado ou validado se isso não ocorreu.

## 16. Ordem de execução

Implemente em entregas pequenas, nesta ordem:

### Etapa 1 — Fundação
- Inicializar projeto e dependências;
- Configurar TypeScript, ESLint, Prettier e Vitest;
- Criar config/env validation;
- Criar pool PostgreSQL;
- Criar migrations e Docker Compose;
- Criar app/server e tratamento global de erros;
- Validar startup, conexão e migrations.

### Etapa 2 — Autenticação
- Migration users/sessions;
- Cadastro/login;
- JWT e refresh token com rotação;
- Logout;
- Middleware e `/users/me`;
- Testes.

### Etapa 3 — MangaDex
- Client HTTP;
- DTOs próprios;
- Listagem, busca e detalhes;
- Preço definido no backend;
- Testes com mocks.

### Etapa 4 — Pedidos
- Migrations orders/order_items;
- Criação de pedido com preço calculado no servidor;
- Snapshot dos itens;
- Histórico e detalhe;
- Transações e testes de propriedade do pedido.

### Etapa 5 — Gateway
- Ler documentação oficial do Juntos Se Faz;
- Implementar client/adaptador;
- Criar e persistir pagamento;
- Consulta de status;
- Webhook autenticado e idempotente, se suportado;
- Testes com gateway mockado;
- Teste manual no sandbox.

### Etapa 6 — Fechamento
- Revisar segurança e tratamento de erros;
- Rodar testes, typecheck e lint;
- Revisar `.env.example` e `.gitignore`;
- Finalizar README e seção de IA;
- Validar execução limpa seguindo README.

## 17. Como a IA deve trabalhar

- Primeiro, inspecione o Food Project e confirme quais padrões/arquivos realmente existem.
- Em seguida, apresente uma proposta curta de estrutura e dependências. Não faça perguntas sobre decisões já definidas neste documento.
- Implemente diretamente, em pequenos blocos coerentes, priorizando o fluxo funcional e o prazo.
- Ao alterar arquivos, mostre o caminho e o conteúdo completo quando isso facilitar a aplicação.
- Não invente resultados de comandos. Peça ao usuário para executar os comandos quando não tiver acesso ao terminal.
- Após cada etapa, informe brevemente: o que foi criado, por que existe e quais comandos executar para validar.
- Se um teste falhar, investigue a causa antes de propor mudanças.
- Consulte a documentação oficial do MangaDex e do Juntos Se Faz para contratos externos atuais. Não invente endpoints ou payloads.
- Se encontrar uma decisão não definida que afete segurança, persistência ou pagamento, explique o risco e proponha a opção mais simples e segura.
- Mantenha o escopo enxuto. Não introduza arquitetura sofisticada sem necessidade.
- O usuário precisa entender e conseguir explicar as decisões em uma avaliação técnica. Explique brevemente as decisões relevantes, sem transformar cada etapa em uma aula longa.

## 18. Critério de pronto

O backend estará pronto para integração com o frontend quando for possível:

1. Subir PostgreSQL localmente;
2. Executar migrations;
3. Criar usuário e autenticar;
4. Consultar catálogo e detalhes do MangaDex pelo backend;
5. Criar pedido com valores calculados no servidor e itens snapshot;
6. Iniciar pagamento sandbox no Juntos Se Faz;
7. Atualizar/consultar o status do pagamento com segurança;
8. Consultar histórico de pedidos do usuário;
9. Rodar os testes automatizados;
10. Reproduzir a instalação seguindo o README.

Não considerar o fluxo concluído apenas porque o endpoint de pagamento responde: é necessário demonstrar a integração real em sandbox, ou documentar com precisão qualquer bloqueio externo.
