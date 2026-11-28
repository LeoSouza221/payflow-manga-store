# AGENTS.md — PayFlow Manga Store Backend

Este arquivo contém instruções permanentes para agentes de IA que trabalharem neste repositório. Leia antes de implementar ou modificar código.

## 1. Objetivo do projeto

Backend REST de uma loja demonstrativa de mangás, com:

- Node.js + TypeScript;
- `node:http` nativo (não usar Express/Nest/Fastify);
- PostgreSQL + `pg` + SQL/migrations;
- autenticação JWT + refresh sessions;
- catálogo obtido da API MangaDex;
- pedidos persistidos com snapshot dos itens;
- pagamentos via Juntos Se Faz em sandbox/homologação;
- Vitest.

O frontend é um projeto separado em React + TypeScript + Vite.

O projeto é inspirado no `food-project-backend`, mas é um repositório independente. Referência: https://github.com/LeoSouza221/food-project-backend

## 2. Prioridades

Priorize nesta ordem:

1. Segurança e correção do fluxo de pagamento;
2. Persistência e consistência dos pedidos;
3. Integração funcional com Juntos Se Faz;
4. Integração MangaDex;
5. Autenticação e histórico;
6. Testes, documentação e qualidade;
7. Melhorias não essenciais.

O prazo é curto. Prefira a solução mais simples que seja segura, testável e fácil de explicar.

## 3. Escopo permitido

### Faz parte
- Cadastro, login, refresh e logout;
- Perfil do usuário autenticado;
- Catálogo, busca e detalhes MangaDex;
- Preços de demonstração definidos no backend;
- Carrinho mantido no frontend;
- Criação e histórico de pedidos;
- Snapshot dos dados dos mangás nos itens do pedido;
- Criação e consulta de pagamentos;
- Webhook do gateway, caso seja suportado;
- Docker Compose, migrations, testes e README.

### Fora do escopo, salvo pedido explícito
- Admin/painel administrativo;
- CRUD de catálogo;
- Roles e permissões administrativas;
- Estoque, frete e entrega;
- Cupons;
- Marketplace, multi-tenant;
- Redis, filas e microserviços;
- MCP/chatbot/WhatsApp/Telegram;
- Múltiplos gateways implementados;
- ORM ou framework HTTP.

Não amplie o escopo por iniciativa própria.

## 4. Regras de arquitetura

Mantenha responsabilidades separadas:

- `routes/`: identifica método/caminho e encaminha para controller;
- `controllers/`: traduz HTTP para chamadas de serviço e monta respostas;
- `services/`: regras de negócio e coordenação dos fluxos;
- `repositories/`: SQL e persistência;
- `integrations/`: comunicação com MangaDex e gateway;
- `middlewares/`: autenticação, rate limit e controles HTTP;
- `database/`: pool e execução de migrations;
- `config/`: leitura e validação de ambiente;
- `errors/`: erros conhecidos da aplicação/domínio;
- `types/`: tipos compartilhados quando necessário.

Não coloque SQL em controllers ou routes. Não coloque detalhes de payload HTTP do gateway nas regras de pedido.

Evite abstrações sem uso concreto. Um contrato pequeno para o gateway é suficiente; não construa um sistema genérico de plugins.

## 5. Regras de segurança obrigatórias

### Entrada e SQL
- Validar e normalizar toda entrada externa.
- Usar queries parametrizadas do PostgreSQL.
- Nunca concatenar input do usuário em SQL.
- Limitar tamanho de body e validar tipos/quantidades.
- Não expor stack trace, secrets ou detalhes internos em respostas HTTP.

### Senhas e sessões
- Armazenar apenas hash seguro de senha.
- Comparar hashes de forma segura.
- Access token com validade curta.
- Refresh token aleatório/opaco; armazenar somente hash no banco.
- Rotacionar refresh tokens e revogar sessões no logout.
- Aplicar rate limit em login e refresh.
- Não registrar tokens em logs.

### Pedidos e valores
- O backend é a fonte de verdade dos preços e totais.
- Nunca confiar em preço, subtotal, total ou status de pagamento enviados pelo frontend.
- Representar dinheiro em centavos como inteiro; não usar `float`.
- Criar pedido e itens com transação SQL.
- Guardar snapshot do título, capa, ID MangaDex e preço no momento da compra.
- Usuário só pode consultar os próprios pedidos.

### Pagamentos
- Seguir a documentação oficial atual do Juntos Se Faz.
- Não inventar endpoint, payload, header, assinatura ou status.
- Nunca armazenar dados de cartão/CVV.
- Validar autenticação/assinatura do webhook conforme documentação.
- Webhooks devem ser idempotentes e tolerar repetição/ordem inesperada.
- Não marcar pedido como pago com base em informação do frontend.
- Persistir IDs externos e referência interna do pedido.
- Evitar transições de status inválidas ou regressivas.
- Não registrar credenciais ou payloads sensíveis nos logs.

### Integrações externas
- Definir timeout.
- Tratar indisponibilidade, respostas inválidas e erros HTTP.
- Usar DTOs internos; não acoplar o frontend ao formato bruto do MangaDex/gateway.
- Mockar integrações nos testes automatizados.

## 6. Banco e migrations

- Usar PostgreSQL e `pg`.
- Manter migrations SQL versionadas e incrementais.
- Não editar migration já aplicada em ambiente compartilhado; criar nova migration corretiva.
- Usar constraints, FKs, índices e checks relevantes.
- Usar transações para operações com múltiplas gravações atômicas.
- Não criar tabela para persistir todo o catálogo MangaDex nesta versão.

Entidades esperadas: `users`, `sessions`, `orders`, `order_items`, `payments`.

## 7. Convenções de código

- TypeScript com ES Modules.
- Organizar tipos compartilhados em `types/` por domínio ou responsabilidade: tipos de usuário em `user.ts`, de sessão em `session.ts` e de autenticação em `auth.ts`. Não reunir tipos de domínios diferentes no mesmo arquivo apenas por serem usados no mesmo fluxo.
- Manter os padrões de lint/format já configurados.
- Preferir tipos explícitos; evitar `any`.
- Usar nomes claros e consistentes.
- Não duplicar lógica de validação, autenticação ou integração.
- Não adicionar dependência sem necessidade real.
- Não alterar arquivos não relacionados à tarefa.
- Não fazer refatoração ampla apenas por preferência estética.
- Preservar compatibilidade com os scripts existentes.

## 8. Testes e validação

Use Vitest. Para mudanças relevantes:

1. Adicione/ajuste testes;
2. Rode os testes pertinentes;
3. Rode typecheck;
4. Rode lint, quando disponível.

Cobrir especialmente:
- Auth e rotação de refresh token;
- autorização por propriedade do pedido;
- cálculo de preço no backend;
- persistência transacional;
- integração MangaDex com mocks;
- criação de pagamento com gateway mockado;
- validação e idempotência de webhook.

Nunca afirme que executou testes ou comandos se não os executou. Se não houver acesso ao terminal, forneça os comandos para o usuário executar e aguarde o resultado.

## 9. Configuração e segredos

- Segredos somente em `.env` ou secret manager.
- Nunca commitar `.env`.
- Manter `.env.example` com nomes e exemplos não secretos.
- Validar variáveis obrigatórias no startup.
- Não colocar credenciais reais em testes, documentação, logs ou código.
- Não inventar nomes de variáveis exigidas pelo gateway: confirmar na documentação oficial.

## 10. Documentação

Manter README atualizado com:
- Pré-requisitos e instalação;
- configuração de ambiente;
- PostgreSQL/Docker;
- migrations;
- scripts;
- endpoints;
- MangaDex;
- configuração e fluxo Juntos Se Faz;
- testes;
- limitações;
- deploy, se houver;
- uso de IA, documentando ferramentas, etapas, finalidade, conteúdo auxiliado e revisão/testes realizados.

Não declarar funcionalidades, testes ou deploy que não foram realmente concluídos.

## 11. Como responder ao usuário

- O usuário está com prazo curto: seja objetivo e implemente diretamente.
- Não pergunte novamente decisões já definidas neste arquivo.
- Explique brevemente o propósito dos arquivos e decisões relevantes.
- Trabalhe em etapas pequenas e funcionais.
- Antes de copiar padrões do Food Project, confira o código atual; não presuma que os arquivos continuam iguais.
- Para contratos externos, consulte documentação oficial atual.
- Se houver risco ou ambiguidade relevante para segurança/pagamento, pare e explique antes de assumir.
- Ao concluir cada etapa, informe arquivos alterados e comandos de validação.
- Não invente resultados de execução.

## 12. Checklist antes de concluir uma tarefa

- [ ] Mudança atende ao escopo?
- [ ] Entrada validada?
- [ ] SQL parametrizado?
- [ ] Valores calculados no servidor?
- [ ] Erros tratados sem vazar detalhes?
- [ ] Testes adicionados/atualizados?
- [ ] Tipos e lint compatíveis?
- [ ] `.env`/secrets protegidos?
- [ ] README atualizado se necessário?
- [ ] Nenhuma funcionalidade ou validação foi declarada sem comprovação?
