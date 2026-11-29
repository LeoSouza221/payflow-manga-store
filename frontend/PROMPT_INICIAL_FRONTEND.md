# Prompt inicial — PayFlow Manga Store Frontend

Você será o desenvolvedor responsável por implementar o frontend do **PayFlow Manga Store**, um projeto full-stack de loja de mangás com fluxo de pedido e pagamento demonstrável. Trabalhe diretamente no repositório existente, seguindo `AGENTS.md` da raiz e `frontend/AGENTS.md`.

## 1. Antes de codificar (obrigatório)
1. Inspecione a estrutura atual do monorepo e arquivos de orientação.
2. Inspecione o backend PayFlow completo: rotas, controllers, services, schemas/types, autenticação, refresh/logout, catálogo MangaDex, orders, checkout/payment, status e configuração CORS.
3. Leia o README e migrations se ajudarem a entender contratos.
4. Verifique o frontend Food Project (repositório de referência indicado pelo usuário: `https://github.com/LeoSouza221/food-project-frontend`) e reutilize padrões de arquitetura, organização e componentes que sejam úteis. Não copie cegamente nem converta o PayFlow para Next.js.
5. Registre um resumo dos contratos reais que o frontend consumirá. **Não invente endpoints, payloads, propriedades, status, comportamento de refresh ou formato de resposta.**
6. Se não houver bloqueio importante, comece a implementar sem interromper para pedir aprovação de decisões pequenas.

## 2. Objetivo e stack
Construir um frontend de loja moderno, responsivo e simples de navegar.

Stack:
- React + TypeScript
- Vite
- React Router
- TanStack React Query
- Tailwind CSS
- shadcn/ui
- Lucide React
- Sonner (toast)
- React Hook Form + Zod para formulários quando adequado

Use a configuração e versões já existentes, evitando atualizações desnecessárias.

## 3. Estrutura de arquitetura
Use organização por features, com separação clara entre:
- pages/rotas
- components de feature
- hooks
- services/API
- types/DTOs
- shared components
- layouts/providers

Estrutura sugerida (adapte ao projeto real; não crie arquivos vazios nem subpastas sem necessidade):

```text
frontend/src/
├── app/
│   ├── providers/
│   ├── routes/
│   └── layouts/
├── components/
│   ├── ui/
│   ├── layout/
│   └── shared/
├── features/
│   ├── catalog/
│   ├── manga-details/
│   ├── cart/
│   ├── auth/
│   ├── profile/
│   ├── orders/
│   └── checkout/
├── hooks/
├── lib/
├── types/
├── styles/
└── main.tsx
```

## 4. Direção visual
Criar uma loja com identidade de manga/anime, dark theme elegante:
- Fundo grafite/charcoal (não preto puro).
- Superfícies e cards um tom acima do background.
- Cor de destaque em vermelho/laranja queimado, sem exagero.
- Tipografia legível, boa hierarquia, capas em destaque.
- Layout responsive com grid de catálogo e navegação adaptável.
- Evitar visual de painel administrativo, excesso de gradientes, animações pesadas ou decoração que prejudique legibilidade.
- Criar tokens reutilizáveis de cor/spacing/radius via CSS/Tailwind.
- Use ícones Lucide com significado claro.
- Implementar footer discreto: nome PayFlow Manga Store, ano atual dinamicamente, LinkedIn e GitHub usando URLs configuráveis/constantes. Não invente URL pessoal; deixe configuração fácil de preencher se não estiver no repositório.

## 5. Layout global

### Header
- Nome/logo textual do projeto no lado esquerdo.
- Navegação/ações:
  - Usuário deslogado: ações Login e Cadastro, direcionando para a tela de autenticação com tab apropriada.
  - Usuário logado: ícone de perfil que leva ao perfil.
  - Carrinho visível em ambos estados, com badge de quantidade total de unidades.
- Responsivo e acessível.
- Header e footer compartilhados nas páginas de loja; páginas de auth podem usar layout dedicado se isso melhorar UX.

### Footer
- Pequeno e discreto.
- Nome do projeto e ano atual em um lado.
- LinkedIn e GitHub no outro lado, com ícones.
- Links externos devem abrir com segurança. URLs não devem ser inventadas.

## 6. Home / Catálogo

Rota raiz `/`.

Consumir catálogo/search do backend PayFlow, que faz proxy da MangaDex. Frontend nunca chama MangaDex diretamente.

### Filtros
- Busca por título.
- Filtro de status de publicação usando os valores reais suportados pelo backend/MangaDex.
- Refletir filtros relevantes na query string, para que refresh e compartilhamento da URL restaurem a busca.
- Ao inicializar, ler e validar query params; sincronizar mudanças com URL sem loops.
- Debounce para busca textual, se apropriado.
- Usar React Query para catálogo e cache. Query key deve incluir filtros/paginação.
- Se a API suportar paginação, implementar de acordo com contrato real; não inventar.

### Cards de mangá
Cada card deve mostrar:
- Capa (com placeholder/fallback para imagem quebrada).
- Título.
- Preço retornado/configurado pelo backend.
- Controle de quantidade com botão decrement/increment. Quantidade mínima 1; não permitir decrement abaixo de 1.
- Botão “Adicionar ao carrinho”.
- Clique no título/capa/card (evitando conflito com botão) leva à página de detalhes.

Componentizar, por exemplo:
- CatalogFilters
- MangaGrid
- MangaCard
- QuantitySelector
- PriceDisplay
Nomes podem ser ajustados conforme implementação.

### Estados
- Loading com skeleton de cards.
- Erro de API com mensagem e botão tentar novamente.
- Empty state geral e empty state de filtro.
- Feedback de item adicionado ao carrinho (toast).
- Evitar que falha de imagem desmonte o card.

## 7. Detalhes de mangá
Rota sugerida `/manga/:id` (usar ID/slug conforme API real).

Mostrar:
- Botão de voltar à home/catálogo.
- Título.
- Capa.
- Descrição/sinopse.
- Preço.
- Autor(es).
- Status.
- Categorias/tags.
- Controle de quantidade (mínimo 1).
- Botão adicionar ao carrinho.

Buscar dados via serviço backend e React Query. Implementar loading, error/not-found, retry quando adequado. Não duplicar lógica de carrinho.

## 8. Carrinho

Rota `/cart`.

- Carrinho compartilhado pelo app (Context ou store simples) e persistido no `localStorage`.
- Exibir lista de produtos, capa/título, preço unitário, quantidade, subtotal estimado e total estimado.
- Permitir alterar quantidades (mínimo 1) e remover produto explicitamente.
- Estado vazio com link para catálogo.
- Botão seguir para checkout.
- Se deslogado, direcionar para login/cadastro mantendo return URL para retomar checkout depois.
- Não use React Query para carrinho local.
- Subtotais no frontend são apenas estimativas de UX. Preço final e validação devem ser feitos pelo backend.

## 9. Login e cadastro

Rota `/auth?tab=login` e `/auth?tab=register` (ou estrutura equivalente mantendo tabs e query string).

- Uma página com tabs de login e cadastro.
- A query string deve identificar a tab selecionada; refresh e link direto mantêm estado.
- Formulários com validação, mensagens junto aos campos, loading e prevenção de submit duplicado.
- Consumir os endpoints e DTOs reais do backend.
- Não presumir campos do cadastro: confira contrato (ex.: email/telefone/nome/endereço) e utilize somente o necessário.
- Após sucesso, atualizar estado de autenticação e navegar ao destino original ou home.
- Tratar erros de credenciais, validação, usuário já existente, indisponibilidade e sessão.
- Implementar logout no perfil/header conforme contrato real.

## 10. Autenticação e rotas protegidas
- Estude o mecanismo de auth do backend PayFlow antes de implementar. Determine com base nos contratos reais como access token, refresh, cookies, sessão e logout são tratados.
- Centralize auth (context/hook/service).
- Proteger perfil e checkout.
- Usuário deslogado redireciona para auth com return URL.
- Evitar loops de refresh. Tratar sessão expirada e logout de maneira consistente.
- Não logar token/credenciais.
- Escolher armazenamento de credenciais de forma compatível com backend e documentar brevemente riscos/decisão.
- No refresh de sessão, se aplicável, evitar requests concorrentes criando múltiplos refreshes.
- Não considerar “tem token no storage” como prova suficiente de auth: validar/recuperar sessão usando fluxo backend.

## 11. Perfil e pedidos

Rota `/profile?tab=profile` e `/profile?tab=orders` (ou equivalente).

- Protegida por autenticação.
- Tabs: Perfil e Pedidos, sincronizadas com URL.
- Perfil: mostrar dados retornados pela API; não expor dados sensíveis desnecessários.
- Pedidos: listagem com número/identificador, status, data, total e itens conforme contrato real.
- Permitir visualizar detalhes do pedido se backend disponibilizar ou se UX exigir e houver tempo.
- Loading, erro, retry e empty state.
- Status apresentados com badges/textos amigáveis, sem depender apenas da cor.
- Logout funcional.

## 12. Checkout e pagamento PIX

Rota `/checkout`, protegida.

Tela:
- Resumo do pedido e total.
- Nome/dados relevantes do usuário.
- Lista de itens em destaque secundário.
- Método PIX selecionado (checkbox/radio se contrato e design justificarem; não permitir método não suportado).
- Botão confirmar/pagar.
- Estado de processamento: desabilitar submit e prevenir pagamento duplicado.
- Após a resposta backend, apresentar resultado real: status, número/ID do pedido e informação PIX/copia-e-cola/QR code somente se backend/gateway realmente retornarem esses dados.
- Aguardar resposta do backend; não simular aprovação.
- Botão para pedidos no perfil.
- Botão voltar à home.

Antes de implementar pagamento, verifique endpoints e fluxo real (criação de pedido, pagamento, polling/status, webhook refletido na API). Não invente QR, códigos, status ou transições. Se o gateway sandbox tiver estados assíncronos, mostre estado pendente e permita consulta conforme API real. Nunca exponha dados de cartão; este projeto usa PIX.

## 13. Componentes shadcn sugeridos
Adicione componentes conforme uso, utilizando shadcn/ui:
- Button
- Card
- Input
- Label
- Tabs
- Select
- Badge
- Skeleton
- Alert
- Separator
- Checkbox ou RadioGroup
- Dialog/AlertDialog (para confirmação, se necessária)
- Table (pedidos, se a apresentação tabular for responsiva)
- Sonner (toasts)
- Avatar (opcional, se houver avatar de usuário)

Use componentes shadcn como base, compondo-os em componentes de domínio. Não coloque regras de negócio nos componentes UI gerados.

## 14. Erros, loading e UX
Todos os fluxos devem tratar estados:
- Loading inicial e refetch.
- Error: mensagem útil, retry quando apropriado.
- Empty: conteúdo válido sem resultados.
- Success: feedback.
- Mutation pending: bloquear ação repetida e mostrar progresso.
- Erros de validação: feedback por campo.
- Sessão expirada: fluxo de recuperação/logout.
- API indisponível: mensagem clara.
- Imagem de capa quebrada: placeholder.
- Navegação para rota inexistente: Not Found.
Use skeletons para carregamentos de conteúdo e toast para ações. Evite toast para erro de validação que deve ficar inline. Não exponha stack trace ou detalhes internos.

## 15. Responsividade e acessibilidade
- Mobile-first; validar mobile, tablet e desktop.
- Sem overflow horizontal.
- Navegação por teclado e foco visível.
- Labels para inputs; alt text para capas.
- Botões com texto/aria-label para ícones-only.
- Contraste adequado e sem comunicar status apenas com cor.
- Estados hover/focus/disabled coerentes.

## 16. API client e contratos
- API base URL via `VITE_API_URL`.
- Criar client HTTP central com headers, JSON parsing, tratamento de status e erro tipado.
- Serviços por feature (catalog, auth, user/profile, orders, checkout).
- Não duplicar URL, headers ou parse de erros por componente.
- Não expor secrets em `VITE_*`.
- Frontend só chama PayFlow backend.
- Inspecionar os tipos reais do backend; criar DTOs frontend necessários sem duplicar lógica de domínio.
- Evitar enviar preço, total ou status de pagamento como fonte de verdade.
- React Query query keys consistentes e invalidation após mutations.
- Configure QueryClient e Provider.
- Evitar retry para mutations de pagamento/cadastro/login que possa causar duplicação ou comportamento indevido.

## 17. Plano de implementação sugerido
Trabalhe incrementalmente; mantenha app executável após etapas.

### Etapa A — Inspeção e fundação
- Inspecionar backend, frontend existente, package scripts, root orchestrator, env, CORS.
- Confirmar contratos e criar um mapa de endpoints/DTOs para frontend.
- Configurar Vite/React/TS, Tailwind, shadcn e aliases conforme necessário.
- Router, providers, QueryClient, API client, layout, design tokens, toast, footer/header.
- Validar dev e build.

### Etapa B — Catálogo
- Serviços/hooks React Query.
- Filtros URL.
- Card, quantity selector, grid.
- Home com loading/error/empty.
- Detalhes.

### Etapa C — Carrinho
- Cart context/store, persistência local.
- Adicionar, atualizar, remover, badge, resumo e empty state.
- Checkout guard.

### Etapa D — Auth
- Login/cadastro tabs e URL.
- Estado auth conforme backend.
- Rotas protegidas, retorno pós-login, logout.

### Etapa E — Perfil e pedidos
- Perfil.
- Pedidos e detalhes se suportados.
- Tabs sincronizadas URL.

### Etapa F — Checkout
- Resumo.
- PIX.
- Criar pedido/pagamento via backend.
- Mostrar resposta real, status, pendência e dados PIX se fornecidos.
- Links para pedidos e home.

### Etapa G — Acabamento
- Revisar responsividade, acessibilidade, erros/loading/empty.
- Testes essenciais.
- Lint/typecheck/build.
- Atualizar README com setup, scripts, env e fluxo de demo.

Não precisa aguardar aprovação entre etapas, salvo bloqueio real. Ao final de cada etapa, reporte de forma concisa o que fez, arquivos principais, comandos executados e próximo passo.

## 18. Critérios de aceite
- Aplicação roda com o comando de desenvolvimento previsto no monorepo.
- Home consulta catálogo através do backend.
- Filtros persistem na URL e sobrevivem a refresh.
- Detalhes mostram dados reais.
- Carrinho persiste no navegador e suas quantidades funcionam.
- Login/cadastro integra com backend.
- Perfil e pedidos exigem sessão e exibem dados reais.
- Checkout exige sessão e respeita backend como fonte de preço/status.
- Fluxo PIX exibe resposta real, sem aprovação simulada.
- Loading, error, empty, retry e feedback foram tratados nos fluxos principais.
- Responsividade e acessibilidade básicas foram verificadas.
- Lint/typecheck/tests/build foram executados (ou impedimentos claramente reportados).
- README e `.env.example` estão atualizados.

## 19. Entrega e comunicação
Implemente no repositório, não apenas proponha código. Prefira soluções simples e funcionais, com explicações curtas dos motivos técnicos. Não faça uma aula extensa durante o desafio.

Ao concluir, liste:
1. Funcionalidades implementadas.
2. Arquivos principais criados/alterados.
3. Comandos de validação e resultados reais.
4. Pendências ou limitações.
5. Como iniciar frontend e monorepo.
