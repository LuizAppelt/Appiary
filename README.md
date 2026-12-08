<div align="center">
  <img src="public/favicon.svg" alt="Appiary Logo" width="84" height="84" />
  <h1>Appiary</h1>
  <p><strong>Freelance Management System (FMS) completo — clientes, projetos, Kanban, rentabilidade em tempo real, contratos com IA, GitHub e Gmail em um só lugar.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/React-18.3-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 18" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Firebase-Auth_%26_Firestore-FFCA28?style=flat-square&logo=firebase&logoColor=black" alt="Firebase" />
    <img src="https://img.shields.io/badge/Express-API_REST-000000?style=flat-square&logo=express&logoColor=white" alt="Express" />
    <img src="https://img.shields.io/badge/Gemini_API-@google%2Fgenai-8E75B2?style=flat-square&logo=googlegemini&logoColor=white" alt="Gemini API" />
    <img src="https://img.shields.io/badge/Vitest-221_testes-6E9F18?style=flat-square&logo=vitest&logoColor=white" alt="Vitest" />
  </p>
</div>

---

## Por que o Appiary existe?

Freelancers de tecnologia normalmente dividem a rotina entre 5 ou 6 ferramentas desconectadas: planilhas para horas, Trello/Jira para tarefas, Google Docs para contratos, GitHub para código e Gmail para falar com o cliente — perdendo visibilidade de prazo, escopo e valor/hora real.

O **Appiary** nasce com três pilares claros:

1. **Execução técnica real no núcleo**: une CRM de Clientes, Hub de Projetos, quadro **Kanban (`@dnd-kit`)**, Tabela paginada (`@tanstack/react-table`), Checklists, Cronômetro persistido e **sincronização bidirecional com GitHub** (Issues, PRs, Commits e Webhooks) na mesma tela.
2. **Radar de Rentabilidade & Anti-Scope Creep**: cruza valor contratado, horas reais registradas em `registros_tempo` e tarefas marcadas como `fora_escopo` para calcular o **valor/hora efetivo em tempo real** e alertar automaticamente antes que o projeto dê prejuízo.
3. **100% PT-BR com IA prática e segurança rigorosa**: planejamento automático de backlog e geração de contratos por entrevista guiada de 9 blocos adaptados à realidade jurídica brasileira (CPF/CNPJ, BRL, Código Civil, LGPD) via **Google Gemini API** 100% server-side, além de **Central de E-mails Gmail** embutida com envio direto do PDF do contrato.

---

## Principais Funcionalidades

### Operação FMS & Rentabilidade
- **Dashboard Executivo FMS (`/dashboard`)**: projetos ativos, valor total contratado, valor/hora efetivo médio, tarefas críticas/`fora_escopo`, entregas da semana, tendências de 8 semanas e exportação CSV/PDF.
- **CRM de Clientes (`/clientes` e `/clientes/:clienteId`)**: gestão de leads e clientes (CPF/CNPJ, status, notas), projetos vinculados, contratos e aba de e-mails direta.
- **Hub do Projeto (`/projetos/:projetoId`)**: Kanban e Lista filtrados por projeto, colunas customizáveis (`colunas_config`), toggle `Fora do escopo`, **Radar de Rentabilidade** (🟢 Saudável / 🟡 Atenção / 🔴 Crítico), tabela de `registros_tempo` (cronômetro + lançamento manual), contratos, arquivos e integrações.
- **Visão Global de Tarefas (`/board`)**: quadro Kanban e tabela paginada com cronômetro integrado, checklists, comentários e filtros combinados.

### Contratos, Templates & IA Generativa
- **Biblioteca de Templates (`/templates`)**: templates reutilizáveis de Projetos (instancia colunas + tarefas + checklists via `writeBatch` atômico), Checklists, Contratos e E-mails, com interpolação determinística de 22 variáveis canônicas (`{{cliente.*}}`, `{{projeto.*}}`, `{{prestador.*}}`, `{{contrato.*}}`).
- **Exportação PDF Vetorial**: geração A4 com `@react-pdf/renderer` carregado em *chunk lazy* separado (margens 2,5 cm, paginação automática e `wrap={false}` no bloco de assinaturas) + salvamento opcional no Firebase Storage.
- **Planejador Automático com IA (`POST /api/ia/planejar-projeto`)**: gera fases, tarefas Kanban, estimativas e checklists com pós-processamento determinístico de datas/horas, preview 100% editável e persistência atômica no Firestore (`origem = 'ia'`).
- **Assistente de Contratos com IA (Split-Screen)**: entrevista guiada de **9 blocos BR** (perfis *Protetivo*, *Equilibrado* e *Flexível*), modo *"Entenda essa cláusula"*, streaming SSE (`?stream=true`), refinamento conversacional com `alerta_risco` e pilha de `undo`, e `BannerAvisoLegal` fixo.

### Integrações GitHub & Gmail
- **Sincronização Bidirecional com GitHub**: autenticação via **Fine-grained PAT** cifrado em AES-256-GCM, sync com `ETag 304` (sem gastar quota), publicação individual e em lote de tarefas (incluindo tarefas `✨ IA`), badges `#N` no Kanban e **Webhooks HMAC-SHA256** (`timingSafeEqual` + idempotência `X-GitHub-Delivery`).
- **Central de E-mails Gmail Embutida**: Google OAuth 2.0 server-side com `state` HMAC e renovação automática com lock em memória, leitura de threads com **dupla sanitização XSS** (`sanitize-html` + `DOMPurify` + `<iframe sandbox>`), download seguro de anexos, resposta na mesma thread (RFC 2822/2047) e atalho para anexar o PDF do contrato.

### Autenticação, Segurança & Auditoria
- **Firebase Auth**: login com **E-mail/Senha**, **Google** e **GitHub**, sincronizando automaticamente o perfil do prestador em `usuarios/{uid}`.
- **Isolamento O(1) e Fail-Closed**: [firestore.rules](firestore.rules) com `id_usuario == request.auth.uid`, validação estrita de schema/enums em `create` e `update`, coleções sensíveis bloqueadas para o cliente (`allow read, write: if false`) e trilha `logs_auditoria` *append-only* (`/logs`).

---

## Arquitetura

O Appiary separa **estado em tempo real do usuário** (Cloud Firestore + Rules O(1)) de **operações sensíveis e APIs externas** (Express `api_sgdi/` com `firebase-admin`), garantindo que nenhum segredo (`GEMINI_API_KEY`, PATs, tokens OAuth ou chaves privadas) chegue ao navegador:

[![Arquitetura do Appiary](docs/appiary-architecture.svg "Clique para abrir a versão interativa com resumo por bloco e PT-BR / EN")](https://luizappelt.github.io/Appiary/appiary-architecture.html)

> 💡 **[Abrir diagrama interativo](https://luizappelt.github.io/Appiary/appiary-architecture.html)** — passe o mouse ou clique em cada bloco para ver o resumo técnico e alterne entre **PT-BR / EN**.

<details>
<summary><strong>Resumo dos componentes da arquitetura</strong></summary>

- **FirebaseDataProvider (`src/lib/provedor-dados/`)**: fachada única que isola a UI do Firebase SDK, mantendo listeners `onSnapshot` em tempo real filtrados por `id_usuario`, cache com TanStack Query v5 e `writeBatch` atômico.
- **Core FMS & Contratos (`src/paginas/` e `src/componentes/`)**: Dashboard FMS, CRM de Clientes, Hub de Projetos, Kanban/Tabela, Radar de Rentabilidade (`src/lib/rentabilidade.ts`), interpolador determinístico (`src/lib/interpolador-template.ts`) e motor PDF lazy (`@react-pdf/renderer`).
- **Firebase Cloud (`firestore.rules`, `firestore.indexes.json`, `storage.rules`, `firebase.json`)**: Auth (Email/Google/GitHub), 16 coleções no Cloud Firestore com 50 índices compostos, 3 coleções backend-only bloqueadas para clientes, Storage privado progressivo e Hosting pronto para `dist/`.
- **Backend REST `api_sgdi/` (Express + TypeScript `:3001`)**: validação de JWT via `autenticarJwtFirebase` (`verifyIdToken`), `autenticarApiKey` preservado, criptografia **AES-256-GCM com AAD**, webhooks **HMAC-SHA256**, rate limit duplo de IA, serviços Gemini (`@google/genai` + Zod + SSE), GitHub, Gmail (`multer` + `sanitize-html` + MIME) e Swagger em `/api/docs`.
- **Qualidade & Testes**: **158 testes** no frontend (19 suítes Vitest + Testing Library) e **63 testes** na API (9 suítes Vitest + Supertest com mocks a `$0` em CI).

</details>

---

## Preview

> Espaço reservado para capturas de tela da interface.

| Dashboard FMS & Radar de Rentabilidade | Hub do Projeto, IA & Integrações |
| :---: | :---: |
| *(adicione um print aqui)* | *(adicione um print aqui)* |

---

## Estrutura do Projeto

```text
Appiary/
├── src/                         # Frontend SPA (React 18 + Vite + TypeScript :8080)
│   ├── componentes/             # Design System (ui/base), layout (Sidebar), contratos (PDF lazy), ia/, emails/
│   ├── estilos/                 # Tokens CSS (Claro / Escuro / Sistema)
│   ├── integracoes/firebase/    # Cliente Firebase idempotente, Emulators e tipos canônicos PT-BR
│   ├── lib/                     # autenticacao/, provedor-dados/, auditoria/, ia/, integracoes/, rentabilidade.ts, interpolador-template.ts, sanitizador-email.ts
│   └── paginas/                 # dashboard/, clientes/, projetos/, quadro/, contratos/, templates/, logs/, configuracoes/, autenticacao/
├── api_sgdi/                    # Backend REST (Express + TypeScript + firebase-admin :3001)
│   ├── src/
│   │   ├── config/              # Variáveis de ambiente tipadas
│   │   ├── controladores/       # demandas, usuarios, ia, github, gmail
│   │   ├── docs/                # OpenAPI 3.0 / Swagger UI (/api/docs)
│   │   ├── esquemas/            # Schemas Zod + JSON Schema (Structured Outputs)
│   │   ├── middlewares/         # autenticarJwtFirebase, autenticarApiKey, rate-limit-ia, formatador-json
│   │   ├── prompts/             # Guardrails anti-alucinação e anti-injection (Planejamento & Contratos)
│   │   ├── rotas/               # /api/demandas, /api/usuarios, /api/ia/*, /api/integracoes/*
│   │   └── servicos/            # firebase, criptografia (AES-256-GCM), gemini, ia-*, github, gmail, mime
│   └── testes/                  # 9 suítes Vitest + Supertest ($0 em CI)
├── docs/                        # Diagramas editoriais (.svg para README e .html interativo PT-BR/EN)
├── scripts/                     # Scripts de seed via Firebase Admin
├── firebase.json                # Hosting SPA, Firestore/Storage Rules e Emulators
├── firestore.rules              # Regras O(1) fail-closed para as 16 coleções
├── firestore.indexes.json       # 50 índices compostos
├── storage.rules                # Regras privadas por {userId}
├── ARQUITETURA_FIREBASE.md      # Especificação técnica do contrato Firestore
└── PLANO_EVOLUCAO_FMS.md        # Plano Master das Fases 1 e 2
```

---

## Como Rodar Localmente

### Pré-requisitos
- **Node.js** 20+ e **npm**
- Projeto no **Firebase Console** (com **Authentication** e **Cloud Firestore** ativados) — ou **Firebase Emulators** para desenvolvimento 100% offline.

### 1. Clone o repositório
```bash
git clone https://github.com/LuizAppelt/Appiary.git
cd Appiary
```

### 2. Instale as dependências
```bash
npm install
npm --prefix api_sgdi install
```

### 3. Configure as variáveis de ambiente
Copie os arquivos de exemplo:

```bash
cp .env.example .env
cp api_sgdi/.env.example api_sgdi/.env
```

| Arquivo | Variável | Obrigatória | Descrição |
| :--- | :--- | :---: | :--- |
| `.env` | `VITE_FIREBASE_*` | Sim | Credenciais públicas do Web App no Firebase Console |
| `.env` | `VITE_API_SGDI_URL` | Sim | URL do backend (`http://localhost:3001`) |
| `api_sgdi/.env` | `FIREBASE_PROJECT_ID` + `GOOGLE_APPLICATION_CREDENTIALS` | Sim* | Service Account do Firebase Admin (salve o JSON em `api_sgdi/serviceAccountKey.json`, ignorado no Git) |
| `api_sgdi/.env` | `INTEGRACOES_MASTER_KEY` | GitHub/Gmail | Chave mestra de 64 chars hex (32 bytes) para AES-256-GCM |
| `api_sgdi/.env` | `GEMINI_API_KEY` | IA (Etapa 2) | Chave do Google AI Studio (server-side) |
| `api_sgdi/.env` | `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Gmail (Etapa 4) | Credenciais OAuth 2.0 Web (redirect `http://localhost:3001/api/integracoes/gmail/callback`) |

> *Publique as regras e índices do Firestore no seu projeto com `npx firebase-tools@latest deploy --only firestore:rules,firestore:indexes`.*

### 4. Inicie o backend e o frontend

**Backend (`api_sgdi` — porta `3001`):**
```bash
npm run api:dev
```
Swagger disponível em `http://localhost:3001/api/docs` e healthcheck em `http://localhost:3001/api/status`.

**Frontend (Vite — porta `8080`):**
```bash
npm run dev
```
Acesse `http://localhost:8080`.

### 5. Execute os testes automatizados (`$0` em CI)
```bash
npm test          # 158 testes no frontend (Vitest + Testing Library)
npm run api:test  # 63 testes na API REST (Vitest + Supertest)
npm run build     # Build de produção do frontend (com chunk lazy para PDF)
npm run api:build # Verificação de tipos da API (tsc)
```

---

## Roadmap

### Fase 1 — MVP Completo (Concluída)
- [x] **Etapa 0 — Infraestrutura Firebase**: Auth (E-mail, Google, GitHub), Cloud Firestore (16 coleções + `firestore.rules` O(1) + 50 índices), Storage rules e `firebase-admin` na `api_sgdi/`
- [x] **Etapa 1 — Fundação FMS**: CRM de Clientes, Hub de Projetos, cronômetro em `registros_tempo`, Radar de Rentabilidade, Templates, Contratos com PDF vetorial lazy e Dashboard FMS
- [x] **Etapa 2 — Inteligência com IA (Gemini API)**: Planejador Automático de Projeto e Assistente de Contratos Split-Screen (9 blocos BR, SSE, `alerta_risco` e `undo`)
- [x] **Etapa 3 — Sincronização com GitHub**: Fine-grained PAT cifrado (AES-256-GCM), sync bidirecional com ETag `304`, publicação em lote, badges `#N` e Webhooks HMAC-SHA256
- [x] **Etapa 4 — Integração com Gmail**: OAuth 2.0 server-side, parser MIME + dupla sanitização XSS (`sanitize-html` + `DOMPurify` + `iframe sandbox`) e envio com anexo automático do PDF do contrato

### Fase 2 — Próximos Passos
- [ ] **Portal do Cliente (`/portal/:token`)**: acompanhamento de entregas visíveis ao cliente sem necessidade de conta
- [ ] **Aceite Digital de Contratos (`/assinar/:token`)**: assinatura simplificada com registro de nome, data/hora e IP
- [ ] **Propostas Interativas**: fluxo estilo *Smart Files* combinando proposta, contrato e pagamento
- [ ] **Financeiro Completo**: parcelas, cobrança via PIX / Stripe / Asaas e controle de recebimentos
- [ ] **Briefings de Onboarding**: questionários estruturados para coleta inicial do projeto com o cliente

---

<div align="center">
  Feito com foco em produtividade real, segurança em camadas e código limpo.
</div>
