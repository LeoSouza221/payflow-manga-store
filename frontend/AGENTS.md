# AGENTS.md — PayFlow Manga Store Frontend

## 1. Contexto e objetivo
Este documento define as regras de trabalho para o frontend do PayFlow Manga Store. Leia também o `AGENTS.md` da raiz do monorepo antes de iniciar.

O frontend é uma loja de mangás. Ele consome a API do backend PayFlow Manga Store, que por sua vez integra com a MangaDex e o gateway de pagamentos. O frontend não deve acessar MangaDex, banco de dados ou gateway diretamente.

## 2. Stack
- React
- TypeScript
- Vite
- React Router
- TanStack React Query
- Tailwind CSS
- shadcn/ui
- Lucide React
- Sonner para notificações
- React Hook Form e Zod para formulários, quando fizer sentido

Use versões e padrões já existentes no projeto se estiverem corretos; evite atualizar dependências sem necessidade.

## 3. Regras gerais de implementação
- Priorize entrega end-to-end, clareza e manutenção, considerando o prazo curto do desafio.
- Use componentes funcionais e hooks.
- TypeScript deve ser estrito e evitar `any`. Tipos de API devem ser explícitos.
- Componentes de UI não devem concentrar lógica de API, regras de negócio e estado de páginas.
- Não crie abstrações, arquivos ou dependências sem benefício concreto.
- Evite duplicação; extraia componentes quando houver repetição ou quando a extração tornar o fluxo mais claro.
- Não faça refatorações fora do escopo.
- Não deixe TODOs, mocks ou dados fictícios como se fossem recursos reais. Se precisar de mock temporário, sinalize-o claramente e mantenha isolado.
- Não invente endpoints, payloads, propriedades, enumerações ou status. Inspecione o backend atual e sua documentação.

## 4. Estrutura sugerida
A estrutura abaixo é uma referência flexível; adapte-a ao código existente:

```text
src/
├── app/
│   ├── providers/
│   ├── routes/
│   └── layouts/
├── components/
│   ├── ui/                 # componentes shadcn
│   ├── layout/             # header, footer, layout
│   └── shared/             # loading, error, empty, protected route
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
│   ├── api-client.ts
│   ├── query-client.ts
│   └── utils.ts
├── types/
├── styles/
└── main.tsx
```

Cada feature pode conter `components`, `hooks`, `services`, `types` e páginas, somente quando necessários. Não crie subpastas vazias por convenção.

## 5. API e React Query
- Centralize chamadas HTTP em um client e serviços por feature.
- Configure a URL da API via `VITE_API_URL`.
- Use query keys consistentes e tipadas/organizadas por feature.
- Use React Query para dados remotos: catálogo, detalhes, perfil, pedidos e status consultados no backend.
- Use mutations para operações de escrita, invalide ou atualize caches relevantes após sucesso.
- Defina retry sensato: não repita automaticamente requisições que falharam por validação, autorização ou outras respostas não recuperáveis.
- Trate loading, erro, empty state e sucesso em cada fluxo.
- Evite requests duplicados e efeitos de fetching manuais quando React Query resolver.
- Não coloque carrinho local em React Query: ele é estado do cliente. Mantenha-o em contexto/store simples e persista conforme a estratégia definida (localStorage).

## 6. URL e navegação
- Use React Router.
- Filtros de catálogo, tabs que precisam ser compartilháveis e estado de navegação relevante devem refletir a URL.
- Ao ler query strings, valide/normalize valores e evite loops de atualização.
- Preserve return URL quando redirecionar usuário desautenticado para login, para que possa voltar ao fluxo original depois.
- Rotas protegidas devem conferir estado de autenticação de forma confiável e não apenas verificar se existe um valor qualquer no storage.
- Páginas inexistentes devem ter tratamento de not found.

## 7. Autenticação
- Siga exatamente o fluxo e os contratos definidos pelo backend. Inspecione como access token, refresh token, sessões, login, cadastro, refresh e logout funcionam.
- Não invente mecanismo de autenticação nem faça alterações incompatíveis no backend sem combinar.
- Centralize estado e operações de autenticação.
- Trate sessão expirada e erros de autenticação de forma consistente; evite loops de refresh.
- Não exponha tokens, dados pessoais ou credenciais em logs.
- Não assuma que armazenamento de token em localStorage é seguro; escolha a estratégia de acordo com os contratos atuais do backend e documente trade-offs. Se cookies HttpOnly forem usados, configure credentials/CORS conforme necessário.

## 8. Carrinho e checkout
- O carrinho é estado de cliente persistido no localStorage, conforme definido para este projeto.
- Não confie no preço, subtotal ou total enviados pelo frontend para criar um pedido/pagamento.
- O frontend pode mostrar estimativas de subtotal, mas backend deve recalcular valores com sua fonte de preço e validar manga IDs e quantidades.
- Ao checkout, envie apenas os dados requeridos pelo contrato do backend (ex.: identificadores e quantidades); não invente payload.
- Evite pedidos/pagamentos duplicados: proteja a ação enquanto a requisição está pendente e siga idempotência/contratos disponíveis.
- O status de pagamento exibido deve vir da resposta/consulta do backend, nunca ser inferido pela UI ou por parâmetros manipuláveis na URL.

## 9. UX, acessibilidade e design
- A interface deve ser responsiva (mobile, tablet e desktop).
- Mantenha visual de loja de mangás, não dashboard administrativo.
- Use tokens CSS/Tailwind consistentes para cores, spacing, tipografia, bordas e estados.
- Reaproveite shadcn/ui para componentes de interface e personalize com Tailwind, evitando estilos inconsistentes.
- Priorize hierarquia visual, capas dos mangás, legibilidade e estados claros.
- Todos os controles devem ter labels acessíveis; botões e links precisam ser semanticamente corretos.
- Considere navegação por teclado, foco visível, alt text em imagens, contraste e mensagens de validação.
- Não use somente cor para comunicar status.
- Controles de quantidade nunca podem permitir valor abaixo de 1 em cards/detalhes; remoção do item do carrinho deve ser uma ação separada e explícita.
- Links sociais no footer devem abrir destinos configurados e usar atributos de segurança adequados para links externos.

## 10. Componentes e shadcn
- Instale/adicione componentes shadcn somente quando forem utilizados.
- Não edite componentes shadcn gerados para adicionar lógica de negócio; componha-os em componentes próprios.
- Componentes shared devem ser genuinamente reutilizáveis (loading, error, empty state, protected route, layout).
- Componentes de feature devem permanecer próximos da feature.
- Evite componente monolítico para Home, Cart, Profile ou Checkout.

## 11. Tratamento de estados
Cada query/mutation relevante deve considerar:
- Loading (skeleton/spinner apropriado)
- Error (mensagem amigável e retry quando apropriado)
- Empty (quando a resposta é válida mas não contém dados)
- Success
- Pending mutation (desabilitar controles que podem duplicar ação)

Use toast para feedback breve de ações; mensagens de validação devem ficar junto aos campos. Não exiba detalhes internos, stack traces ou conteúdo sensível retornado pelo backend.

## 12. Testes e validação
- Adicione/ajuste testes quando a infraestrutura de testes já existir ou quando o fluxo crítico justificar.
- Priorize componentes/serviços e fluxos críticos: filtros, carrinho, auth guard, checkout e resposta de pagamento.
- Antes de concluir, execute lint/typecheck/test/build disponíveis.
- Informe exatamente quais comandos foram executados e seus resultados. Nunca afirme que testes/build passaram sem executá-los.

## 13. Ambiente e monorepo
- O frontend tem seu próprio `package.json`, `.env`, `.env.example` e `.gitignore`.
- Não crie um Git independente dentro de `frontend/`; o Git é na raiz do monorepo.
- Não instale dependências de frontend na raiz, exceto ferramentas de orquestração compartilhadas.
- A API deve ser configurável por env, sem URL de backend hardcoded em componentes.
- `VITE_*` é exposto no bundle do navegador: nunca coloque segredos nessa variável.
- O comando de desenvolvimento do monorepo deve continuar iniciando backend e frontend conforme scripts raiz.

## 14. Fluxo de trabalho do assistente
1. Inspecione os arquivos do frontend e o `AGENTS.md` da raiz.
2. Inspecione contratos, rotas, schemas/types, autenticação, pedidos e pagamentos do backend PayFlow antes de integrar.
3. Inspecione o Food Project Frontend como referência, quando estiver disponível; reutilize padrões relevantes, não copie código cegamente.
4. Faça implementação incremental e funcional, começando pela fundação e seguindo para catálogo, carrinho, auth, perfil e checkout.
5. Não peça ao usuário para repetir informações que já estão no repositório ou nos arquivos de contexto.
6. Se uma decisão essencial estiver ambígua, faça uma pergunta direta; caso contrário, escolha uma opção simples e registre brevemente.
7. Ao final de cada etapa, informe arquivos criados/alterados, o que foi implementado, comandos de validação e próximo passo.

## 15. Escopo funcional
- Home: catálogo, busca por título e status, filtros refletidos na URL, cards com capa, preço, controle de quantidade e adicionar ao carrinho.
- Detalhes: título, sinopse, preço, autor, status, categorias, quantidade e adicionar ao carrinho.
- Carrinho: itens/quantidades, subtotal estimado, estado vazio e caminho para checkout.
- Login/cadastro: formulários em tabs, URL identificando tab e integração com API.
- Perfil: dados do usuário e tabs de perfil/pedidos.
- Checkout: resumo, PIX, confirmação, resposta de pagamento e links para pedidos/home.
- Footer: nome da loja, ano atual e links sociais configurados.
