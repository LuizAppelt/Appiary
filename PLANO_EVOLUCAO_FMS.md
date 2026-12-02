# Plano Master de Evolução — SGDI Freela (FMS)

> **Documento Vivo & Fonte Única da Verdade (Single Source of Truth)**  
> **Escopo:** Evolução do `Sistema_SGDI` (Kanban/Helpdesk de TI) para **SGDI Freela — Freelance Management System (FMS)**, cobrindo arquitetura base, **Fase 1 (Etapas 1 a 4)** e **Fase 2 (Backlog Futuro)**.  
> **Última consolidação:** 2026-12-02

---

## 0. Guia Rápido de Contexto para Futuras Sessões (IA & Dev)

> **Leia esta seção primeiro antes de planejar ou implementar qualquer tarefa neste repositório.**

### 0.1 O que é este projeto
O **SGDI Freela (FMS)** nasce da evolução controlada do `Sistema_SGDI` — um sistema de gestão de tarefas com Kanban (`@dnd-kit`), Tabela (`@tanstack/react-table`), Checklists, Comentários, Cronômetro, Dashboard, Auditoria (`logs_auditoria`), Supabase Auth/Realtime e API REST Express (`api_sgdi/`).

**Propósito Duplo (Decisão Fechada do Usuário):**
1. **Ferramenta pessoal de uso real:** gerenciar os próprios projetos de freelance ponta a ponta (clientes, tarefas, tempo real, rentabilidade, contratos com IA, código no GitHub e e-mails no Gmail sem ficar alternando abas).
2. **Projeto de portfólio de alto nível:** arquitetura limpa em camadas, segurança rigorosa (RLS real com `auth.uid()`, AES-256-GCM para credenciais externas, validação HMAC-SHA256 em webhooks, chaves 100% server-side), tipagem estrita TypeScript e suíte de testes automatizados (Vitest + Supertest) preservada e expandida a cada etapa.

### 0.2 Posicionamento & Benchmarking de Mercado
Benchmarking conduzido contra **Bonsai**, **HoneyBook** e **Plutio**:
- **O que absorvemos de melhor:** experiência limpa orientada a Cliente → Projeto → Contrato, biblioteca de templates reutilizáveis e fluxo contínuo sem fricção.
- **Onde superamos os 3 concorrentes:**
  1. **Execução técnica real no núcleo:** aproveita o motor de Kanban, Tabela, Checklists e Cronômetro já existente no SGDI + integração real com GitHub (Issues/PRs/Commits/Webhooks).
  2. **100% PT-BR e realidade brasileira:** vocabulário, contratos adaptados ao ordenamento jurídico brasileiro (Código Civil, Lei de Direitos Autorais, Lei do Software, LGPD), CPF/CNPJ, PIX e moeda `BRL`.
  3. **Radar de Rentabilidade & Anti-Scope Creep:** cruza valor contratado, horas reais registradas no banco e tarefas marcadas como `fora_escopo` para calcular o valor/hora efetivo em tempo real.
  4. **Zero sobrecarga de setup + IA prática:** planejamento automático do backlog e entrevista contratual guiada para leigos em direito, sem precisar configurar dezenas de automações antes do primeiro projeto.

### 0.3 Regras Inegociáveis de Engenharia
Qualquer sessão futura (humana ou IA) **DEVE** respeitar estas 10 regras:
1. **Segredos 100% server-side:** `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `INTEGRACOES_MASTER_KEY`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_SECRET` e tokens externos **jamais** podem usar prefixo `VITE_` ou trafegar para o frontend.
2. **SDK Gemini oficial:** usar exclusivamente `@google/genai` (nunca o pacote legado `@google/generative-ai`), com IDs de modelos externalizados via `.env`.
3. **Portas e rotas reais do repositório:**
   - Frontend Vite (`Sistema_SGDI/vite.config.ts`): **`http://localhost:8080`** (`FRONTEND_URL=http://localhost:8080`).
   - Backend Express (`Sistema_SGDI/api_sgdi/src/config/env.ts`): **`http://localhost:3001`** (`PORT=3001`).
   - Rota de Configurações em `src/App.tsx`: **`/settings`** (não `/configuracoes`). Redirect OAuth do Gmail aponta para `${FRONTEND_URL}/settings?aba=integracoes&gmail=conectado`.
4. **Middleware JWT unificado:** `autenticarJwtSupabase` em `api_sgdi/src/middlewares/autenticacao.ts` injeta sempre **`req.usuarioId`** e **`req.usuarioEmail`** (tipados em `api_sgdi/src/tipos/express.d.ts`). Manter `autenticarApiKey` intacto nas rotas existentes `/api/demandas` e `/api/usuarios`.
5. **RLS real sem exceções:** remover toda política `USING (true)` na Etapa 1. Tabelas com segredos (`integracoes_usuario`, `projeto_integracao_github`, `github_webhook_entregas`) têm RLS ativo **sem nenhuma política para `anon` ou `authenticated`** (acesso exclusivo via `service_role` na `api_sgdi/`).
6. **Preservação do baseline de testes:** `npm run build`, `npm run lint`, `npm test` (frontend) e `npm run api:test` (API) devem passar 100% ao final de cada etapa, sem quebrar os testes existentes.
7. **Convenção de nomenclatura PT-BR:** manter arquivos, pastas, rotas de API, colunas SQL e componentes em português brasileiro consistente com o repositório atual (`servicos/`, `controladores/`, `rotas/`, `paginas/`, `componentes/`, `criado_em`, `atualizado_em`).
8. **Co-localização de testes:** no frontend, manter testes co-localizados ao lado dos módulos (`*.test.ts(x)`); no backend, em `api_sgdi/testes/*.test.ts`.
9. **PDF de Contratos:** usar `@react-pdf/renderer` carregado sob demanda via dynamic `import()` (PDF vetorial com texto selecionável e `wrap={false}` no bloco de assinaturas), evitando refatoração entre Etapas 1, 2 e 4.
10. **Atenção ao `formatador-json.ts`:** o middleware global `app.use('/api', formatadorJson)` fixa `Content-Type: application/json`. Rotas SSE (`?stream=true`), redirect OAuth (`/integracoes/gmail/callback`) e streaming binário de anexos (`/mensagens/:id/anexos/:attId`) devem ser isentadas ou sobrescrever `Content-Type` antes de enviar resposta.

### 0.4 Rastreador de Progresso das Etapas
> **Instrução para futuras sessões:** marque `[x]` conforme concluir e validar cada entrega (com testes verdes).

- **Etapa 1 — Fundação FMS**
  - [ ] Migration SQL `01_fundacao_fms.sql` aplicada (`clientes`, `projetos`, `templates`, `contratos`, `registros_tempo`, `anexos`, `ALTER TABLE` em `usuarios`/`cartoes`/`comentarios`, Storage buckets, Realtime e RLS real `auth.uid()`)
  - [ ] Migração do cronômetro de `localStorage` para `registros_tempo` + `use-cronometro.ts`
  - [ ] Módulo puro `src/lib/rentabilidade.ts` + `src/lib/interpolador-template.ts` + testes unitários
  - [ ] Nova navegação Sidebar (`layout-app.tsx` + `sidebar-navegacao.tsx`) e rotas `/clientes`, `/projetos`, `/contratos`, `/templates`
  - [ ] Hub do Projeto (`/projetos/:projetoId`) com Kanban/Tabela filtrados, colunas customizáveis, `fora_escopo` e Radar de Rentabilidade
  - [ ] CRUD de Contratos + Templates + exportação PDF vetorial (`@react-pdf/renderer` lazy) + upload opcional no bucket `contratos-pdf`
  - [ ] Dashboard FMS + atualização de vocabulário (TI → FMS) + middleware `autenticarJwtSupabase` na `api_sgdi/`
  - [ ] Baseline verde: `npm run build`, `npm run lint`, `npm test`, `npm run api:test`

- **Etapa 2 — Inteligência com IA (Gemini API)**
  - [ ] Infraestrutura IA na `api_sgdi/`: `@google/genai`, `zod`, `express-rate-limit`, `gemini.servico.ts`, `rate-limit-ia.ts`, CORS allowlist
  - [ ] Migration SQL `02_rpc_planejamento_ia.sql` (`aplicar_planejamento_ia`)
  - [ ] Endpoints `/api/ia/planejar-projeto` + pós-processador determinístico de datas/horas + UI `ModalPlanejamentoIA` com preview editável
  - [ ] Endpoints `/api/ia/contrato/entrevista`, `/explicar-clausula`, `/gerar` (JSON + SSE `?stream=true`), `/refinar`
  - [ ] UI Split-Screen `AssistenteContratoIA` (9 blocos, Modo "Entenda essa cláusula", refinamento com `alerta_risco` e undo, Salvar como Template, Banner de Aviso Legal)
  - [ ] Swagger `/api/docs` atualizado + testes Vitest com mocks (`$0` em CI)

- **Etapa 3 — Sincronização com GitHub**
  - [ ] Fundação compartilhada: `obterClienteSupabaseAdmin()`, `criptografia.servico.ts` (AES-256-GCM), `req.rawBody` no `app.ts`
  - [ ] Migration SQL `03_integracoes_github.sql` (`integracoes_usuario`, `projeto_integracao_github`, `github_webhook_entregas`, colunas GitHub em `projetos`/`cartoes`)
  - [ ] Conexão Fine-grained PAT + `GET /api/integracoes/status` + endpoints `/api/integracoes/github/*`
  - [ ] Sync bidirecional (GitHub → SGDI e SGDI → GitHub incluindo lote de tarefas `origem = 'ia'`) + tratamento de ETag `304`, rate limits e conflitos
  - [ ] Webhook `POST /api/integracoes/github/webhook/:projetoId` (HMAC-SHA256 `timingSafeEqual`, idempotência `X-GitHub-Delivery`, `Closes #N`)
  - [ ] UI: Aba Integrações em `/settings`, Painel "GitHub & Progresso" no Hub do Projeto e badge `#N` no Kanban
  - [ ] Testes Vitest + Supertest (`criptografia.test.ts` e `github.test.ts`)

- **Etapa 4 — Integração com Gmail**
  - [ ] Migration SQL `04_integracao_gmail.sql` (`emails_projetos_vinculos` + presets de templates `tipo = 'email'`)
  - [ ] Fluxo Google OAuth 2.0 server-side (`auth-url`, `callback` → `/settings?aba=integracoes&gmail=conectado`, renovação automática com lock + `GMAIL_REAUTH_NECESSARIA`)
  - [ ] Endpoints `/api/integracoes/gmail/*` (threads, mensagens MIME, anexos binários, envio RFC 2822/2047 com anexo automático de PDF de contrato, resposta na thread, toggle `UNREAD`)
  - [ ] UI `src/componentes/emails/` embutida nas abas E-mails de `/clientes/:clienteId` e `/projetos/:projetoId` (sanitização dupla `sanitize-html` + `DOMPurify` + `iframe sandbox`, banner 7 dias Testing)
  - [ ] Testes Vitest + Supertest (`gmail.test.ts` e `sanitizador-email.test.ts`)

- **Fase 2 — Backlog Futuro (Pós-MVP)**
  - [ ] Portal do Cliente (`/portal/:token`) via RPCs `SECURITY DEFINER`
  - [ ] Aceite Digital de Contratos (`/assinar/:token`)
  - [ ] Propostas Interativas (estilo Smart Files)
  - [ ] Financeiro Completo (Parcelas, PIX, Stripe/Asaas, NFS-e)
  - [ ] Briefings / Questionários de Onboarding

---

### Índice Navegável
- [0. Guia Rápido de Contexto para Futuras Sessões (IA & Dev)](#0-guia-rápido-de-contexto-para-futuras-sessões-ia--dev)
- [1. Visão Arquitetural Geral & Inventário do `Sistema_SGDI`](#1-visão-arquitetural-geral--inventário-do-sistema_sgdi)
- [2. Fundação Compartilhada: Schema SQL, Segurança, `.env` e Middleware](#2-fundação-compartilhada-schema-sql-segurança-env-e-middleware)
- [3. Etapa 1 — Fundação FMS](#3-etapa-1--fundação-fms)
- [4. Etapa 2 — Inteligência com IA (Gemini API)](#4-etapa-2--inteligência-com-ia-gemini-api)
- [5. Etapa 3 — Sincronização com GitHub](#5-etapa-3--sincronização-com-github)
- [6. Etapa 4 — Integração com Gmail](#6-etapa-4--integração-com-gmail)
- [7. Fase 2 — Roadmap Futuro (Backlog Pós-MVP)](#7-fase-2--roadmap-futuro-backlog-pós-mvp)
- [8. Registro de Decisões & Harmonizações Arquiteturais (ADRs)](#8-registro-de-decisões--harmonizações-arquiteturais-adrs)

---

## 1. Visão Arquitetural Geral & Inventário do `Sistema_SGDI`

### 1.1 Stack Tecnológica Atual & Evolução de Dependências
- **Frontend (`Sistema_SGDI/` — porta `8080`):**
  - *Atual:* React `18.3`, Vite `5.4`, TypeScript `5.8`, React Router `6.30`, TanStack Query `5.101`, TanStack Table `8.21`, `@dnd-kit`, Radix UI + CVA + Tailwind (`src/estilos/sistema-design.css`), `date-fns` `4.4`, `sonner`, `@tabler/icons-react`, `lucide-react`, `@supabase/supabase-js` `2.108`, Vitest `3.2` + Testing Library.
  - *Adições planejadas:* `@react-pdf/renderer` (Etapa 1, lazy loaded), `dompurify` + `@types/dompurify` (Etapa 4).
- **Backend REST (`Sistema_SGDI/api_sgdi/` — porta `3001`):**
  - *Atual:* Node + Express `4.21`, TypeScript `5.7` (`tsx`), `@supabase/supabase-js` `2.48`, `cors`, `dotenv`, `swagger-ui-express` (`/api/docs`), Vitest `3.0` + `supertest`.
  - *Adições planejadas:* `@google/genai`, `zod`, `express-rate-limit` (Etapa 2); `multer`, `@types/multer`, `sanitize-html`, `@types/sanitize-html` (Etapa 4). *(Criptografia AES-256-GCM e HMAC-SHA256 usam módulo nativo `node:crypto`, zero deps extras.)*
- **Banco, Auth, Realtime & Storage:**
  - Supabase Postgres (`supabase/migrations/`), Auth (email/senha + Google OAuth via `/auth/callback`), Supabase Realtime (`sgdi-mudancas-tempo-real`), Supabase Storage (buckets privados `contratos-pdf` e `entregaveis-projetos`).

### 1.2 Mapa de Pastas Existente & Responsabilidades
- `src/App.tsx`: Roteamento SPA com code-splitting (`lazy`) e `LayoutAutenticado` mantendo `SupabaseDataProvider` (WebSocket Realtime) montado entre rotas.
- `src/lib/autenticacao/provedor-autenticacao.tsx`: Sessão Supabase + sincronização automática em `public.usuarios`.
- `src/lib/provedor-dados/`: Fachada única (`ProvedorDadosApp` em `tipos.ts`), agregador Realtime (`provedor.tsx`) e hooks modulares em `hooks/` (`use-cartoes.ts`, `use-checklists.ts`, `use-comentarios.ts`, `use-cronometro.ts`, `use-usuarios.ts`, `use-perfil.ts`, `use-painel.ts`, `use-auditoria.ts`).
- `src/integracoes/supabase/cliente.ts`: Cliente tipado com suporte a chaves `sb_publishable_*`.
- `src/paginas/`: `autenticacao/`, `quadro/` (Kanban + Tabela + Detalhes + Checklists + Cronômetro), `dashboard/` (KPIs + módulos configuráveis + exportação CSV/PDF), `logs/`, `configuracoes/`.
- `src/componentes/`: Design System em `ui/` (Radix) e `base/`.
- `api_sgdi/src/`: Padrão `rotas/` → `controladores/` → `servicos/` + `middlewares/` (`autenticacao.ts`, `manipulador-erros.ts`, `formatador-json.ts`).

### 1.3 Suíte de Testes Existente (Baseline Obrigatório a Preservar)
- **Frontend (`npm test`):**
  - `src/App.test.tsx`
  - `src/paginas/dashboard/calculos-dashboard.test.ts`
  - `src/paginas/dashboard/exportador-dashboard.test.ts`
  - `src/paginas/logs/logs.test.ts`
- **API (`npm run api:test`):**
  - `api_sgdi/testes/checklist-api.test.ts`
  - `api_sgdi/testes/demandas.test.ts`
  - `api_sgdi/testes/usuarios.test.ts`

### 1.4 Matriz: Manter vs. Refatorar vs. Criar

| Categoria | Itens |
| :--- | :--- |
| **Manter** | Design System (`src/componentes/ui` e `base`), Auth/OAuth, arquitetura do `SupabaseDataProvider` + Realtime, motor Kanban (`@dnd-kit`), Tabela (`@tanstack/react-table`), Checklists/Comentários, Auditoria (`logs_auditoria`), estrutura em camadas da `api_sgdi/`, rotas `/api/demandas`, `/api/usuarios` e `/api/docs`. |
| **Refatorar** | `use-cronometro.ts` e `storage-local.ts` (migrar de `localStorage` para `registros_tempo` no Postgres), `cartoes` (vincular a `projetos` + colunas customizáveis + `fora_escopo` + `origem`), políticas RLS (remover `USING (true)` → `auth.uid()`), navegação (`barra-superior-quadro.tsx` → Sidebar), vocabulário de TI/Helpdesk (*"Demanda"*, *"SLA"*, *"Equipe de TI"*) → vocabulário FMS (*"Tarefa/Entregável"*, *"Prazo"*, *"Cliente/Projeto"*), `api_sgdi/src/app.ts` (CORS allowlist + `rawBody` + ajuste de `formatador-json.ts`), `api_sgdi/src/middlewares/autenticacao.ts` (+ `autenticarJwtSupabase`). |
| **Criar** | Módulos `Clientes`, `Projetos`, `Contratos`, `Templates`, `Radar de Rentabilidade`, motor PDF `@react-pdf/renderer`, buckets privados no Storage (Etapa 1); serviços/UI de IA com `@google/genai` (Etapa 2); criptografia AES-256-GCM + módulo GitHub/Webhooks (Etapa 3); módulo OAuth/Gmail + Central de E-mails (Etapa 4). |

### 1.5 Diagrama de Arquitetura Geral

```mermaid
flowchart TB
    subgraph Browser["Frontend SPA — Sistema_SGDI (React 18 + Vite :8080)"]
        UI["Páginas FMS: Dashboard, Clientes, Projetos, Kanban, Contratos, Templates, Settings"]
        IA_UI["UI IA: Planejador + Assistente de Contratos + PDF (@react-pdf/renderer)"]
        GH_UI["UI GitHub: Painel de Progresso + Badges Kanban"]
        GM_UI["UI Gmail: Central de E-mails (DOMPurify + iframe sandbox)"]
        PD["SupabaseDataProvider + TanStack Query + Realtime"]
    end

    subgraph Supabase["Supabase Cloud (Postgres + Auth + Storage + Realtime)"]
        Auth["Supabase Auth (JWT + Google Login)"]
        DB["Postgres + RLS (auth.uid())"]
        DB_SEC["Tabelas Backend-Only (service_role): integracoes_usuario, projeto_integracao_github, github_webhook_entregas"]
        Storage["Storage Privado: contratos-pdf, entregaveis-projetos"]
        RT["Supabase Realtime"]
    end

    subgraph Backend["Backend REST — api_sgdi (Express + TypeScript :3001)"]
        MW["Middlewares: CORS Allowlist, rawBody, autenticarJwtSupabase, rate-limit-ia, autenticarApiKey"]
        CRYPTO["criptografia.servico.ts (AES-256-GCM + AAD)"]
        SVC_IA["Serviços IA: gemini.servico, ia-planejamento, ia-contrato"]
        SVC_GH["Serviços GitHub: github.servico + Webhook HMAC-SHA256"]
        SVC_GM["Serviços Gmail: gmail.servico + mime.servico + sanitize-html"]
    end

    subgraph External["APIs Externas"]
        Gemini["Google Gemini API (@google/genai)"]
        GitHub["GitHub REST API & Webhooks"]
        Google["Google OAuth 2.0 & Gmail API v1"]
    end

    UI & IA_UI & GH_UI & GM_UI --> PD
    PD <-->|"JWT + RLS"| DB
    PD <-->|"WebSocket"| RT
    PD <-->|"Signed/Auth URLs"| Storage
    UI -->|"Login"| Auth

    IA_UI -->|"Bearer JWT (REST / SSE)"| MW
    GH_UI -->|"Bearer JWT"| MW
    GM_UI -->|"Bearer JWT"| MW

    MW --> SVC_IA & SVC_GH & SVC_GM
    MW -->|"getUser(jwt)"| Auth
    SVC_GH & SVC_GM --> CRYPTO
    CRYPTO <-->|"service_role"| DB_SEC
    SVC_IA & SVC_GH & SVC_GM <-->|"service_role"| DB
    SVC_GM -->|"Lê PDF Contrato"| Storage

    SVC_IA <-->|"HTTPS (GEMINI_API_KEY)"| Gemini
    SVC_GH <-->|"HTTPS (PAT/OAuth)"| GitHub
    GitHub -->|"POST Webhook + X-Hub-Signature-256"| MW
    SVC_GM <-->|"HTTPS (OAuth2 + MIME)"| Google
```

---

## 2. Fundação Compartilhada: Schema SQL, Segurança, `.env` e Middleware

Esta seção consolida **toda a infraestrutura compartilhada** entre as Etapas 1, 2, 3 e 4 para garantir zero contradições entre migrations, endpoints, variáveis de ambiente e contratos TypeScript.

### 2.1 Diagrama Entidade-Relacionamento Unificado (`erDiagram`)

```mermaid
erDiagram
    AUTH_USERS ||--o| USUARIOS : "sincroniza perfil/prestador"
    AUTH_USERS ||--o{ CLIENTES : "possui"
    AUTH_USERS ||--o{ PROJETOS : "possui"
    AUTH_USERS ||--o{ TEMPLATES : "possui"
    AUTH_USERS ||--o{ CONTRATOS : "possui"
    AUTH_USERS ||--o{ REGISTROS_TEMPO : "registra"
    AUTH_USERS ||--o{ ANEXOS : "envia"
    AUTH_USERS ||--o{ INTEGRACOES_USUARIO : "conecta (service_role)"
    AUTH_USERS ||--o{ LOGS_AUDITORIA : "audita"

    CLIENTES ||--o{ PROJETOS : "contrata"
    CLIENTES ||--o{ CONTRATOS : "firma"
    CLIENTES ||--o{ EMAILS_PROJETOS_VINCULOS : "troca threads"

    PROJETOS ||--o{ CARTOES : "contem tarefas"
    PROJETOS ||--o{ CONTRATOS : "vincula"
    PROJETOS ||--o{ REGISTROS_TEMPO : "acumula horas"
    PROJETOS ||--o| PROJETO_INTEGRACAO_GITHUB : "segredo webhook (service_role)"
    PROJETOS ||--o{ GITHUB_WEBHOOK_ENTREGAS : "idempotencia (service_role)"
    PROJETOS ||--o{ EMAILS_PROJETOS_VINCULOS : "associa threads"

    TEMPLATES ||--o{ CONTRATOS : "origina"

    CARTOES ||--o{ CHECKLISTS : "possui"
    CARTOES ||--o{ COMENTARIOS : "recebe"
    CARTOES ||--o{ REGISTROS_TEMPO : "cronometra"
    CHECKLISTS ||--o{ ITENS_CHECKLIST : "contem"

    CLIENTES {
        bigint id PK
        uuid id_usuario FK
        text nome
        text empresa
        text email
        text documento
        text status
    }

    PROJETOS {
        bigint id PK
        uuid id_usuario FK
        bigint id_cliente FK
        text titulo
        text status
        text tipo_cobranca
        numeric valor_total
        numeric valor_hora_meta
        numeric horas_estimadas
        date data_inicio
        date data_entrega
        jsonb colunas_config
        text github_repo_owner
        text github_repo_nome
        boolean github_sync_ativo
        jsonb github_resumo_cache
        uuid token_portal
    }

    CARTOES {
        bigint id PK
        uuid id_usuario FK
        bigint id_projeto FK
        text titulo
        text coluna
        text prioridade
        text complexidade
        numeric horas_estimadas
        boolean fora_escopo
        text origem
        int github_issue_number
        text github_issue_state
        boolean visivel_cliente
    }

    REGISTROS_TEMPO {
        bigint id PK
        uuid id_usuario FK
        bigint id_cartao FK
        bigint id_projeto FK
        timestamptz iniciado_em
        timestamptz finalizado_em
        int duracao_segundos
        boolean faturavel
    }

    CONTRATOS {
        bigint id PK
        uuid id_usuario FK
        bigint id_cliente FK
        bigint id_projeto FK
        bigint id_template FK
        text titulo
        text conteudo_markdown
        numeric valor
        text status
        text arquivo_pdf_path
        boolean gerado_por_ia
        jsonb metadados_ia
        uuid token_assinatura
    }

    TEMPLATES {
        bigint id PK
        uuid id_usuario FK
        text tipo
        text titulo
        text conteudo_texto
        jsonb estrutura_json
        text_array variaveis
    }

    INTEGRACOES_USUARIO {
        bigint id PK
        uuid id_usuario FK
        text provedor
        text tipo_credencial
        text conta_externa
        text access_token_enc
        text refresh_token_enc
        timestamptz token_expira_em
        timestamptz refresh_emitido_em
        text status
    }

    PROJETO_INTEGRACAO_GITHUB {
        bigint id_projeto PK
        uuid id_usuario FK
        bigint webhook_id
        text webhook_secret_enc
        text etag_issues
        boolean sincronizar_status_reverso
    }

    EMAILS_PROJETOS_VINCULOS {
        bigint id PK
        uuid id_usuario FK
        bigint id_cliente FK
        bigint id_projeto FK
        text gmail_thread_id
        text assunto
        timestamptz ultima_interacao_em
    }
```

### 2.2 Variáveis de Ambiente Unificadas (`.env.example`)

#### Frontend (`Sistema_SGDI/.env`)
```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
VITE_API_SGDI_URL=http://localhost:3001
```

#### Backend (`Sistema_SGDI/api_sgdi/.env`)
```env
# --- Base existente (api_sgdi/src/config/env.ts) ---
PORT=3001
NODE_ENV=development
API_KEY=sgdi_secret_token_integracao_externa_2026
SUPABASE_URL=https://seu-projeto.supabase.co
SUPABASE_KEY=sua_chave_anon_ou_publishable

# --- Fundação FMS & Segurança (Etapas 1 a 4) ---
SUPABASE_SERVICE_ROLE_KEY=eyJ...                     # Exclusiva backend (nunca no frontend)
FRONTEND_URL=http://localhost:8080                   # Porta real do vite.config.ts (redirects OAuth)
API_BASE_URL=http://localhost:3001                   # Base URL pública/local da api_sgdi
CORS_ORIGENS_PERMITIDAS=http://localhost:8080,http://localhost:5173
INTEGRACOES_MASTER_KEY=<64_hex_chars_32_bytes>       # Gerar: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# --- Etapa 2: Inteligência com IA (Gemini API) ---
GEMINI_API_KEY=sua_chave_ai_studio_aqui
GEMINI_MODEL_RAPIDO=gemini-3.5-flash-lite
GEMINI_MODEL_CONTRATO=gemini-3.8-flash
IA_TIMEOUT_MS=45000
IA_RATE_LIMIT_JANELA_MS=900000                       # 15 minutos
IA_RATE_LIMIT_MAX_ITERACAO=25                        # entrevista, explicar-clausula, refinar
IA_RATE_LIMIT_MAX_GERACAO=8                          # planejar-projeto, contrato/gerar

# --- Etapa 3: GitHub (Opcional no MVP Fine-grained PAT; obrigatório se ativar OAuth App) ---
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=

# --- Etapa 4: Gmail (Google Cloud OAuth 2.0 — Modo Testing) ---
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:3001/api/integracoes/gmail/callback
```

### 2.3 Segurança e Infraestrutura Compartilhada na `api_sgdi/`

1. **Cliente Admin Supabase (`api_sgdi/src/servicos/supabase.servico.ts`):**
   - Adicionar `obterClienteSupabaseAdmin()` inicializado com `config.supabaseServiceRoleKey` (`auth: { persistSession: false, autoRefreshToken: false }`).
   - Usado exclusivamente no servidor para: validar JWTs de usuário, ler/gravar tabelas protegidas (`integracoes_usuario`, `projeto_integracao_github`, `github_webhook_entregas`), processar webhooks do GitHub e ler PDFs de contratos do Storage para envio via Gmail.
2. **Tipagem Estendida do Express (`api_sgdi/src/tipos/express.d.ts`):**
   ```ts
   declare global {
     namespace Express {
       interface Request {
         usuarioId?: string;
         usuarioEmail?: string;
         rawBody?: Buffer;
       }
     }
   }
   export {};
   ```
3. **Middleware Unificado `autenticarJwtSupabase` (`api_sgdi/src/middlewares/autenticacao.ts`):**
   - Extrai `Authorization: Bearer <access_token>` (enviado pelo React via `sessao.access_token`).
   - Valida com `obterClienteSupabaseAdmin().auth.getUser(token)`.
   - Injeta `req.usuarioId = data.user.id` e `req.usuarioEmail = data.user.email`.
   - Em falha, responde `401` no envelope padrão do projeto: `{ sucesso: false, erro: 'Não autorizado', codigo_erro: 'NAO_AUTORIZADO', mensagem: '...', codigo_status: 401 }`.
   - Mantém `autenticarApiKey` intacto nas rotas `/api/demandas` e `/api/usuarios` (zero regressão).
4. **Hardening em `api_sgdi/src/app.ts` e `formatador-json.ts`:**
   - **CORS Allowlist:** substituir `origin: '*'` por função que valida contra `config.corsOrigensPermitidas` (split por vírgula), permitindo chamadas sem `Origin` (webhooks GitHub, Supertest, curl).
   - **Preservação de `req.rawBody`:** atualizar parser para:
     ```ts
     app.use(express.json({
       limit: '5mb',
       verify: (req, _res, buf) => {
         (req as Express.Request).rawBody = buf;
       },
     }));
     ```
   - **Exceções no `formatador-json.ts`:** não forçar `Content-Type: application/json` quando:
     - `req.path.startsWith('/docs') && !req.path.endsWith('.json')` (já existe);
     - `req.path === '/integracoes/gmail/callback'` (redirecionamento `302`);
     - `req.query.stream === 'true'` (SSE `text/event-stream; charset=utf-8`);
     - `req.path.includes('/anexos/')` (download binário).
5. **Criptografia em Repouso — AES-256-GCM (`api_sgdi/src/servicos/criptografia.servico.ts`):**
   - Implementada com módulo nativo `node:crypto` (zero dependências externas).
   - **Chave mestra:** `INTEGRACOES_MASTER_KEY` (32 bytes / 64 hex chars), validada no startup quando integrações estiverem ativas.
   - **IV:** 12 bytes (96 bits) aleatórios por operação (`crypto.randomBytes(12)`).
   - **AAD (Additional Authenticated Data):** `Buffer.from(`${idUsuario}:${contexto}`)` (ex.: `uuid:github`, `uuid:gmail`, `uuid:github_webhook:42`) — impede *ciphertext transplant* entre contas ou provedores.
   - **AuthTag:** 16 bytes (128 bits) verificados na descriptografia.
   - **Formato persistido:** `v1:<iv_base64>:<authTag_base64>:<ciphertext_base64>` (prefixo `v1:` habilita rotação futura de chave).

### 2.4 Catálogo Canônico de Variáveis de Interpolação (`src/lib/interpolador-template.ts`)
Compartilhado por **Etapa 1 (Templates/Contratos)**, **Etapa 2 (Contratos com IA)** e **Etapa 4 (Templates de E-mail)**. Motor 100% determinístico via regex `/\{\{([a-z0-9_.]+)\}\}/g` (**nunca** `eval` ou `new Function`):

| Grupo | Variáveis Canônicas | Origem |
| :--- | :--- | :--- |
| **Cliente** | `{{cliente.nome}}`, `{{cliente.empresa}}`, `{{cliente.documento}}`, `{{cliente.email}}`, `{{cliente.telefone}}`, `{{cliente.endereco}}` | `public.clientes` |
| **Projeto** | `{{projeto.titulo}}`, `{{projeto.descricao}}`, `{{projeto.valor_total}}`, `{{projeto.data_inicio}}`, `{{projeto.data_entrega}}`, `{{projeto.horas_estimadas}}` | `public.projetos` |
| **Prestador** | `{{prestador.nome}}`, `{{prestador.documento}}`, `{{prestador.email}}`, `{{prestador.telefone}}`, `{{prestador.endereco}}`, `{{prestador.cidade}}`, `{{prestador.uf}}` | `public.usuarios` |
| **Contrato** | `{{contrato.valor}}`, `{{contrato.data_atual}}`, `{{contrato.cidade_foro}}` | `public.contratos` / runtime |

> **Comportamento:** retorna `{ textoRenderizado, variaveisPendentes: string[], variaveisEncontradas: string[] }`. Campos numéricos/monetários são formatados em `pt-BR` (`R$ 4.500,00`) e datas em `dd/MM/yyyy`.

### 2.5 Esquema SQL Unificado & Cronograma de Migrations (`supabase/migrations/`)

#### Migration 01 — `20261205_01_fundacao_fms.sql` (Etapa 1)
```sql
-- ==============================================================================
-- MIGRATION 01: FUNDAÇÃO FMS (Clientes, Projetos, Templates, Contratos,
--               Registros de Tempo, Anexos, Storage, Realtime e RLS Real)
-- ==============================================================================

-- 1. PERFIL DO PRESTADOR EM USUARIOS (para {{prestador.*}})
ALTER TABLE public.usuarios
  ADD COLUMN IF NOT EXISTS documento TEXT,
  ADD COLUMN IF NOT EXISTS telefone TEXT,
  ADD COLUMN IF NOT EXISTS endereco TEXT,
  ADD COLUMN IF NOT EXISTS cidade TEXT,
  ADD COLUMN IF NOT EXISTS uf TEXT,
  ADD COLUMN IF NOT EXISTS tipo_prestador TEXT DEFAULT 'PF' CHECK (tipo_prestador IN ('PF', 'PJ'));

-- 2. CLIENTES
CREATE TABLE IF NOT EXISTS public.clientes (
  id BIGSERIAL PRIMARY KEY,
  id_usuario UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  empresa TEXT,
  email TEXT NOT NULL,
  telefone TEXT,
  documento TEXT, -- CPF ou CNPJ
  endereco TEXT,
  status TEXT NOT NULL DEFAULT 'ativo' CHECK (status IN ('lead', 'ativo', 'pausado', 'arquivado')),
  notas TEXT NOT NULL DEFAULT '',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
CREATE INDEX IF NOT EXISTS idx_clientes_usuario_status ON public.clientes (id_usuario, status);
CREATE INDEX IF NOT EXISTS idx_clientes_email ON public.clientes (id_usuario, lower(email));

-- 3. PROJETOS
CREATE TABLE IF NOT EXISTS public.projetos (
  id BIGSERIAL PRIMARY KEY,
  id_usuario UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  id_cliente BIGINT NOT NULL REFERENCES public.clientes(id) ON DELETE RESTRICT,
  titulo TEXT NOT NULL,
  descricao TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'em_andamento'
    CHECK (status IN ('lead', 'proposta', 'em_andamento', 'revisao', 'pausado', 'concluido', 'cancelado')),
  tipo_cobranca TEXT NOT NULL DEFAULT 'fixo' CHECK (tipo_cobranca IN ('fixo', 'hora', 'recorrente')),
  valor_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  valor_hora_meta NUMERIC(10,2) NOT NULL DEFAULT 0,
  horas_estimadas NUMERIC(8,2) NOT NULL DEFAULT 0,
  data_inicio DATE,
  data_entrega DATE,
  colunas_config JSONB NOT NULL DEFAULT '[
    {"id":"todo","label":"A fazer","icon":"circle-dashed"},
    {"id":"in-progress","label":"Em andamento","icon":"progress"},
    {"id":"done","label":"Concluído","icon":"circle-check"}
  ]'::jsonb,
  -- Preparação não-sensível Etapa 3 (GitHub — segredos ficam em projeto_integracao_github)
  github_repo_owner TEXT,
  github_repo_nome TEXT,
  github_repo_url TEXT,
  github_branch_padrao TEXT NOT NULL DEFAULT 'main',
  github_sync_ativo BOOLEAN NOT NULL DEFAULT false,
  github_ultimo_sync_em TIMESTAMPTZ,
  github_resumo_cache JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Preparação Fase 2 (Portal do Cliente)
  token_portal UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  portal_ativo BOOLEAN NOT NULL DEFAULT false,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
CREATE INDEX IF NOT EXISTS idx_projetos_usuario_cliente ON public.projetos (id_usuario, id_cliente);
CREATE INDEX IF NOT EXISTS idx_projetos_status ON public.projetos (id_usuario, status);
CREATE INDEX IF NOT EXISTS idx_projetos_github_repo
  ON public.projetos (github_repo_owner, github_repo_nome)
  WHERE github_repo_owner IS NOT NULL;

-- 4. TEMPLATES (Projetos, Checklists, Contratos, Propostas e E-mails)
CREATE TABLE IF NOT EXISTS public.templates (
  id BIGSERIAL PRIMARY KEY,
  id_usuario UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL CHECK (tipo IN ('projeto', 'checklist', 'contrato', 'proposta', 'email')),
  titulo TEXT NOT NULL,
  descricao TEXT NOT NULL DEFAULT '',
  conteudo_texto TEXT NOT NULL DEFAULT '',
  estrutura_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  variaveis TEXT[] NOT NULL DEFAULT '{}',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
CREATE INDEX IF NOT EXISTS idx_templates_usuario_tipo ON public.templates (id_usuario, tipo);

-- 5. CONTRATOS
CREATE TABLE IF NOT EXISTS public.contratos (
  id BIGSERIAL PRIMARY KEY,
  id_usuario UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  id_cliente BIGINT NOT NULL REFERENCES public.clientes(id) ON DELETE RESTRICT,
  id_projeto BIGINT REFERENCES public.projetos(id) ON DELETE SET NULL,
  id_template BIGINT REFERENCES public.templates(id) ON DELETE SET NULL,
  titulo TEXT NOT NULL,
  conteudo_markdown TEXT NOT NULL DEFAULT '',
  valor NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'rascunho'
    CHECK (status IN ('rascunho', 'enviado', 'visualizado', 'assinado', 'recusado', 'cancelado')),
  arquivo_pdf_path TEXT,
  -- Preparação Etapa 2 (IA)
  gerado_por_ia BOOLEAN NOT NULL DEFAULT false,
  metadados_ia JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Preparação Fase 2 (Aceite Digital)
  token_assinatura UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  assinado_em TIMESTAMPTZ,
  assinatura_nome TEXT,
  assinatura_ip TEXT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
CREATE INDEX IF NOT EXISTS idx_contratos_usuario_projeto ON public.contratos (id_usuario, id_projeto);
CREATE INDEX IF NOT EXISTS idx_contratos_cliente ON public.contratos (id_usuario, id_cliente);

-- 6. REGISTROS DE TEMPO (substitui localStorage do cronômetro)
CREATE TABLE IF NOT EXISTS public.registros_tempo (
  id BIGSERIAL PRIMARY KEY,
  id_usuario UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  id_cartao BIGINT NOT NULL REFERENCES public.cartoes(id) ON DELETE CASCADE,
  id_projeto BIGINT REFERENCES public.projetos(id) ON DELETE CASCADE,
  iniciado_em TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  finalizado_em TIMESTAMPTZ, -- NULL enquanto cronômetro está rodando
  duracao_segundos INTEGER NOT NULL DEFAULT 0 CHECK (duracao_segundos >= 0),
  motivo_pausa TEXT,
  tipo TEXT NOT NULL DEFAULT 'sessao' CHECK (tipo IN ('sessao', 'pausa', 'conclusao', 'manual')),
  faturavel BOOLEAN NOT NULL DEFAULT true,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
CREATE INDEX IF NOT EXISTS idx_registros_tempo_cartao ON public.registros_tempo (id_cartao, iniciado_em DESC);
CREATE INDEX IF NOT EXISTS idx_registros_tempo_projeto ON public.registros_tempo (id_projeto, faturavel);
CREATE INDEX IF NOT EXISTS idx_registros_tempo_ativo ON public.registros_tempo (id_usuario) WHERE finalizado_em IS NULL;

-- 7. ANEXOS (metadados para Supabase Storage)
CREATE TABLE IF NOT EXISTS public.anexos (
  id BIGSERIAL PRIMARY KEY,
  id_usuario UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entidade_tipo TEXT NOT NULL CHECK (entidade_tipo IN ('projeto', 'cartao', 'contrato', 'cliente')),
  entidade_id BIGINT NOT NULL,
  nome_arquivo TEXT NOT NULL,
  mime_type TEXT,
  tamanho_bytes BIGINT,
  bucket TEXT NOT NULL DEFAULT 'entregaveis-projetos',
  storage_path TEXT NOT NULL,
  visivel_cliente BOOLEAN NOT NULL DEFAULT false,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
CREATE INDEX IF NOT EXISTS idx_anexos_entidade ON public.anexos (entidade_tipo, entidade_id);

-- 8. ALTERAÇÕES RETROCOMPATÍVEIS EM TABELAS EXISTENTES
ALTER TABLE public.cartoes
  ADD COLUMN IF NOT EXISTS id_projeto BIGINT REFERENCES public.projetos(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS complexidade TEXT NOT NULL DEFAULT 'medium'
    CHECK (complexidade IN ('low', 'medium', 'high', 'very-high')),
  ADD COLUMN IF NOT EXISTS horas_estimadas NUMERIC(6,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fora_escopo BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS origem TEXT NOT NULL DEFAULT 'manual'
    CHECK (origem IN ('manual', 'ia', 'github', 'template')),
  ADD COLUMN IF NOT EXISTS visivel_cliente BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS aprovacao_cliente TEXT NOT NULL DEFAULT 'nao_requerida'
    CHECK (aprovacao_cliente IN ('nao_requerida', 'pendente', 'aprovado', 'ajustes')),
  -- Preparação Etapa 3 (GitHub)
  ADD COLUMN IF NOT EXISTS github_issue_id BIGINT,
  ADD COLUMN IF NOT EXISTS github_issue_number INTEGER,
  ADD COLUMN IF NOT EXISTS github_issue_url TEXT,
  ADD COLUMN IF NOT EXISTS github_issue_state TEXT CHECK (github_issue_state IN ('open', 'closed')),
  ADD COLUMN IF NOT EXISTS github_pr_number INTEGER,
  ADD COLUMN IF NOT EXISTS github_pr_url TEXT,
  ADD COLUMN IF NOT EXISTS github_labels TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS github_milestone TEXT,
  ADD COLUMN IF NOT EXISTS github_synced_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS github_remote_updated_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_cartoes_projeto_coluna ON public.cartoes (id_projeto, coluna, posicao);
CREATE UNIQUE INDEX IF NOT EXISTS uq_cartoes_projeto_github_issue
  ON public.cartoes (id_projeto, github_issue_number)
  WHERE github_issue_number IS NOT NULL;

ALTER TABLE public.comentarios
  ADD COLUMN IF NOT EXISTS visivel_cliente BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS autor_externo_nome TEXT;

-- 9. BACKFILL + ENDURECIMENTO DE RLS REAL (auth.uid())
-- Nota operacional: antes de executar em ambiente com dados legados onde id_usuario IS NULL,
-- rodar: UPDATE public.<tabela> SET id_usuario = '<UUID_OWNER>' WHERE id_usuario IS NULL;

-- Remover políticas antigas permissivas USING (true)
DROP POLICY IF EXISTS "Permitir acesso completo a usuarios" ON public.usuarios;
DROP POLICY IF EXISTS "Permitir acesso completo a cartoes" ON public.cartoes;
DROP POLICY IF EXISTS "Permitir acesso completo a comentarios" ON public.comentarios;
DROP POLICY IF EXISTS "Permitir acesso completo a checklists" ON public.checklists;
DROP POLICY IF EXISTS "Permitir acesso completo a itens_checklist" ON public.itens_checklist;
DROP POLICY IF EXISTS "Permitir leitura de logs para usuarios autenticados" ON public.logs_auditoria;
DROP POLICY IF EXISTS "Permitir insercao de logs para usuarios autenticados" ON public.logs_auditoria;

-- Habilitar RLS nas novas tabelas
ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projetos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contratos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registros_tempo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anexos ENABLE ROW LEVEL SECURITY;

-- Políticas de dono (id_usuario = auth.uid())
CREATE POLICY "dono_usuarios" ON public.usuarios FOR ALL TO authenticated
  USING (id_usuario = auth.uid()) WITH CHECK (id_usuario = auth.uid());
CREATE POLICY "dono_clientes" ON public.clientes FOR ALL TO authenticated
  USING (id_usuario = auth.uid()) WITH CHECK (id_usuario = auth.uid());
CREATE POLICY "dono_projetos" ON public.projetos FOR ALL TO authenticated
  USING (id_usuario = auth.uid()) WITH CHECK (id_usuario = auth.uid());
CREATE POLICY "dono_templates" ON public.templates FOR ALL TO authenticated
  USING (id_usuario = auth.uid()) WITH CHECK (id_usuario = auth.uid());
CREATE POLICY "dono_contratos" ON public.contratos FOR ALL TO authenticated
  USING (id_usuario = auth.uid()) WITH CHECK (id_usuario = auth.uid());
CREATE POLICY "dono_registros_tempo" ON public.registros_tempo FOR ALL TO authenticated
  USING (id_usuario = auth.uid()) WITH CHECK (id_usuario = auth.uid());
CREATE POLICY "dono_anexos" ON public.anexos FOR ALL TO authenticated
  USING (id_usuario = auth.uid()) WITH CHECK (id_usuario = auth.uid());
CREATE POLICY "dono_cartoes" ON public.cartoes FOR ALL TO authenticated
  USING (id_usuario = auth.uid()) WITH CHECK (id_usuario = auth.uid());
CREATE POLICY "dono_logs_auditoria" ON public.logs_auditoria FOR ALL TO authenticated
  USING (id_usuario = auth.uid()) WITH CHECK (id_usuario = auth.uid());

-- Tabelas-filhas validadas via EXISTS na tabela pai
CREATE POLICY "dono_checklists" ON public.checklists FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.cartoes c WHERE c.id = checklists.id_cartao AND c.id_usuario = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.cartoes c WHERE c.id = checklists.id_cartao AND c.id_usuario = auth.uid()));

CREATE POLICY "dono_itens_checklist" ON public.itens_checklist FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.checklists ch
    JOIN public.cartoes c ON c.id = ch.id_cartao
    WHERE ch.id = itens_checklist.id_checklist AND c.id_usuario = auth.uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.checklists ch
    JOIN public.cartoes c ON c.id = ch.id_cartao
    WHERE ch.id = itens_checklist.id_checklist AND c.id_usuario = auth.uid()
  ));

CREATE POLICY "dono_comentarios" ON public.comentarios FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.cartoes c WHERE c.id = comentarios.id_cartao AND c.id_usuario = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.cartoes c WHERE c.id = comentarios.id_cartao AND c.id_usuario = auth.uid()));

-- 10. STORAGE BUCKETS PRIVADOS (contratos-pdf e entregaveis-projetos)
INSERT INTO storage.buckets (id, name, public)
VALUES ('contratos-pdf', 'contratos-pdf', false), ('entregaveis-projetos', 'entregaveis-projetos', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "dono_storage_objetos" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id IN ('contratos-pdf', 'entregaveis-projetos') AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id IN ('contratos-pdf', 'entregaveis-projetos') AND (storage.foldername(name))[1] = auth.uid()::text);

-- 11. SUPABASE REALTIME
ALTER PUBLICATION supabase_realtime ADD TABLE
  public.clientes, public.projetos, public.contratos, public.templates, public.registros_tempo;
```

#### Migration 02 — `20261210_02_rpc_planejamento_ia.sql` (Etapa 2)
Cria a função transacional `public.aplicar_planejamento_ia(p_id_projeto BIGINT, p_tarefas JSONB, p_atualizar_horas_projeto BOOLEAN DEFAULT true)` (`SECURITY INVOKER`, respeitando RLS + checando explicitamente `projetos.id_usuario = auth.uid()`), inserindo em uma única transação:
1. Cartões em `public.cartoes` com `origem = 'ia'`, `id_projeto`, `coluna = 'todo'`, `prioridade`, `complexidade`, `horas_estimadas`, `data_vencimento` e `posicao` sequencial;
2. Checklists em `public.checklists` e itens em `public.itens_checklist`;
3. Atualização opcional de `public.projetos.horas_estimadas`;
4. Registro em `public.logs_auditoria` (`entidade = 'IA'`, `acao = 'IA_PLANEJAMENTO'`).

#### Migration 03 — `20261215_03_integracoes_github.sql` (Etapa 3)
```sql
-- Tabela compartilhada de credenciais externas (GitHub e Gmail) — BACKEND ONLY
CREATE TABLE IF NOT EXISTS public.integracoes_usuario (
  id BIGSERIAL PRIMARY KEY,
  id_usuario UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provedor TEXT NOT NULL CHECK (provedor IN ('github', 'gmail')),
  tipo_credencial TEXT NOT NULL DEFAULT 'oauth' CHECK (tipo_credencial IN ('pat', 'oauth')),
  conta_externa TEXT,               -- ex.: '@devfreela' ou 'dev@gmail.com'
  conta_externa_id TEXT,            -- GitHub user id ou Google sub
  access_token_enc TEXT NOT NULL,   -- AES-256-GCM (v1:iv:tag:cipher)
  refresh_token_enc TEXT,           -- AES-256-GCM (Gmail OAuth)
  token_expira_em TIMESTAMPTZ,
  refresh_emitido_em TIMESTAMPTZ,   -- Controle da janela de 7 dias (Google Testing)
  escopos TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'expirado', 'revogado', 'erro')),
  ultimo_erro TEXT,
  metadados JSONB NOT NULL DEFAULT '{}'::jsonb,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (id_usuario, provedor)
);
CREATE INDEX IF NOT EXISTS idx_integracoes_usuario_user_prov
  ON public.integracoes_usuario (id_usuario, provedor);
ALTER TABLE public.integracoes_usuario ENABLE ROW LEVEL SECURITY;
-- SEM políticas para anon/authenticated: acesso exclusivo via service_role na api_sgdi/.

-- Controle e segredo HMAC do webhook por projeto — BACKEND ONLY (nunca expõe secret ao frontend!)
CREATE TABLE IF NOT EXISTS public.projeto_integracao_github (
  id_projeto BIGINT PRIMARY KEY REFERENCES public.projetos(id) ON DELETE CASCADE,
  id_usuario UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  webhook_id BIGINT,
  webhook_secret_enc TEXT,          -- AES-256-GCM (v1:iv:tag:cipher)
  etag_issues TEXT,                 -- Conditional Requests (304 Not Modified)
  sincronizar_status_reverso BOOLEAN NOT NULL DEFAULT false,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
ALTER TABLE public.projeto_integracao_github ENABLE ROW LEVEL SECURITY;
-- SEM políticas para anon/authenticated: acesso exclusivo via service_role na api_sgdi/.

-- Idempotência de entregas de Webhooks GitHub — BACKEND ONLY
CREATE TABLE IF NOT EXISTS public.github_webhook_entregas (
  delivery_id TEXT PRIMARY KEY,
  id_projeto BIGINT REFERENCES public.projetos(id) ON DELETE CASCADE,
  evento TEXT NOT NULL,
  recebido_em TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
ALTER TABLE public.github_webhook_entregas ENABLE ROW LEVEL SECURITY;
```

#### Migration 04 — `20261220_04_integracao_gmail.sql` (Etapa 4)
```sql
CREATE TABLE IF NOT EXISTS public.emails_projetos_vinculos (
  id BIGSERIAL PRIMARY KEY,
  id_usuario UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  id_cliente BIGINT REFERENCES public.clientes(id) ON DELETE CASCADE,
  id_projeto BIGINT REFERENCES public.projetos(id) ON DELETE SET NULL,
  gmail_thread_id TEXT NOT NULL,
  assunto TEXT,
  ultima_interacao_em TIMESTAMPTZ,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (id_usuario, gmail_thread_id)
);
CREATE INDEX IF NOT EXISTS idx_emails_vinculos_projeto ON public.emails_projetos_vinculos (id_projeto);
CREATE INDEX IF NOT EXISTS idx_emails_vinculos_cliente ON public.emails_projetos_vinculos (id_cliente);

ALTER TABLE public.emails_projetos_vinculos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "dono_emails_vinculos" ON public.emails_projetos_vinculos
  FOR ALL TO authenticated
  USING (id_usuario = auth.uid()) WITH CHECK (id_usuario = auth.uid());
```

---

## 3. Etapa 1 — Fundação FMS

**Objetivo:** Transformar o `Sistema_SGDI` na base completa de um Freelance Management System pessoal e de portfólio, com isolamento de dados real (`auth.uid()`), gestão de Clientes/Projetos/Contratos/Templates, cronômetro persistido no Supabase e Radar de Rentabilidade.

### 3.1 Migração do Cronômetro (`localStorage` → `registros_tempo`)
- **Deprecar `localStorage` como fonte de verdade:** remover dependência de `SUPABASE_METADATA_KEY` (`supabase-card-metadata-v1`) e `DEFAULT_DEMO_METADATA` em `src/lib/provedor-dados/storage-local.ts`.
- **Refatorar `src/lib/provedor-dados/hooks/use-cronometro.ts`:**
  - `useStartTaskTimer` / `useResumeTaskTimer`: encerra eventual sessão aberta do mesmo cartão e faz `INSERT` em `registros_tempo` (`finalizado_em = NULL`, `id_projeto` herdado do cartão).
  - `usePauseTaskTimer` / `useStopTaskTimer`: calcula `duracao_segundos = EXTRACT(EPOCH FROM now() - iniciado_em)` e executa `UPDATE` preenchendo `finalizado_em = now()`, `motivo_pausa`.
  - `useUpdateTaskComplexity`: persiste `cartoes.complexidade` e `cartoes.horas_estimadas` diretamente no Postgres.
  - `useCards` / `useCard`: agregam `registros_tempo` por `id_cartao` (e por `id_projeto`) preservando compatibilidade com `widget-cronometro-cartao.tsx`.

### 3.2 Radar de Rentabilidade & Detecção de Scope Creep (`src/lib/rentabilidade.ts`)
Módulo de cálculo puro (sem efeitos colaterais, 100% coberto por Vitest):
- `horas_realizadas = SUM(duracao_segundos) / 3600` (somando tempo decorrido da sessão ativa se `finalizado_em IS NULL`).
- `horas_fora_escopo = SUM(duracao_segundos WHERE cartao.fora_escopo = true) / 3600`.
- `valor_hora_real`:
  - `tipo_cobranca === 'fixo'`: `horas_realizadas > 0 ? valor_total / horas_realizadas : valor_hora_meta`.
  - `tipo_cobranca === 'hora'`: `valor_hora_meta` (e `faturamento_acumulado = horas_faturaveis * valor_hora_meta`).
  - `tipo_cobranca === 'recorrente'`: `horas_realizadas_mes > 0 ? valor_total / horas_realizadas_mes : valor_hora_meta`.
- `consumo_horas_pct = horas_estimadas > 0 ? (horas_realizadas / horas_estimadas) * 100 : 0`.
- **Alertas automáticos na UI:**
  - 🟢 *Saudável*: `consumo_horas_pct < 80%`, `valor_hora_real >= valor_hora_meta` e `horas_fora_escopo === 0`.
  - 🟡 *Atenção*: `consumo_horas_pct >= 80%` ou `valor_hora_real < valor_hora_meta`.
  - 🔴 *Crítico / Scope Creep*: `consumo_horas_pct > 100%` ou `horas_fora_escopo > 0` (sugerindo renegociação ou aditivo contratual).

### 3.3 Navegação, Rotas SPA, Hooks e Motor de Contratos/PDF
- **Layout & Sidebar (`src/componentes/layout/`):**
  - Criar `layout-app.tsx` + `sidebar-navegacao.tsx` (colapsável em desktop, drawer em mobile), transformando `barra-superior-quadro.tsx` em cabeçalho contextual (breadcrumb, busca rápida, ação primária).
- **Rotas SPA em `src/App.tsx`:**
  - `/dashboard`: Visão executiva FMS (projetos ativos, valor contratado, valor/hora efetivo médio, tarefas críticas/`fora_escopo`, entregas da semana).
  - `/clientes` e `/clientes/:clienteId`: CRM leve (lista filtrável por status, ficha completa com projetos, contratos, notas e *slot* para aba **E-mails** da Etapa 4).
  - `/projetos`: Cards/lista de projetos com barra de progresso, prazo e selo do Radar de Rentabilidade.
  - `/projetos/:projetoId`: **Hub do Projeto** com abas:
    1. **Quadro Kanban / Lista** (reaproveita `ColunasQuadro` e `TabelaDemandas` filtrados por `id_projeto`, colunas customizáveis via `projetos.colunas_config` + toggle `fora_escopo`);
    2. **Rentabilidade & Tempo** (Radar de Rentabilidade + tabela de `registros_tempo`);
    3. **Contratos** (contratos vinculados + atalho para criar/exportar);
    4. **Arquivos** (upload/download autenticado em `entregaveis-projetos`);
    5. *Slots* prontos para **GitHub** (Etapa 3) e **E-mails** (Etapa 4).
  - `/board` e `/board/:cardId`: mantidos como visão global *"Todas as Tarefas"* (filtrável por projeto/cliente) para zero regressão.
  - `/contratos`, `/contratos/novo` e `/contratos/:contratoId`: CRUD de contratos, interpolação determinística via `interpolador-template.ts`, editor Markdown + preview e exportação PDF.
  - `/templates`: Biblioteca de templates de **Projetos** (instancia `colunas_config` + cartões `origem = 'template'` + checklists em 1 clique), **Checklists**, **Contratos** e (Etapa 4) **E-mails**.
  - `/logs` e `/settings`: mantidos e expandidos com entidades FMS (`Cliente`, `Projeto`, `Contrato`, `Template`), dados do prestador (`{{prestador.*}}`) e aba **Integrações** (Etapas 3 e 4).
- **Novos Hooks (`src/lib/provedor-dados/hooks/`):**
  - `use-clientes.ts`, `use-projetos.ts` (incluindo `useCriarProjetoDeTemplate`), `use-contratos.ts`, `use-templates.ts`, `use-anexos.ts`.
  - Refatoração de `use-cartoes.ts` e `use-cronometro.ts`, adicionando `clientes`, `projetos`, `contratos`, `templates` e `registros_tempo` ao Realtime de `provedor.tsx`.
- **Motor de Exportação PDF de Contratos (`src/componentes/contratos/DocumentoContratoPDF.tsx`):**
  - Usa **`@react-pdf/renderer`** carregado sob demanda via dynamic `import()` (não impacta o bundle inicial).
  - Gera PDF A4 vetorial com texto selecionável, margens `2.5cm`, cabeçalho discreto, rodapé `Página X de Y`, e **`wrap={false}` no bloco de assinaturas** (impede quebra de página entre texto e linha de assinatura).
  - Botão opcional **"Salvar PDF no Projeto"** envia o Blob para o bucket privado `contratos-pdf` (`{auth.uid()}/{contrato_id}/contrato-vN.pdf`) e atualiza `contratos.arquivo_pdf_path` (habilitando anexo automático de 1 clique no Gmail na Etapa 4!).
  - Botão secundário *"Imprimir"* usa `@media print` como fallback leve.

### 3.4 Definition of Done & Testes (Etapa 1)
- **DoD:**
  1. Migration `01_fundacao_fms.sql` aplicada com RLS real (`auth.uid()`) ativa em todas as tabelas e buckets privados criados.
  2. Zero uso de `localStorage` para cronômetro/complexidade; tempo salvo em `registros_tempo` refletindo no Radar de Rentabilidade.
  3. Fluxo E2E funcional: criar Cliente → criar Projeto (do zero ou via Template) → gerenciar tarefas no Kanban com colunas customizáveis, cronômetro e `fora_escopo` → gerar Contrato via Template e exportar PDF vetorial.
  4. Middleware `autenticarJwtSupabase` pronto e testado na `api_sgdi/`.
  5. `npm run build`, `npm run lint`, `npm test` e `npm run api:test` passando 100%.
- **Testes novos (Vitest co-localizados):**
  - `src/lib/rentabilidade.test.ts`: valor/hora real (fixo, hora, recorrente), consumo %, detecção de scope creep, divisão por zero.
  - `src/lib/interpolador-template.test.ts`: interpolação `{{cliente.*}}`, `{{projeto.*}}`, `{{prestador.*}}`, listagem de `variaveisPendentes`, preservação no modo template.
  - Atualização de `src/paginas/dashboard/calculos-dashboard.test.ts`, `exportador-dashboard.test.ts` e `src/App.test.tsx` (novas rotas protegidas).

---

## 4. Etapa 2 — Inteligência com IA (Gemini API)

**Objetivo:** Adicionar duas capacidades de IA de alto valor prático e portfólio via backend seguro `api_sgdi/`: **(A) Planejamento Automático de Projeto** e **(B) Gerador de Contratos por Entrevista Guiada** pensado para freelancers leigos em direito.

### 4.1 Arquitetura Segura no Backend (`api_sgdi/`)
- **Pacotes:** `@google/genai` (SDK oficial), `zod` (validação + `z.toJSONSchema` para Structured Outputs) e `express-rate-limit`.
- **Estrutura em `api_sgdi/src/`:**
  ```text
  api_sgdi/src/
  ├── config/env.ts                  # GEMINI_*, IA_*, CORS_ORIGENS_PERMITIDAS
  ├── middlewares/
  │   ├── autenticacao.ts            # autenticarJwtSupabase + autenticarApiKey
  │   └── rate-limit-ia.ts           # Rate limiter por req.usuarioId (fallback IP)
  ├── esquemas/ia.esquemas.ts        # Schemas Zod (entrada + saída Structured Output)
  ├── prompts/
  │   ├── planejamento.prompt.ts     # System prompts + delimitadores anti-injection
  │   └── contrato.prompt.ts         # System prompts (entrevista, cláusula, geração, refino)
  ├── servicos/
  │   ├── gemini.servico.ts          # Wrapper injetável @google/genai (JSON, stream, retry, timeout)
  │   ├── ia-planejamento.servico.ts # Orquestração + pós-processador determinístico datas/horas
  │   └── ia-contrato.servico.ts     # Entrevista, explicação leiga, geração e refinamento
  ├── controladores/ia.controlador.ts
  └── rotas/ia.rotas.ts              # Montado em rotas/index.ts sob /api/ia
  ```
- **Modelos Gemini & Controle de Custos:**
  > Modelos legados `gemini-2.5-*` foram descontinuados/roteados pela Google para a família **Gemini 3.x**. Todos os IDs ficam externalizados via `.env` para troca sem deploy.

  | Caso de Uso | Modelo Padrão (`.env`) | `temperature` | `thinkingConfig` | `maxOutputTokens` | Justificativa |
  | :--- | :--- | :---: | :--- | :---: | :--- |
  | Entrevista de contrato (próxima pergunta) | `GEMINI_MODEL_RAPIDO` (`gemini-3.5-flash-lite`) | `0.25` | `thinkingLevel: 'minimal'` | `1.500` | Resposta sub-segundo no wizard |
  | Modo "Entenda essa cláusula" | `GEMINI_MODEL_RAPIDO` (`gemini-3.5-flash-lite`) | `0.30` | `thinkingLevel: 'minimal'` | `1.200` | Explicação leiga rápida sob demanda |
  | Planejamento automático de projeto | `GEMINI_MODEL_RAPIDO` (`gemini-3.5-flash-lite`) | `0.20` | `thinkingLevel: 'low'` | `6.000` | Alta aderência a JSON Schema complexo |
  | Geração completa da minuta contratual | `GEMINI_MODEL_CONTRATO` (`gemini-3.8-flash`) | `0.20` | `thinkingLevel: 'medium'` | `8.192` | Maior coerência jurídica em PT-BR |
  | Refinamento conversacional do contrato | `GEMINI_MODEL_CONTRATO` (`gemini-3.8-flash`) | `0.20` | `thinkingLevel: 'low'` | `6.000` | Preserva numeração + detecta riscos |

- **Proteções & Observabilidade:**
  1. **Rate limit duplo (`rate-limit-ia.ts`):** chave `req.usuarioId ?? req.ip` — `25 req / 15 min` em iterações leves e `8 req / 15 min` em gerações pesadas (`429` + `Retry-After`).
  2. **Limites de payload (Zod):** `descricao` máx. `8.000` chars; `contrato_markdown` máx. `30.000` chars; `historico` máx. `20` turnos.
  3. **Timeout & Retry seletivo:** `AbortSignal.timeout(config.iaTimeoutMs)` + até 2 retries exponenciais (`800ms`, `2000ms`) apenas para `429` / `503` / `ECONNRESET`.
  4. **Telemetria sem vazar PII:** extrair `response.usageMetadata` e registrar em `logs_auditoria` (`entidade = 'IA'`, sem CPF/dados sensíveis) e em `contratos.metadados_ia` (`modelo`, `tokens_total`, `gerado_em`, `respostas_entrevista`).
  5. **Privacidade (documentar no README):** no Free Tier do AI Studio, prompts podem ser usados pela Google; ao ativar Paid Tier (PAYG — centavos/mês para uso pessoal), dados deixam de ser usados para treinamento.
- **Códigos de Erro Estruturados (`codigo_erro`):** `PAYLOAD_INVALIDO` (`400`), `NAO_AUTORIZADO` (`401`), `IA_RESPOSTA_BLOQUEADA` / `IA_SCHEMA_INVALIDO` (`422`), `LIMITE_REQUISICOES_EXCEDIDO` / `GEMINI_QUOTA_EXCEDIDA` (`429`), `GEMINI_INDISPONIVEL` (`502`), `GEMINI_TIMEOUT` (`504`).

### 4.2 Endpoints REST, Payloads e Structured Outputs (`/api/ia/*`)
Todos exigem `autenticarJwtSupabase` (`Authorization: Bearer <jwt>`).

| Método | Rota | Descrição |
| :--- | :--- | :--- |
| `POST` | `/api/ia/planejar-projeto` | Gera fases, tarefas Kanban, estimativas e checklists (stateless para preview editável). |
| `POST` | `/api/ia/contrato/entrevista` | Conduz entrevista de 9 blocos em PT-BR simples com opções rápidas e explicação leiga. |
| `POST` | `/api/ia/contrato/explicar-clausula` | Traduz qualquer cláusula para linguagem simples + nível de proteção ao freelancer. |
| `POST` | `/api/ia/contrato/gerar` | Gera minuta contratual estruturada preservando `{{...}}`. Aceita `?stream=true` (SSE). |
| `POST` | `/api/ia/contrato/refinar` | Ajusta cláusula(s) por linguagem natural retornando `resumo_alteracoes` e `alerta_risco`. |

#### A) `POST /api/ia/planejar-projeto`
- **Entrada (Zod):** `{ projeto: { id, titulo, descricao, tipo_cobranca, valor_total, valor_hora_meta, data_inicio, data_entrega, horas_disponiveis_dia }, cliente: { nome, empresa }, contrato_resumo?, instrucao_extra?, colunas_disponiveis }`.
- **Saída (`responseJsonSchema`):**
  ```json
  {
    "resumo_executivo": "string",
    "horas_totais_estimadas": 32,
    "viabilidade_prazo": { "status": "confortavel | apertado | inviavel", "justificativa": "string" },
    "fases": [{
      "ordem": 1,
      "nome": "Descoberta & Arquitetura",
      "objetivo": "string",
      "data_marco_sugerida": "YYYY-MM-DD",
      "tarefas": [{
        "titulo": "string (<=120)",
        "descricao": "string",
        "prioridade": "high | medium | low",
        "complexidade": "low | medium | high | very-high",
        "horas_estimadas": 4,
        "data_vencimento": "YYYY-MM-DD",
        "coluna_inicial": "todo",
        "checklist_titulo": "Critérios de Entrega",
        "subtarefas": ["string (<=160)"]
      }]
    }],
    "riscos_e_premissas": ["string"]
  }
  ```
- **Pós-processamento determinístico (`ia-planejamento.servico.ts`):** faz *clamp* de todas as datas no intervalo `[data_inicio, data_entrega]`, garante ordem cronológica das fases e recalcula `horas_totais_estimadas` pela soma exata das tarefas (nunca confia na aritmética da LLM).
- **Persistência Atômica:** após revisão/edição do usuário no preview, o frontend chama a RPC Postgres `public.aplicar_planejamento_ia(p_id_projeto, p_tarefas, p_atualizar_horas_projeto)`, gravando `cartoes` com **`origem = 'ia'`**, `checklists` e `itens_checklist` em transação única.

#### B) `POST /api/ia/contrato/entrevista` (9 Blocos Essenciais BR)
Cobre sequencialmente:
1. `objeto_entregaveis` — O que será entregue e critérios de pronto;
2. `nao_incluso` — O que **não** está incluso (anti-scope creep);
3. `prazo_dependencias` — Prazo e congelamento em caso de atraso de materiais/aprovações do cliente;
4. `valor_pagamento` — Valor, sinal (ex.: 50/50), forma (PIX/boleto/NF) e vencimento;
5. `revisoes_alteracoes` — Rodadas de revisão incluídas e cobrança de extras;
6. `propriedade_intelectual` — Cessão condicionada à quitação integral + direito de portfólio;
7. `confidencialidade_lgpd` — Sigilo de acessos/dados e responsabilidades LGPD (Lei nº 13.709/2018);
8. `atraso_rescisao_multa` — Pausa por inadimplência, juros/multa e rescisão proporcional;
9. `vinculo_foro` — Ausência de vínculo empregatício (autônomo/PJ) e comarca do foro.

- **Saída (`responseJsonSchema`):** `{ bloco, progresso_atual, progresso_total: 9, entrevista_concluida, pergunta, entenda_essa_clausula: { por_que_importa, risco_se_omitir, dica_pratica }, opcoes_rapidas: [{ id, rotulo, perfil: 'protetivo'|'equilibrado'|'flexivel', recomendada, valor_resposta }], resumo_parcial_clausula }`.
- *Otimização UX:* dados já preenchidos no Projeto (`valor_total`, `data_entrega`, `descricao`) vêm pré-carregados nas perguntas para confirmação em 1 clique.

#### C) `POST /api/ia/contrato/explicar-clausula`
- **Entrada:** `{ titulo_clausula, texto_clausula, duvida_usuario? }`.
- **Saída:** `{ traducao_simples, como_te_protege, pontos_de_atencao: string[], nivel_protecao_freelancer: 'alto'|'equilibrado'|'baixo', sugestoes_ajuste: string[] }`.

#### D) `POST /api/ia/contrato/gerar` (JSON ou `?stream=true` SSE)
- **Entrada:** `{ respostas_entrevista, tom: 'protetivo'|'equilibrado'|'flexivel', incluir_variaveis_template: true, contexto_projeto }`.
- **Saída JSON:** `{ titulo_sugerido, preambulo_markdown, clausulas: [{ id, numero, titulo, conteudo_markdown, resumo_leigo }], bloco_assinaturas_markdown, variaveis_utilizadas, checklist_revisao_humana, aviso_legal }`.
- **Streaming SSE (`?stream=true`):** `Content-Type: text/event-stream; charset=utf-8` com eventos `status`, `delta` (`{"texto":"..."}`), `concluido` (payload validado + `usage`) e `erro`, com fallback automático para modo JSON caso proxy bloqueie SSE.

#### E) `POST /api/ia/contrato/refinar`
- **Entrada:** `{ clausulas_atuais, clausula_alvo_id?, instrucao }`.
- **Saída:** `{ clausulas_atualizadas: [{ id, numero, titulo, conteudo_markdown, resumo_leigo, foi_alterada }], resumo_alteracoes, alerta_risco: string | null }`.

### 4.3 Prompting Guidelines & Guardrails Anti-Alucinação
1. **Personas em PT-BR:** Tech Lead/PM sênior no Planejamento (tarefas executáveis de 1h–16h alinhadas a `configuracaoComplexidade`: `low=2h`, `medium=4h`, `high=8h`, `very-high=16h`); Consultor de negócios sem juridiquês na Entrevista; Redator comercial brasileiro na Minuta (alinhado ao Código Civil arts. 593–609, Lei 9.610/98, Lei 9.609/98 e LGPD).
2. **Proibição de alucinação jurídica:** `systemInstruction` proíbe citar súmulas, jurisprudências ou artigos sem certeza absoluta e proíbe afirmar que substitui advogado.
3. **Proibição de inventar dados fáticos:** dados ausentes viram obrigatoriamente placeholders `{{cliente.documento}}` ou `[PREENCHER: chave PIX]`.
4. **Defesa contra Prompt Injection:** todo texto de usuário/cliente vai encapsulado em `<dados_projeto_usuario>...</dados_projeto_usuario>` com regra explícita de tratar o conteúdo estritamente como dados.
5. **Guardião do Freelancer:** no refinamento, se o usuário pedir algo arriscado (ex.: *revisões ilimitadas* ou *ceder código antes do pagamento*), o modelo atende o pedido mas **obrigatoriamente** preenche `alerta_risco`.
6. **Aviso legal determinístico:** reforçado por código no backend e fixo no frontend (`BannerAvisoLegal.tsx`).

### 4.4 Fluxo de UI/UX (Frontend)
- **Planejador (`src/componentes/ia/planejamento/`):**
  - Pontos de entrada: passo 2 opcional do modal *"Novo Projeto"* e cabeçalho/empty-state do Kanban em `/projetos/:projetoId`.
  - Componentes: `ModalPlanejamentoIA.tsx`, `FormularioContextoIA.tsx`, `EstadoGeracaoIA.tsx` (com `AbortController`), `ResumoViabilidadeIA.tsx` (exibe valor/hora projetado conectado ao Radar de Rentabilidade + selo 🟢/🟡/🔴), `PreviewPlanejamentoIA.tsx` + `EditorTarefaPreview.tsx` (100% editável antes de salvar; badge discreto `✨ IA` nos cartões `origem = 'ia'`).
- **Gerador de Contratos (`src/componentes/ia/contrato/`):**
  - Rotas: `/contratos/novo?projetoId=X&clienteId=Y` e `/contratos/:contratoId`.
  - **Layout Split-Screen (`lg:grid-cols-12`, abas em mobile):**
    - *Esquerda (5 cols) — `AssistenteContratoIA.tsx`:* alterna entre `EtapaEntrevistaContrato.tsx` (barra `Passo X de 9`, chips `🛡️ Protetivo` / `⚖️ Equilibrado (Recomendado)` / `🤝 Flexível`, accordion `CardEntendaClausula.tsx`) e `ChatRefinamentoContrato.tsx` (chips de atalho, seleção de cláusula alvo, banner amarelo para `alerta_risco` e pilha de `undo`).
    - *Direita (7 cols) — `PreviewContratoVivo.tsx`:* `BannerAvisoLegal.tsx` fixo no topo, toggle **`Preenchido`** | **`Template ({{variáveis}})`** | **`Editar Manualmente`**, indicador clicável de variáveis pendentes, botão **"🔍 Entenda"** por cláusula (`PopoverEntendaClausula.tsx` com cache), streaming progressivo e ações **"Salvar Contrato"**, **"Salvar como Template"** (salva placeholders `{{...}}` em `public.templates`) e **"Exportar PDF"** (reutilizando `DocumentoContratoPDF.tsx` da Etapa 1).
- **Cliente HTTP & Hooks (`src/lib/ia/`):** `cliente-ia.ts` (injeta JWT, trata `AbortController` e leitor SSE `lerStreamContrato`), `hooks/use-planejamento-ia.ts` e `hooks/use-contrato-ia.ts`.

### 4.5 Definition of Done & Testes (Etapa 2)
- **DoD:** `GEMINI_API_KEY` ausente do `dist/` frontend; rotas `/api/ia/*` protegidas por JWT + rate limit; Swagger `/api/docs` atualizado; Planejador gravando atomicamente via RPC com `origem = 'ia'`; Gerador de Contratos cobrindo 9 blocos + streaming SSE + refinamento com `alerta_risco`/undo + salvar template + PDF + aviso legal; todos os testes verdes.
- **Testes Vitest com Mocks (`criarServicoGemini(clienteAi)` injetável — custo `$0` em CI):**
  - `api_sgdi/testes/ia-planejamento.test.ts`: `401` sem JWT, `400` payload inválido, `200` com mock, pós-processador fazendo clamp de datas e recalculando horas, retry em `503`, `422 IA_SCHEMA_INVALIDO`, `504 GEMINI_TIMEOUT`, `429` rate limit.
  - `api_sgdi/testes/ia-contrato.test.ts`: `entrevista`, `explicar-clausula`, `gerar` JSON + `?stream=true` SSE preservando `{{cliente.nome}}` e `aviso_legal`, `refinar` preservando demais cláusulas e emitindo `alerta_risco`.
  - Co-localizados no frontend: `modal-planejamento-ia.test.tsx`, `assistente-contrato-ia.test.tsx`.

---

## 5. Etapa 3 — Sincronização com GitHub (Progresso & Tasks)

**Objetivo:** Conectar cada projeto de freela ao seu repositório GitHub para sincronização bidirecional entre Issues/PRs/Commits e cartões do Kanban, com atualização em tempo real via Webhooks e painel de progresso técnico real (feito vs. falta finalizar).

### 5.1 Autenticação & Segurança: Fine-grained PAT vs. OAuth App

| Critério | Fine-grained PAT (Primário — MVP) | Classic PAT (Fallback) | GitHub OAuth App (Extensível) |
| :--- | :--- | :--- | :--- |
| **Menor Privilégio** | Por repositório e permissão (`Issues: R/W`, `Pull requests: R`, `Contents: R`, `Metadata: R`, `Webhooks: R/W`) | Escopo amplo `repo` | Escopo amplo `repo` |
| **Setup uso pessoal** | ~30s no GitHub → colar em `/settings` | ~30s | Médio (registrar App + callback) |
| **Aprovação em orgs de clientes** | Fácil aprovação granular | Frequentemente bloqueado | Exige aprovação de admin |

- **Decisão:** Fine-grained PAT validado imediatamente via `GET https://api.github.com/user` (`X-GitHub-Api-Version: 2022-11-28`), criptografado com **AES-256-GCM** (`AAD = "${idUsuario}:github"`) e salvo em `integracoes_usuario` (`tipo_credencial = 'pat'`). A interface `obterTokenGithub(idUsuario)` já abstrai `pat | oauth` para futura adição de OAuth App sem alterar nenhuma regra de sync.

### 5.2 Fluxo Bidirecional & Regras de Progresso

#### A) GitHub → SGDI (Importação & Atualização)
1. Consome `GET /repos/:owner/:repo/issues?state=all&per_page=100&sort=updated` usando `If-None-Match: <etag_issues>` (respostas `304 Not Modified` **não consomem quota**).
2. **Filtro obrigatório:** descartar objetos com chave `pull_request` definida (o endpoint `/issues` do GitHub inclui PRs).
3. Consome `GET /repos/:owner/:repo/pulls?state=all&per_page=30&sort=updated` e extrai vínculo PR ↔ Issue via regex `/(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/gi`.
4. **Mapeamento determinístico para `cartoes.coluna`:**
   - `issue.state === 'closed'` → **`'done'`**;
   - `issue.state === 'open'` **E** (PR aberto vinculado **OU** label `in-progress`/`em-andamento`/`doing`/`wip`, case-insensitive) → **`'in-progress'`**;
   - Caso contrário → **`'todo'`**.
5. **Prioridade & Metadados:** labels `priority:high`/`urgente`/`bug` → `'high'`; `priority:low` → `'low'`; padrão `'medium'`. `milestone.title` → `github_milestone`; `milestone.due_on` preenche `data_vencimento` se nula.
6. Faz `upsert` por `(id_projeto, github_issue_number)` mantendo `origem = 'github'` para novos cartões e preservando `origem = 'ia'` / `'manual'` / `'template'` em cartões já publicados do SGDI.
7. Busca `GET /repos/:owner/:repo/commits?sha=<branch_padrao>&per_page=10` e atualiza `projetos.github_resumo_cache` com `{ total_issues, abertas, em_andamento, concluidas, percentual_concluido, milestones, ultimos_commits, prs_recentes, atualizado_em }`.

#### B) SGDI → GitHub (Publicação Individual & Lote da IA)
1. Usuário publica 1 cartão ou lote (ex.: todas as tarefas com `origem = 'ia'` e `github_issue_number IS NULL`) via `POST /repos/:owner/:repo/issues`.
2. Corpo da Issue inclui `cartao.descricao` + checklists convertidos em Markdown Task Lists (`- [ ]` / `- [x]`) + marcador oculto `<!-- sgdi-card-id: <id> -->`.
3. **Sync reverso opcional** (`projeto_integracao_github.sincronizar_status_reverso = true`): mover cartão para `done` fecha a Issue; mover para `in-progress` adiciona label `in-progress` (reabrindo se fechada); mover para `todo` remove a label.

#### C) Webhooks em Tempo Real (`POST /api/integracoes/github/webhook/:projetoId`)
1. **Assinatura HMAC-SHA256 obrigatória:** lê `X-Hub-Signature-256`, busca `webhook_secret_enc` em `projeto_integracao_github` (via `service_role`), descriptografa via AES-256-GCM, calcula `sha256=` + `crypto.createHmac('sha256', secret).update(req.rawBody).digest('hex')` e compara com **`crypto.timingSafeEqual`**. Se inválido/ausente → `401`.
2. **Idempotência:** insere `X-GitHub-Delivery` em `github_webhook_entregas`; se conflito de PK (`23505`), retorna `200 { sucesso: true, duplicado: true }`.
3. **Eventos tratados (`X-GitHub-Event`):**
   - `ping`: confirma ativação (`200`).
   - `issues`: atualiza/cria cartão e recalcula `github_resumo_cache`.
   - `pull_request`: PR aberto move Issue vinculada para `'in-progress'`; PR mergeado (`merged: true`) move para `'done'`.
   - `push` na `github_branch_padrao`: atualiza `ultimos_commits`, detecta `Closes/Fixes/Resolves #N` nas mensagens de commit, move cartões para `'done'` e registra em `logs_auditoria` (`acao = 'SYNC_GITHUB'`, `entidade = 'GitHub'`).
4. **Ambiente local/portfólio:** webhooks podem ser testados localmente via túnel (`cloudflared` / `ngrok` / `smee.io`); sem túnel, o botão **"Sincronizar agora"** garante 100% do funcionamento.

### 5.3 Rate Limits & Resolução de Conflitos
- **Rate Limits (5.000 req/h):** ETag `If-None-Match` (`304`); monitoramento de `X-RateLimit-Remaining` (se `< 50`, interrompe lote e retorna `429` com `reset_em` ISO-8601); intervalo de `300ms` entre criações no `publicar-lote` evitando *secondary rate limit*.
- **Conflitos por domínio:** GitHub prevalece sobre estado técnico (`coluna`, `github_issue_state`, `github_labels`, `github_milestone`, `github_pr_number`); SGDI preserva sempre dados locais (`registros_tempo`, `fora_escopo`, `comentarios` internos, `data_vencimento` manual). Se `titulo`/`descricao` mudarem nos dois lados após `github_synced_at`, retorna lista `conflitos[]` para escolha explícita (`estrategia_conflito: 'remoto' | 'local'`).

### 5.4 Endpoints REST em `api_sgdi/`
Novos arquivos: `rotas/github.rotas.ts`, `controladores/github.controlador.ts`, `servicos/github.servico.ts`.

| Método | Rota | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/integracoes/status` | JWT | Status consolidado de GitHub e Gmail (apenas metadados seguros, sem tokens). |
| `POST` | `/api/integracoes/github/conectar` | JWT | Body `{ token, tipo?: 'pat' }`: valida na GitHub API, criptografa e salva. |
| `DELETE` | `/api/integracoes/github/desconectar` | JWT | Remove credencial e desativa syncs. |
| `GET` | `/api/integracoes/github/repositorios` | JWT | `?busca=&pagina=1&limite=30`: lista repositórios acessíveis. |
| `PUT` | `/api/integracoes/github/projetos/:projetoId/vincular` | JWT | Body `{ owner, repo, branch_padrao?, criar_webhook?, sincronizar_status_reverso? }`. |
| `DELETE` | `/api/integracoes/github/projetos/:projetoId/vincular` | JWT | Desvincula repo e remove segredo em `projeto_integracao_github` (mantém cartões locais). |
| `GET` | `/api/integracoes/github/projetos/:projetoId/progresso` | JWT | `% concluído`, contagens `todo/in-progress/done`, milestones, commits e PRs. |
| `POST` | `/api/integracoes/github/projetos/:projetoId/sincronizar` | JWT | Body `{ estrategia_conflito?, forcar? }`: retorna `{ criadas, atualizadas, movidas, conflitos, rate_limit }`. |
| `POST` | `/api/integracoes/github/projetos/:projetoId/cartoes/:cartaoId/publicar-issue` | JWT | Cria Issue a partir de 1 cartão + checklists. |
| `POST` | `/api/integracoes/github/projetos/:projetoId/publicar-lote` | JWT | Body `{ cartao_ids: number[] }`: publica tarefas em lote (fila 300ms). |
| `POST` | `/api/integracoes/github/webhook/:projetoId` | HMAC-SHA256 | Recebe `ping`, `issues`, `pull_request`, `push`. |

### 5.5 UI/UX, Definition of Done & Testes (Etapa 3)
- **UI/UX:**
  - `/settings` → Aba **"Integrações"** (`src/paginas/configuracoes/componentes/aba-integracoes.tsx`): card GitHub com status (`@usuario`), input protegido para Fine-grained PAT, guia colapsável de permissões mínimas e botão "Desconectar".
  - `/projetos/:projetoId` → Aba **"GitHub & Progresso"** (`src/paginas/projetos/componentes/painel-progresso-github.tsx`): seletor de repo, botão **"Sincronizar agora"**, modal **"Publicar tarefas no GitHub"** (destacando `origem = 'ia'`), `BarraProgresso` (`% concluído` + Feito / Em andamento / Falta finalizar + filtro por Milestone) e feed 2 colunas (Últimos Commits + PRs Recentes).
  - `CartaoKanban`: badge clicável `#42` colorido por status + ação no modal de detalhes para publicar como Issue.
- **Testes (`api_sgdi/testes/criptografia.test.ts` e `github.test.ts`):** roundtrip AES-256-GCM e rejeição de AAD/ciphertext adulterado; `POST /conectar` válido/inválido; mapeamento de colunas ignorando PRs em `/issues`; conversão de checklists em Markdown Task Lists; webhook rejeitando HMAC inválido (`401`), processando `push` com `Closes #12` e ignorando `X-GitHub-Delivery` duplicado; `304 Not Modified` e `429` com `reset_em`.

---

## 6. Etapa 4 — Integração com Gmail (Central de E-mails Direto na Página)

**Objetivo:** Permitir ler threads, responder na mesma conversa e enviar novos e-mails (com templates e anexo automático do PDF do contrato) **direto nas páginas do Cliente e do Projeto**, sem abrir outra aba no Gmail.

### 6.1 Fluxo Google OAuth 2.0 Server-Side
Nenhum `client_secret` ou token do Google trafega para o navegador:
1. **`GET /api/integracoes/gmail/auth-url` (JWT):**
   - Gera `state` stateless assinado com HMAC-SHA256 (`INTEGRACOES_MASTER_KEY`): `{ uid, nonce, exp: now + 10min }`.
   - Monta `https://accounts.google.com/o/oauth2/v2/auth` com:
     - `response_type=code`, `access_type=offline`, `prompt=consent`, `include_granted_scopes=true`
     - `scope`: `https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.modify openid email`
2. **`GET /api/integracoes/gmail/callback` (`state` HMAC):**
   - Valida assinatura e expiração do `state` (anti-CSRF), troca `code` em `https://oauth2.googleapis.com/token`, obtém `emailAddress` em `users/me/profile`, criptografa `access_token` e `refresh_token` em AES-256-GCM (`AAD = "${idUsuario}:gmail"`), persiste em `integracoes_usuario` (`refresh_emitido_em = now()`) e redireciona para **`${FRONTEND_URL}/settings?aba=integracoes&gmail=conectado`**.
3. **Renovação Automática (`obterAccessTokenGmailValido`):**
   - Verifica `token_expira_em` com margem preventiva de **5 minutos** e lock em memória por `usuarioId` (evita race condition em requests paralelos).
   - Se o Google retornar `400 invalid_grant`, marca `status = 'expirado'` e responde `401` com `{ sucesso: false, erro: 'GMAIL_REAUTH_NECESSARIA', codigo_erro: 'GMAIL_REAUTH_NECESSARIA', mensagem: '...' }`.

### 6.2 Restrições do Google Cloud: Modo *Testing* vs. Produção (Auditoria CASA)

> **Decisão Documentada (incluir também no README e no card Gmail em `/settings`):**

- **Modo *Testing* (Oficial para o SGDI Freela — uso pessoal e portfólio):**
  - Configurado no Google Cloud Console (*OAuth consent screen → External → Publishing status: Testing*): **100% gratuito (R$ 0)** e sem revisão formal, permitindo até **100 contas** cadastradas em *Test users*.
  - **Restrição conhecida:** o Google expira o `refresh_token` automaticamente após **7 dias** em apps externos no modo *Testing*.
  - **Mitigação no produto:** `refresh_emitido_em` calcula dias restantes; quando faltar `<= 1 dia`, exibe badge discreto *"Renovar conexão Gmail"* (1 clique, ~5s). Se expirar durante a escrita (`GMAIL_REAUTH_NECESSARIA`), o compositor preserva o rascunho em `sessionStorage` e oferece reconexão imediata sem perda de texto. *(Contas Google Workspace pagas com app `Internal` não têm expiração de 7 dias nem exigem CASA.)*
- **Modo *In Production* (Apenas se evoluir para SaaS público multi-tenant):**
  - Os escopos `gmail.readonly`, `gmail.send` e `gmail.modify` são **Restricted Scopes** e exigem verificação formal do Google + **auditoria anual CASA (Cloud Application Security Assessment — Tier 2/3)** por laboratório credenciado (OWASP ASVS), com custo recorrente em dólar e prazo de semanas.

### 6.3 Endpoints REST em `api_sgdi/`
Novos arquivos: `rotas/gmail.rotas.ts`, `controladores/gmail.controlador.ts`, `servicos/gmail.servico.ts`, `servicos/mime.servico.ts`. Dependências: `multer` (memória, limite total 15MB) e `sanitize-html`.

| Método | Rota | Auth | Descrição / Detalhes |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/integracoes/gmail/auth-url` | JWT | Gera `{ url }` OAuth 2.0 com `state` HMAC e escopos exatos. |
| `GET` | `/api/integracoes/gmail/callback` | `state` HMAC | Troca `code`, criptografa tokens e redireciona para `/settings?aba=integracoes&gmail=conectado`. |
| `DELETE` | `/api/integracoes/gmail/desconectar` | JWT | Revoga token no Google (best-effort) e exclui registro. |
| `GET` | `/api/integracoes/gmail/threads` | JWT | Query `?cliente_id=&projeto_id=&email_cliente=&q=&apenas_nao_lidas=false&limite=20&page_token=`: filtra por `(from:<email> OR to:<email> OR cc:<email>)`, retorna metadados (`Subject`, `From`, `To`, `Date`, `nao_lida`, `tem_anexo`) + `next_page_token`. |
| `GET` | `/api/integracoes/gmail/threads/:threadId` | JWT | Busca `format=full`, decodifica árvore MIME recursivamente, sanitiza HTML (`sanitize-html`), retorna mensagens com headers (`message_id`, `references`, `in_reply_to`) e metadados de anexos. |
| `GET` | `/api/integracoes/gmail/mensagens/:messageId/anexos/:attachmentId` | JWT | Stream binário com `Content-Disposition: attachment` e `X-Content-Type-Options: nosniff`. |
| `POST` | `/api/integracoes/gmail/enviar` | JWT | `multipart/form-data` ou JSON (`para`, `cc?`, `bcc?`, `assunto`, `corpo_html`, `projeto_id?`, `cliente_id?`, `contrato_id?` → anexa automaticamente o PDF do bucket `contratos-pdf`!, `anexos[]` até 15MB). Monta RFC 2822 `multipart/mixed` com `Subject`/`filename` em RFC 2047 UTF-8 (`=?UTF-8?B?...?=`), grava vínculo em `emails_projetos_vinculos` e audita em `logs_auditoria`. |
| `POST` | `/api/integracoes/gmail/threads/:threadId/responder` | JWT | Busca headers da última mensagem da thread, monta **`In-Reply-To`**, **`References`** e `Subject: Re: ...` (sem duplicar) e envia `{ raw, threadId }` mantendo a resposta na mesma thread no Gmail. |
| `PATCH` | `/api/integracoes/gmail/threads/:threadId/leitura` | JWT | Body `{ lida: boolean }`: modifica label `UNREAD` via `users/me/threads/:threadId/modify`. |

### 6.4 UI/UX — Central de E-mails (`src/componentes/emails/`)
- **Pontos de entrada:** aba **"E-mails"** em `/clientes/:clienteId` (todas as threads do cliente) e em `/projetos/:projetoId` (com atalho **"Anexar PDF do Contrato deste Projeto"**); card **"Gmail"** em `/settings?aba=integracoes` (status + contador da janela de 7 dias).
- **Componentes:**
  - `CentralEmails.tsx`: layout *master-detail* responsivo (lista 38%, visualizador + resposta 62%; empilhado em mobile).
  - `ListaThreadsEmail.tsx`: busca, filtro "Não lidas", **"Novo E-mail"**, "Atualizar", badge de anexo, "Carregar mais".
  - `VisualizadorThreadEmail.tsx`: toggle lida/não lida, mensagens colapsáveis (última aberta), download autenticado de anexos (`fetch` + Bearer → `Blob`) e **Defesa em Profundidade contra XSS**: HTML já sanitizado no backend passa novamente por **`DOMPurify`** no frontend, bloqueia imagens remotas/pixels por padrão (botão *"Exibir imagens externas"*) e renderiza em `<iframe sandbox="allow-popups allow-popups-to-escape-sandbox">` (sem `allow-scripts`/`allow-same-origin`).
  - `CompositorRespostaInline.tsx`: abaixo da última mensagem sem sair da página, com seletor de **Templates de E-mail** (`templates` com `tipo = 'email'` e 4 presets PT-BR: *Envio de Contrato*, *Atualização de Progresso*, *Entrega de Marco*, *Follow-up*), anexo local ou PDF do contrato e rascunho persistido em `sessionStorage`.
  - `ModalNovoEmail.tsx`: pré-preenche `Para` com o e-mail do cliente, aplica templates e anexa PDF do contrato.
- **Estados de borda:** Gmail desconectado (empty state com CTA), `GMAIL_REAUTH_NECESSARIA` (banner com reconexão em 1 clique preservando rascunho) e cliente sem e-mail cadastrado (link direto para editar cliente).

### 6.5 Definition of Done & Testes (Etapa 4)
- **DoD:** OAuth 2.0 completo + AES-256-GCM + renovação automática + tratamento de `invalid_grant`; listagem/leitura/anexos/resposta na thread/envio com PDF de contrato + templates/toggle `UNREAD`; sanitização dupla XSS (`sanitize-html` + `DOMPurify`); documentação clara de Modo Testing vs. CASA; testes passando com mocks.
- **Testes (`api_sgdi/testes/gmail.test.ts` e `src/componentes/emails/sanitizador-email.test.ts`):**
  1. `auth-url` contém `access_type=offline`, `prompt=consent` e os 3 escopos Gmail; `callback` rejeita `state` adulterado/expirado.
  2. Renovação automática com lock (1 única chamada a `oauth2.googleapis.com/token` em requisições simultâneas).
  3. `invalid_grant` atualiza `status = 'expirado'` e retorna `401 GMAIL_REAUTH_NECESSARIA`.
  4. `POST /enviar` gera MIME `multipart/mixed` válido com RFC 2047 UTF-8 e anexo PDF em base64url.
  5. `POST /threads/:id/responder` preenche `In-Reply-To`, `References`, `Subject: Re:` sem duplicar e `threadId`.
  6. `PATCH /threads/:id/leitura` alterna `removeLabelIds`/`addLabelIds: ['UNREAD']`.
  7. Sanitizador XSS remove `<script>`, `onerror`, `javascript:` preservando `<p>`, `<b>`, `<table>` e links `https://`.

---

## 7. Fase 2 — Roadmap Futuro (Backlog Pós-MVP)

Funcionalidades intencionalmente fora da Fase 1 para manter o MVP focado, mas com **pontos de extensão já prontos no banco da Etapa 1**:

1. **Portal do Cliente (`/portal/:token`):** página whitelabel sem login onde o cliente acompanha `%` de progresso, entregas liberadas, arquivos e aprova/pede ajustes.
   - *Já preparado:* `projetos.token_portal`, `portal_ativo`, `cartoes.visivel_cliente`, `aprovacao_cliente`, `comentarios.visivel_cliente`, `autor_externo_nome`, `anexos.visivel_cliente`.
   - *Segurança obrigatória:* jamais reabrir `SELECT USING (true)`; expor dados exclusivamente via **PostgreSQL RPCs `SECURITY DEFINER`** (ou endpoints `api_sgdi/` com `service_role`) filtrando por `token_portal` + `visivel_cliente = true`.
2. **Aceite Digital de Contratos (`/assinar/:token`):** leitura pública, assinatura eletrônica (nome/canvas + timestamp + IP + hash SHA-256) e PDF assinado com trilha em `logs_auditoria`.
   - *Já preparado:* `contratos.token_assinatura`, `assinado_em`, `assinatura_nome`, `assinatura_ip`, `arquivo_pdf_path` e bucket `contratos-pdf`.
3. **Propostas Interativas (estilo HoneyBook Smart Files):** seleção de pacotes/add-ons que instancia automaticamente Projeto + Contrato + cronograma.
   - *Já preparado:* `templates.tipo = 'proposta'`, `estrutura_json` e tabela `contratos` desacoplada.
4. **Financeiro Completo (Parcelas, PIX, Stripe/Asaas e NFS-e):** faturas/parcelas, conversão de horas `registros_tempo.faturavel = true` em cobrança e fluxo de caixa.
   - *Já preparado:* `projetos.tipo_cobranca`, `valor_total`, `valor_hora_meta` e `registros_tempo.faturavel`.
5. **Briefings / Questionários de Onboarding:** formulários pós-fechamento cujas respostas alimentam a descrição do projeto e o contexto do Planejador com IA da Etapa 2.

---

## 8. Registro de Decisões & Harmonizações Arquiteturais (ADRs)

| # | Decisão Consolidada | Motivo |
| :-: | :--- | :--- |
| **ADR-01** | `FRONTEND_URL=http://localhost:8080`, `PORT=3001`, rota `/settings` | Reflete exatamente `Sistema_SGDI/vite.config.ts` (`port: 8080`), `api_sgdi/src/config/env.ts` (`3001`) e `src/App.tsx` (`/settings`), evitando 404/CORS nos callbacks OAuth. |
| **ADR-02** | Tabela separada `projeto_integracao_github` (backend-only) para `webhook_secret_enc` e `etag_issues` | `public.projetos` é lida pelo frontend via RLS/Realtime; isolar `webhook_secret_enc` em tabela sem políticas `authenticated` garante que nenhum segredo cifrado trafegue ao browser. |
| **ADR-03** | Coluna única `cartoes.origem ('manual'\|'ia'\|'github'\|'template')` em vez de booleano `origem_ia` | Elimina redundância entre Etapas 1, 2 e 3 e permite rastrear igualmente cartões de templates, IA e GitHub com uma única coluna indexável. |
| **ADR-04** | Padronização de nomes em `projetos`: `github_repo_nome` e `github_ultimo_sync_em` | Mantém 100% de consistência PT-BR com o restante do schema (`criado_em`, `atualizado_em`, `assinado_em`). |
| **ADR-05** | Middleware `autenticarJwtSupabase` injeta `req.usuarioId` e `req.usuarioEmail` | Contrato único compartilhado por IA (Etapa 2), GitHub (Etapa 3) e Gmail (Etapa 4), compatível com `rate-limit-ia.ts` e `criptografia.servico.ts`. |
| **ADR-06** | `@react-pdf/renderer` (lazy `import()`) adotado desde a Etapa 1 | Evita implementar exportação de contrato duas vezes; entrega PDF vetorial com texto selecionável e `wrap={false}` nas assinaturas, pronto para anexo no Gmail (Etapa 4). |
| **ADR-07** | Isenções explícitas no `formatador-json.ts` | Garante compatibilidade nativa de SSE (`?stream=true`), redirect OAuth (`302`) e streaming binário de anexos Gmail sob `/api/*`. |
| **ADR-08** | Catálogo canônico de variáveis (`{{projeto.titulo}}`, `{{projeto.valor_total}}`, `{{projeto.data_entrega}}`, `{{prestador.*}}`) | Alinha interpoladores de Contratos (Etapas 1–2) e E-mails (Etapa 4) diretamente aos nomes reais das colunas no Postgres. |
