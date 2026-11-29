# PayFlow Manga Store — Frontend

Loja demonstrativa em React, TypeScript e Vite. Os dados de catálogo são fornecidos pela MangaDex através do backend PayFlow; não há venda nem pagamento real.

Consulte também o [README do projeto](../README.md) e o [README do backend](../backend/README.md).

## Tecnologias e funcionalidades

O frontend usa React Router para navegação, TanStack Query para dados da API, Tailwind CSS e componentes baseados em Radix UI. O carrinho é estado local persistido no navegador; o servidor é responsável por validar preços e totais.

- Catálogo com busca por título, filtro de status, paginação e detalhes dos mangás.
- Carrinho com alteração de quantidades e remoção de itens.
- Cadastro, login, perfil e histórico de pedidos.
- Checkout autenticado com resumo do pedido e pagamento PIX simulado.
- Estados de carregamento, erro e conteúdo vazio.

As rotas principais são `/`, `/manga/:id`, `/cart`, `/auth`, `/profile` e `/checkout`. Perfil e checkout exigem sessão; ao acessar uma rota protegida sem login, o usuário é direcionado à autenticação e pode retornar ao destino original.

## Executar

Requisitos: Node.js 22.18+ na série 22, série 24 ou 26+, e npm. Configure e execute o backend conforme [o README do backend](../backend/README.md). O backend precisa permitir a origem do Vite em `FRONTEND_ORIGIN` (por padrão, `http://localhost:5173`).

```sh
cd frontend
npm install
cp -n .env.example .env
npm run dev
```

Abra `http://localhost:5173`. Ajuste `VITE_API_URL` se o backend estiver em outro endereço. `VITE_GITHUB_URL` e `VITE_LINKEDIN_URL` são opcionais; os links só aparecem quando configurados com URLs HTTPS. Variáveis `VITE_*` são públicas e nunca devem conter segredos.

Para executar o monorepo, configure antes o `.env` do backend, instale as dependências na raiz e em cada aplicação (`npm install`, `npm install --prefix backend` e `npm install --prefix frontend`), depois execute `npm run dev` na raiz. O `predev` inicia o banco via Docker Compose e aplica as migrations pendentes. Não inicie outro backend na mesma porta; ao executar o backend separadamente, siga as instruções de migrations no README do backend.

## Configuração

Copie `.env.example` para `.env` sem sobrescrever uma configuração existente.

| Variável | Descrição |
| --- | --- |
| `VITE_API_URL` | URL da API PayFlow; padrão `http://localhost:3000`. |
| `VITE_GITHUB_URL` | URL HTTPS opcional para o link do GitHub no rodapé. |
| `VITE_LINKEDIN_URL` | URL HTTPS opcional para o link do LinkedIn no rodapé. |

## Fluxo e contratos

O cliente usa somente a API PayFlow:

| Operação | Contrato |
| --- | --- |
| Catálogo | `GET /api/mangas?title=&status=&limit=&offset=`; `{ data, limit, offset, total }`. Status: `ongoing`, `completed`, `hiatus`, `cancelled`; `offset + limit <= 10000`. |
| Detalhes e capas | `GET /api/mangas/:id` retorna `{ manga }`; `coverUrl` aponta para o proxy do backend. Mangá inclui título, descrição, autores, artistas, tags, status e `priceInCents`. |
| Cadastro | `POST /api/auth/register` recebe `name`, `email`, `password` e retorna `{ user }`; não cria sessão. |
| Login | `POST /api/auth/login` recebe `email`, `password` e retorna `{ user, accessToken, refreshToken }`. |
| Refresh/logout | `POST /api/auth/refresh` e `/api/auth/logout` recebem `{ refreshToken }`; refresh rotaciona os dois tokens. |
| Perfil | `GET /api/users/me` com Bearer retorna `{ user }`. |
| Pedidos | `POST /api/orders` recebe apenas `{ items: [{ mangaId, quantity }] }` e retorna `{ order }`; `GET /api/orders` retorna `{ orders }`; `GET /api/orders/:id` retorna `{ order }`. Valores são calculados e registrados pelo backend em centavos. |
| PIX | `POST /api/orders/:id/payment` recebe `{}` e retorna `{ payment }`; `GET` no mesmo caminho lê a tentativa local. O estado local pode ser `creating`, `created` ou `unknown`; o status pode ser `pending` no gateway ou `approved` no modo de teste local. |

O carrinho e seus preços são estimativas locais. Na confirmação, o servidor valida os itens e calcula o total. A criação do pedido não é idempotente: se a resposta for perdida, o checkout bloqueia outra criação até que o usuário consulte o histórico e confirme que entende o risco. Um pedido criado fica associado ao navegador para retomada; ao seguir novamente do carrinho para o checkout, os itens atuais são apresentados para um novo pedido. O pedido anterior continua no histórico. O botão de gerar PIX é uma etapa separada, e uma falha deve ser conferida pela consulta da tentativa.

O gateway escolhido é o **Juntos Se Faz**. O frontend se comunica apenas com o backend, que integra com o staging simulado do gateway. A criação pode retornar 503 se o gateway não estiver configurado. O código PIX não é pagável; não existe confirmação automática ou webhook do provedor. Com `PAYMENT_TEST_MODE=true` no backend, o pedido é aprovado localmente sem chamar o gateway ou realizar cobrança; consulte o README do backend para configurar e aplicar as migrations. Capas indisponíveis usam placeholder; o carregamento é espaçado para respeitar o limite local de consultas do backend.

## Sessão e segurança

O backend retorna os tokens no corpo JSON, sem cookies HttpOnly. Para permitir recuperação após reload, o frontend armazena o par em `localStorage`; isso o expõe a scripts maliciosos (XSS), portanto não é uma estratégia adequada para produção. Use HTTPS fora de localhost e não armazene segredos em variáveis do frontend. A sessão é validada em `/api/users/me`, e não apenas pela presença dos tokens.

Refresh, login e logout são serializados entre abas com Web Locks; após uma falha de rede durante a rotação, a sessão local é descartada, pois o servidor pode já ter invalidado o token anterior. Navegadores sem Web Locks não conseguem iniciar ou renovar a sessão nem confirmar checkout. O lock de checkout e o registro local reduzem duplicações entre abas, mas não substituem idempotência no backend nem cobrem navegadores/dispositivos diferentes.

## Qualidade

Na pasta `frontend`:

```sh
npm test
npm run typecheck
npm run lint
npm run format:check
npm run build
```

Execute `npm run format` para formatar o código-fonte com Prettier.

Os testes cobrem filtros de URL, rotação concorrente de refresh e perda de resposta/criação concorrente de pedido. Para testar o fluxo real de cadastro e pedidos, utilize dados de teste apropriados e um banco de desenvolvimento isolado.

## Uso de IA

O GitHub Copilot via Copilot SDK no VS Code auxiliou em validações, testes, documentação e no desenvolvimento de integrações e adapters.

## Hospedagem

Não há link de hospedagem documentado no repositório.
