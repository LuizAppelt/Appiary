# Arquitetura Firebase — SGDI Freela (FMS)

> **Contrato Arquitetural Canônico (Single Source of Truth)**  
> **Escopo:** Migração completa do SGDI Freela (repositório `Appiary/`) de Supabase para **Firebase (Auth + Cloud Firestore + Hosting + Storage progressivo + `firebase-admin` na `api_sgdi/`)**, preservando 100% da interface `ProvedorDadosApp`, compatibilidade com a API REST existente e todo o escopo funcional das **Etapas 1–4** e **Fase 2** de `PLANO_EVOLUCAO_FMS.md`.

---

## 1. Visão Geral & Estratégia Spark (R$ 0/mês)

### 1.1 Mapa de Substituição (Supabase → Firebase)

| Camada | Antes (Supabase) | Agora (Firebase) | Plano / Custo |
| :--- | :--- | :--- | :--- |
| **Autenticação** | Supabase Auth (Email/Senha + Google OAuth) | **Firebase Authentication** (`EmailAuthProvider` + `GoogleAuthProvider`) | **Spark (R$ 0)** — até 50k MAU |
| **Banco de Dados** | PostgreSQL + RLS (`auth.uid()`) | **Cloud Firestore** + `firestore.rules` (`request.auth.uid`) | **Spark (R$ 0)** — 1 GiB, 50k leituras/dia, 20k escritas/dia |
| **Tempo Real** | Supabase Realtime (`postgres_changes`) | **Firestore `onSnapshot`** (listeners nativos filtrados por `id_usuario`) | **Spark (R$ 0)** — cobrado por doc lido/alterado |
| **Hospedagem SPA** | Externa / manual | **Firebase Hosting** (`dist/` com rewrite SPA `** -> /index.html`) | **Spark (R$ 0)** — 10 GB storage, 360 MB/dia |
| **Backend REST** | Express + `@supabase/supabase-js` (`service_role`) | Express (`api_sgdi/`) + **`firebase-admin`** (`auth().verifyIdToken()` + `firestore()`) | **R$ 0 local** / qualquer host Node.js (dispensa Cloud Functions/Blaze) |
| **Storage de Arquivos** | Supabase Storage (`contratos-pdf`, `entregaveis-projetos`) | **Firebase Cloud Storage** + `storage.rules` (**Opcional / Progressivo**) | **Blaze** (ou Emulator local) — PDFs funcionam 100% client-side no Spark |

### 1.2 Estratégia de Custo Zero (Plano Spark)
1. **Núcleo 100% operacional no Spark (sem cartão de crédito):** Auth, Cloud Firestore e Firebase Hosting rodam integralmente no plano gratuito.
2. **Backend desacoplado de Cloud Functions:** `api_sgdi/` continua como servidor Node/Express independente (porta `3001`) autenticado via `firebase-admin`, eliminando a obrigatoriedade de Blaze para webhooks GitHub, OAuth Gmail, Gemini API e rotas `/api/demandas` / `/api/usuarios`.
3. **Storage progressivo:** `storage.rules` já define o isolamento estrito para `contratos-pdf/{uid}/...` e `entregaveis-projetos/{uid}/...`. No Spark sem bucket provisionado, a exportação de PDF de contratos via `@react-pdf/renderer` gera e baixa o arquivo diretamente no navegador; quando o Storage estiver habilitado (Blaze ou Emulator local), o upload para `contratos-pdf` e `entregaveis-projetos` é ativado via `VITE_FIREBASE_STORAGE_BUCKET` / `FIREBASE_STORAGE_BUCKET`.
4. **Eficiência de leituras no Firestore:**
   - Todo documento de coleção pertencente ao usuário carrega `id_usuario` desnormalizado → Security Rules avaliam `resource.data.id_usuario == request.auth.uid` em **O(1) sem nenhum `get()` extra** (evitando custos duplicados de leitura nas regras).
   - Listeners `onSnapshot` no `FirebaseDataProvider` sempre filtram por `where('id_usuario', '==', user.uid)`.

### 1.3 Diagrama de Arquitetura Firebase

```mermaid
flowchart TB
    subgraph Browser["Frontend SPA — React 18 + Vite (:8080) / Firebase Hosting"]
        UI["Páginas SGDI / FMS: Board, Dashboard, Logs, Settings + Clientes, Projetos, Contratos, Templates"]
        AUTH_C["ProvedorAutenticacao (Firebase Auth Web SDK: Email/Senha + Google)"]
        PD["FirebaseDataProvider (ProvedorDadosApp + TanStack Query + Firestore onSnapshot)"]
        PDF["@react-pdf/renderer (PDF vetorial client-side)"]
    end

    subgraph Firebase["Firebase Cloud (Spark R$ 0 + Storage Progressivo)"]
        FAuth["Firebase Auth (ID Token JWT)"]
        FS["Cloud Firestore + firestore.rules (id_usuario == request.auth.uid)"]
        FS_SEC["Coleções Backend-Only (Rules: allow read, write: if false): integracoes_usuario, projeto_integracao_github, github_webhook_entregas"]
        FStore["Firebase Storage + storage.rules (Opcional/Blaze): contratos-pdf/{uid}/, entregaveis-projetos/{uid}/"]
    end

    subgraph Backend["Backend REST — api_sgdi (Express + TypeScript :3001)"]
        MW["Middlewares: autenticarJwtFirebase (verifyIdToken) | autenticarApiKey (legado) | CORS Allowlist | rawBody"]
        ADM["firebase-admin (Auth + Firestore + Storage opcional)"]
        CRYPTO["criptografia.servico.ts (AES-256-GCM + AAD)"]
        SVCS["Serviços: demandas, usuarios, IA (Gemini), GitHub, Gmail"]
    end

    UI --> AUTH_C & PD & PDF
    AUTH_C <-->|"Sign-in / ID Token"| FAuth
    PD <-->|"SDK + onSnapshot + Rules"| FS
    PDF -.->|"Upload opcional (se Storage ativo)"| FStore

    UI -->|"Authorization: Bearer <Firebase ID Token>"| MW
    MW -->|"verifyIdToken(token)"| ADM
    MW --> SVCS
    SVCS --> CRYPTO
    SVCS --> ADM
    ADM <-->|"Admin SDK (bypassa Rules)"| FS & FS_SEC
    ADM -.->|"Lê PDF contrato (se Storage ativo)"| FStore
```

---

## 2. Contrato Canônico do Cloud Firestore

> **REGRA DE OURO PARA WORKERS (`frontend-firebase`, `backend-firebase`, `firestore-rules-author`):**  
> Todos os nomes de coleções, formatos de ID, nomes de campos e tipos listados abaixo são **estritos e vinculantes**.

### 2.1 Convenções Globais
1. **Nomenclatura:** `snake_case` em PT-BR para coleções e campos (`criado_em`, `atualizado_em`, `id_usuario`, `id_cartao`, etc.), 100% alinhada aos tipos existentes (`src/tipos/quadro.ts`, `src/tipos/auditoria.ts`, `api_sgdi/src/tipos/index.ts`) e a `PLANO_EVOLUCAO_FMS.md`.
2. **Identificadores (`id`):**
   - `doc.id` é sempre `string` no Firestore. Ao hidratar objetos no frontend e na `api_sgdi/`, retornar `id: doc.id` (compatível com `string` no frontend e `number | string` na `api_sgdi/`).
   - **IDs Determinísticos (enforçam unicidade nativa no Firestore):**
     - `usuarios/{uid}` → Doc ID **igual ao `uid` do Firebase Auth** (e campo `id_usuario: uid` duplicado no corpo para uniformidade).
     - `integracoes_usuario/{id_usuario}_{provedor}` → ex.: `abc123_github`, `abc123_gmail` (garante `UNIQUE (id_usuario, provedor)`).
     - `projeto_integracao_github/{id_projeto}` → garante relação `1:1` com `projetos/{id_projeto}`.
     - `github_webhook_entregas/{delivery_id}` → Doc ID = header `X-GitHub-Delivery` (garante idempotência via `docRef.create()`).
     - `emails_projetos_vinculos/{id_usuario}_{gmail_thread_id}` → garante `UNIQUE (id_usuario, gmail_thread_id)`.
   - **IDs Auto-gerados (`addDoc` / `collection.doc()`):**
     - `cartoes`, `checklists`, `itens_checklist`, `comentarios`, `logs_auditoria`, `clientes`, `projetos`, `templates`, `contratos`, `registros_tempo`, `anexos`.
3. **Datas e Timestamps:**
   - **Formato canônico de escrita (frontend e backend):** **string ISO-8601 UTC** (`new Date().toISOString()`, ex.: `"2026-12-05T22:30:00.000Z"`) para campos de data/hora (`criado_em`, `atualizado_em`, `iniciado_em`, `finalizado_em`, etc.), e **`"YYYY-MM-DD"`** (ou `null`) para datas puras (`data_vencimento`, `data_inicio`, `data_entrega`).
   - **Justificativa:** strings ISO-8601 UTC ordenam cronologicamente no Firestore (`orderBy('criado_em', 'desc')`), preservam 100% dos tipos TypeScript existentes (`string`), evitam falhas em `.slice(0, 10)` / `date-fns` / JSON REST e mantêm paridade com fallbacks em memória.
   - Leitores podem opcionalmente normalizar objetos `Timestamp` via helper `normalizarIso(val)` caso um documento externo use `serverTimestamp()`.
4. **Isolamento Multi-Tenant (`id_usuario` obrigatório):**
   - Toda coleção acessível ao cliente **DEVE** persistir `id_usuario: string` igual ao `uid` do dono.
   - Toda query client-side de listagem **DEVE** incluir `.where('id_usuario', '==', user.uid)` para satisfazer as `firestore.rules` (sem `where`, o Firestore rejeita a query inteira com `permission-denied`).
5. **Escritas Atômicas / Transações (Substituindo SQL RPCs e `ON DELETE CASCADE`):**
   - **Exclusão de Cartão (`useDeleteCard`):** usar `writeBatch(db)` para apagar o cartão + comentários (`id_cartao`) + checklists (`id_cartao`) + itens_checklist (`id_cartao`) do mesmo `id_usuario` (em chunks de até 500 ops).
   - **Exclusão de Checklist (`useDeleteChecklist`):** usar `writeBatch(db)` para apagar o checklist + `itens_checklist` (`id_checklist`).
   - **Planejamento com IA (Etapa 2 — substitui RPC `aplicar_planejamento_ia`):** usar `writeBatch(db)` (ou `runTransaction` no backend/frontend) criando `cartoes` (`origem: 'ia'`), `checklists`, `itens_checklist`, atualizando `projetos.horas_estimadas` e inserindo registro em `logs_auditoria`.

---

### 2.2 Coleções Atuais (Compatíveis 100% com o App Hoje)

#### 1) `usuarios`
- **Doc ID:** `{uid}` (Firebase Auth UID). *(Nota: registros criados via API legada `POST /api/usuarios` sem conta Auth podem usar auto-ID com `id_usuario: null`.)*
- **Acesso Client Rules:** `read, write` apenas se `request.auth.uid == userId` (e `resource.data.id_usuario == request.auth.uid` em updates/queries).
- **Campos:**

| Campo | Tipo | Obrigatório | Padrão / Observação |
| :--- | :--- | :---: | :--- |
| `id_usuario` | `string \| null` | Sim | Igual ao `uid` do Firebase Auth |
| `nome_completo` | `string` | Sim | Nome de exibição |
| `iniciais` | `string` | Sim | 2 letras maiúsculas (ex.: `"AP"`) |
| `email` | `string` | Sim | E-mail do usuário |
| `funcao` | `string` | Sim | `'owner' \| 'admin' \| 'member' \| 'Membro' \| 'Administrador'` (padrão `'Membro'`) |
| `status` | `string` | Sim | `'active' \| 'pending' \| 'removed'` (padrão `'active'`) |
| `tema` | `string` | Sim | `'light' \| 'dark' \| 'system'` (padrão `'dark'`) |
| `cores_colunas` | `Record<string, string> \| null` | Não | Opcional |
| `url_avatar` | `string \| null` | Sim | URL foto Google ou `null` |
| `convidado_em` | `string \| null` | Sim | ISO-8601 ou `null` |
| `criado_em` | `string` | Sim | ISO-8601 UTC |
| `atualizado_em` | `string` | Não | ISO-8601 UTC |
| `documento` | `string \| null` | Não | FMS Etapa 1 (`{{prestador.documento}}` CPF/CNPJ) |
| `telefone` | `string \| null` | Não | FMS Etapa 1 (`{{prestador.telefone}}`) |
| `endereco` | `string \| null` | Não | FMS Etapa 1 (`{{prestador.endereco}}`) |
| `cidade` | `string \| null` | Não | FMS Etapa 1 (`{{prestador.cidade}}`) |
| `uf` | `string \| null` | Não | FMS Etapa 1 (`{{prestador.uf}}`) |
| `tipo_prestador` | `'PF' \| 'PJ'` | Não | FMS Etapa 1 (padrão `'PF'`) |

---

#### 2) `cartoes`
- **Doc ID:** Auto-gerado (`string`).
- **Acesso Client Rules:** Dono (`id_usuario == request.auth.uid`).
- **Campos:**

| Campo | Tipo | Obrigatório | Padrão / Observação |
| :--- | :--- | :---: | :--- |
| `id_usuario` | `string` | Sim | UID do dono (Firebase Auth) |
| `titulo` | `string` | Sim | Título da tarefa/demanda |
| `descricao` | `string` | Sim | Padrão `""` |
| `coluna` | `string` | Sim | `'todo' \| 'in-progress' \| 'done'` (ou id de `colunas_config` na Etapa 1) |
| `prioridade` | `string` | Sim | `'low' \| 'medium' \| 'high'` (padrão `'medium'`) |
| `data_vencimento` | `string \| null` | Sim | `'YYYY-MM-DD'` ou `null` |
| `posicao` | `number` | Sim | Ordem inteira na coluna (`>= 0`) |
| `ids_responsaveis` | `string[]` | Sim | Array de IDs de `usuarios` (padrão `[]`) |
| `criado_em` | `string` | Sim | ISO-8601 UTC |
| `atualizado_em` | `string` | Não | ISO-8601 UTC |
| `cor` | `string \| null` | Não | Cor opcional do cartão |
| `complexidade` | `string` | Não | `'low' \| 'medium' \| 'high' \| 'very-high'` (padrão `'medium'`) |
| `id_projeto` | `string \| null` | Não | FMS Etapa 1 — FK para `projetos/{id}` (padrão `null`) |
| `horas_estimadas` | `number` | Não | FMS Etapa 1 (padrão `0`) |
| `fora_escopo` | `boolean` | Não | FMS Etapa 1 — Anti-Scope Creep (padrão `false`) |
| `origem` | `string` | Não | `'manual' \| 'ia' \| 'github' \| 'template'` (padrão `'manual'`) |
| `visivel_cliente` | `boolean` | Não | Fase 2 Portal (padrão `false`) |
| `aprovacao_cliente` | `string` | Não | `'nao_requerida' \| 'pendente' \| 'aprovado' \| 'ajustes'` |
| `github_issue_id` | `number \| null` | Não | Etapa 3 GitHub |
| `github_issue_number` | `number \| null` | Não | Etapa 3 GitHub |
| `github_issue_url` | `string \| null` | Não | Etapa 3 GitHub |
| `github_issue_state` | `'open' \| 'closed' \| null` | Não | Etapa 3 GitHub |
| `github_pr_number` | `number \| null` | Não | Etapa 3 GitHub |
| `github_pr_url` | `string \| null` | Não | Etapa 3 GitHub |
| `github_labels` | `string[]` | Não | Etapa 3 GitHub (padrão `[]`) |
| `github_milestone` | `string \| null` | Não | Etapa 3 GitHub |
| `github_synced_at` | `string \| null` | Não | Etapa 3 GitHub (ISO-8601) |
| `github_remote_updated_at` | `string \| null` | Não | Etapa 3 GitHub (ISO-8601) |

---

#### 3) `checklists`
- **Doc ID:** Auto-gerado (`string`).
- **Acesso Client Rules:** Dono (`id_usuario == request.auth.uid`).
- **Campos:**

| Campo | Tipo | Obrigatório | Padrão / Observação |
| :--- | :--- | :---: | :--- |
| `id_usuario` | `string` | Sim | UID do dono (permite Rules O(1) sem `get()`) |
| `id_cartao` | `string` | Sim | Doc ID em `cartoes` |
| `titulo` | `string` | Sim | Título do checklist |
| `prioridade` | `string` | Não | `'low' \| 'medium' \| 'high'` (padrão `'medium'`) |
| `posicao` | `number` | Sim | Ordem inteira (`0..4`, máx. 5 por cartão) |
| `criado_em` | `string` | Sim | ISO-8601 UTC |

---

#### 4) `itens_checklist`
- **Doc ID:** Auto-gerado (`string`).
- **Acesso Client Rules:** Dono (`id_usuario == request.auth.uid`).
- **Campos:**

| Campo | Tipo | Obrigatório | Padrão / Observação |
| :--- | :--- | :---: | :--- |
| `id_usuario` | `string` | Sim | UID do dono (**obrigatório no Firestore** para Rules O(1) e query em lote!) |
| `id_cartao` | `string` | Não (recomendado) | Doc ID em `cartoes` (otimiza `useCard` e cascade delete) |
| `id_checklist` | `string` | Sim | Doc ID em `checklists` |
| `titulo` | `string` | Sim | Texto do item |
| `esta_concluido` | `boolean` | Sim | Padrão `false` |
| `posicao` | `number` | Sim | Ordem inteira |
| `criado_em` | `string` | Sim | ISO-8601 UTC |

---

#### 5) `comentarios`
- **Doc ID:** Auto-gerado (`string`).
- **Acesso Client Rules:** Dono (`id_usuario == request.auth.uid`).
- **Campos:**

| Campo | Tipo | Obrigatório | Padrão / Observação |
| :--- | :--- | :---: | :--- |
| `id_usuario` | `string` | Sim | UID do dono |
| `id_cartao` | `string` | Sim | Doc ID em `cartoes` |
| `id_autor` | `string` | Sim | UID ou Doc ID em `usuarios` |
| `autor_nome` | `string` | Não | Desnormalização opcional para exibição rápida |
| `conteudo` | `string` | Sim | Texto não vazio do comentário |
| `visivel_cliente` | `boolean` | Não | Fase 2 Portal (padrão `false`) |
| `autor_externo_nome` | `string \| null` | Não | Fase 2 Portal |
| `criado_em` | `string` | Sim | ISO-8601 UTC |

---

#### 6) `logs_auditoria`
- **Doc ID:** Auto-gerado (`string`).
- **Acesso Client Rules:** Dono (`id_usuario == request.auth.uid`) — `read` e `create` permitidos ao dono; `update` e `delete` **bloqueados** (trilha de auditoria append-only / imutável para integridade!).
- **Campos:**

| Campo | Tipo | Obrigatório | Padrão / Observação |
| :--- | :--- | :---: | :--- |
| `id_usuario` | `string` | Sim | UID do dono |
| `usuario_nome` | `string` | Sim | Nome de exibição do ator |
| `usuario_email` | `string \| null` | Sim | E-mail do ator |
| `acao` | `string` | Sim | `'CRIACAO' \| 'ATUALIZACAO' \| 'EXCLUSAO' \| 'MOVIMENTACAO' \| 'STATUS' \| 'CRONOMETRO' \| 'CONFIGURACAO' \| 'ACESSO' \| 'IA_PLANEJAMENTO' \| 'SYNC_GITHUB' \| 'ENVIO_EMAIL'` |
| `entidade` | `string` | Sim | `'Demanda' \| 'Checklist' \| 'Comentário' \| 'Cronômetro' \| 'Sistema' \| 'Perfil' \| 'Cliente' \| 'Projeto' \| 'Contrato' \| 'Template' \| 'IA' \| 'GitHub' \| 'Email'` |
| `entidade_id` | `string \| null` | Sim | ID da entidade afetada |
| `entidade_titulo` | `string \| null` | Sim | Título/referência da entidade |
| `detalhes` | `string` | Sim | Descrição legível do evento |
| `metadados` | `Record<string, unknown> \| null` | Sim | Objeto JSON sem PII sensível |
| `criado_em` | `string` | Sim | ISO-8601 UTC |

---

### 2.3 Coleções FMS (Etapa 1 — Evolução Freelance Management System)

Todas isoladas por `id_usuario == request.auth.uid` em `firestore.rules`.

#### 7) `clientes`
- **Doc ID:** Auto-gerado (`string`).
- **Campos obrigatórios:** `id_usuario: string`, `nome: string`, `email: string`, `email_lower: string` (para busca case-insensitive de threads Gmail), `status: 'lead' | 'ativo' | 'pausado' | 'arquivado'`, `notas: string`, `criado_em: string`, `atualizado_em: string`.
- **Campos opcionais:** `empresa: string | null`, `telefone: string | null`, `documento: string | null` (CPF/CNPJ), `endereco: string | null`.

#### 8) `projetos`
- **Doc ID:** Auto-gerado (`string`).
- **Campos obrigatórios:** `id_usuario: string`, `id_cliente: string`, `titulo: string`, `descricao: string`, `status: 'lead' | 'proposta' | 'em_andamento' | 'revisao' | 'pausado' | 'concluido' | 'cancelado'`, `tipo_cobranca: 'fixo' | 'hora' | 'recorrente'`, `valor_total: number`, `valor_hora_meta: number`, `horas_estimadas: number`, `colunas_config: Array<{ id: string; label: string; icon: string }>`, `github_branch_padrao: string` (`'main'`), `github_sync_ativo: boolean`, `github_resumo_cache: Record<string, unknown>`, `token_portal: string` (UUID v4), `portal_ativo: boolean`, `criado_em: string`, `atualizado_em: string`.
- **Campos opcionais:** `data_inicio: string | null`, `data_entrega: string | null`, `github_repo_owner: string | null`, `github_repo_nome: string | null`, `github_repo_url: string | null`, `github_ultimo_sync_em: string | null`.

#### 9) `templates`
- **Doc ID:** Auto-gerado (`string`).
- **Campos obrigatórios:** `id_usuario: string`, `tipo: 'projeto' | 'checklist' | 'contrato' | 'proposta' | 'email'`, `titulo: string`, `descricao: string`, `conteudo_texto: string`, `estrutura_json: Record<string, unknown>`, `variaveis: string[]`, `criado_em: string`, `atualizado_em: string`.

#### 10) `contratos`
- **Doc ID:** Auto-gerado (`string`).
- **Campos obrigatórios:** `id_usuario: string`, `id_cliente: string`, `titulo: string`, `conteudo_markdown: string`, `valor: number`, `status: 'rascunho' | 'enviado' | 'visualizado' | 'assinado' | 'recusado' | 'cancelado'`, `gerado_por_ia: boolean`, `metadados_ia: Record<string, unknown>`, `token_assinatura: string` (UUID v4), `criado_em: string`, `atualizado_em: string`.
- **Campos opcionais:** `id_projeto: string | null`, `id_template: string | null`, `arquivo_pdf_path: string | null`, `assinado_em: string | null`, `assinatura_nome: string | null`, `assinatura_ip: string | null`.

#### 11) `registros_tempo`
- **Doc ID:** Auto-gerado (`string`).
- **Campos obrigatórios:** `id_usuario: string`, `id_cartao: string`, `id_projeto: string | null`, `iniciado_em: string` (ISO-8601), `finalizado_em: string | null` (`null` enquanto cronômetro está rodando), `duracao_segundos: number` (`>= 0`), `motivo_pausa: string | null`, `tipo: 'sessao' | 'pausa' | 'conclusao' | 'manual'`, `faturavel: boolean`, `criado_em: string`.

#### 12) `anexos`
- **Doc ID:** Auto-gerado (`string`).
- **Campos obrigatórios:** `id_usuario: string`, `entidade_tipo: 'projeto' | 'cartao' | 'contrato' | 'cliente'`, `entidade_id: string`, `nome_arquivo: string`, `mime_type: string | null`, `tamanho_bytes: number`, `bucket: 'contratos-pdf' | 'entregaveis-projetos'`, `storage_path: string`, `visivel_cliente: boolean`, `criado_em: string`.

---

### 2.4 Coleções Backend-Only & Integrações (Etapas 3–4)

> **Isolamento de Segurança:** As coleções 13, 14 e 15 **DEVEM** ter `allow read, write: if false;` em `firestore.rules` (acesso exclusivo via `firebase-admin` na `api_sgdi/`).

#### 13) `integracoes_usuario` *(BACKEND-ONLY)*
- **Doc ID:** `{id_usuario}_{provedor}` (ex.: `uid123_github`, `uid123_gmail`).
- **Acesso Client Rules:** `allow read, write: if false;`.
- **Campos:** `id_usuario: string`, `provedor: 'github' | 'gmail'`, `tipo_credencial: 'pat' | 'oauth'`, `conta_externa: string | null`, `conta_externa_id: string | null`, `access_token_enc: string` (AES-256-GCM `v1:iv:tag:cipher`), `refresh_token_enc: string | null`, `token_expira_em: string | null`, `refresh_emitido_em: string | null`, `escopos: string[]`, `status: 'ativo' | 'expirado' | 'revogado' | 'erro'`, `ultimo_erro: string | null`, `metadados: Record<string, unknown>`, `criado_em: string`, `atualizado_em: string`.

#### 14) `projeto_integracao_github` *(BACKEND-ONLY)*
- **Doc ID:** `{id_projeto}`.
- **Acesso Client Rules:** `allow read, write: if false;`.
- **Campos:** `id_projeto: string`, `id_usuario: string`, `webhook_id: number | null`, `webhook_secret_enc: string | null` (AES-256-GCM), `etag_issues: string | null`, `sincronizar_status_reverso: boolean`, `atualizado_em: string`.

#### 15) `github_webhook_entregas` *(BACKEND-ONLY)*
- **Doc ID:** `{delivery_id}` (header `X-GitHub-Delivery`).
- **Acesso Client Rules:** `allow read, write: if false;`.
- **Campos:** `delivery_id: string`, `id_projeto: string`, `evento: string`, `recebido_em: string`.

#### 16) `emails_projetos_vinculos` *(Leitura do dono; escrita via backend ou dono)*
- **Doc ID:** `{id_usuario}_{gmail_thread_id}`.
- **Acesso Client Rules:** `allow read: if resource.data.id_usuario == request.auth.uid;` (e opcionalmente `write` do dono com `id_usuario == request.auth.uid` imutável, ou `write: if false` se criado apenas pela `api_sgdi/` — recomendamos permitir `read` do dono e `delete` do dono caso queira desvincular, mantendo criação/atualização segura com validação de `id_usuario == request.auth.uid`).
- **Campos:** `id_usuario: string`, `id_cliente: string | null`, `id_projeto: string | null`, `gmail_thread_id: string`, `assunto: string | null`, `ultima_interacao_em: string | null`, `criado_em: string`.

---

## 3. Matriz de Segurança para `firestore.rules` e `storage.rules`

| Coleção | `get` / `list` (Client) | `create` (Client) | `update` (Client) | `delete` (Client) | Backend (`firebase-admin`) |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `usuarios/{uid}` | `auth.uid == uid` | `auth.uid == uid` && `id_usuario == uid` | `auth.uid == uid` && `id_usuario` imutável | `false` (ou `auth.uid == uid`) | Total |
| `cartoes` | `resource.id_usuario == auth.uid` | `req.id_usuario == auth.uid` | dono + `id_usuario` imutável | dono | Total |
| `checklists` | `resource.id_usuario == auth.uid` | `req.id_usuario == auth.uid` | dono + `id_usuario` imutável | dono | Total |
| `itens_checklist` | `resource.id_usuario == auth.uid` | `req.id_usuario == auth.uid` | dono + `id_usuario` imutável | dono | Total |
| `comentarios` | `resource.id_usuario == auth.uid` | `req.id_usuario == auth.uid` | dono + `id_usuario` imutável | dono | Total |
| `logs_auditoria` | `resource.id_usuario == auth.uid` | `req.id_usuario == auth.uid` | **`false`** (imutável) | **`false`** (imutável) | Total |
| `clientes`, `projetos`, `templates`, `contratos`, `registros_tempo`, `anexos` | `resource.id_usuario == auth.uid` | `req.id_usuario == auth.uid` | dono + `id_usuario` imutável | dono | Total |
| `emails_projetos_vinculos` | `resource.id_usuario == auth.uid` | `req.id_usuario == auth.uid` | dono + `id_usuario` imutável | dono | Total |
| `integracoes_usuario` | **`false`** | **`false`** | **`false`** | **`false`** | Total |
| `projeto_integracao_github` | **`false`** | **`false`** | **`false`** | **`false`** | Total |
| `github_webhook_entregas` | **`false`** | **`false`** | **`false`** | **`false`** | Total |
| `/{document=**}` (fallback) | **`false`** | **`false`** | **`false`** | **`false`** | — |

### Firebase Storage (`storage.rules`)
- `contratos-pdf/{userId}/{contratoId}/{fileName}`: somente `request.auth.uid == userId`; escrita exige `contentType == 'application/pdf'` e `size <= 15 MB`.
- `entregaveis-projetos/{userId}/{projetoId}/{allFiles=**}`: somente `request.auth.uid == userId`; escrita exige `size <= 25 MB` e bloqueia MIME types executáveis/HTML (`text/html`, `javascript`, `x-msdownload`).
- Demais caminhos: `allow read, write: if false;` (fail-closed).

---

## 4. Arquitetura do Frontend (`src/`)

### 4.1 Módulo de Integração (`src/integracoes/firebase/`)
- `cliente.ts`: inicializa `initializeApp(firebaseConfig)` usando exclusivamente `import.meta.env.VITE_FIREBASE_*`; exporta `auth` (`getAuth`), `db` (`getFirestore`), `storage` (`getStorage` apenas quando `VITE_FIREBASE_STORAGE_BUCKET` estiver definido), `firebaseConfigurado: boolean` e conexão opcional aos Emulators quando `VITE_FIREBASE_USE_EMULATOR === 'true'` (Auth `127.0.0.1:9099`, Firestore `127.0.0.1:8081`, Storage `127.0.0.1:9199`).
- `tipos.ts`: tipos TypeScript canônicos dos documentos Firestore para todas as coleções.

### 4.2 Autenticação (`src/lib/autenticacao/provedor-autenticacao.tsx`)
- Usa `onAuthStateChanged(auth, ...)` do Firebase Auth.
- Preserva a interface pública `ContextoAutenticacao` (`usuario`, `sessao`, `carregando`, `desconectar` e aliases `user`, `session`, `loading`, `signOut`), expondo também `obterIdToken()` (`user.getIdToken()`) para chamadas autenticadas à `api_sgdi/`.
- **Sincronização de perfil:** em login, executa `getDoc(doc(db, 'usuarios', u.uid))` e, se inexistente, cria `setDoc(doc(db, 'usuarios', u.uid), { id_usuario: u.uid, nome_completo, iniciais, email, url_avatar, funcao: 'Membro', status: 'active', tema: 'dark', convidado_em: null, criado_em: nowIso })`.
- **Login com Google:** `signInWithPopup(auth, new GoogleAuthProvider())` (com fallback limpo ou tratamento de erro para popups bloqueados).
- **Atualização de senha (`useUpdatePassword`):** `reauthenticateWithCredential` (com `EmailAuthProvider.credential`) + `updatePassword(auth.currentUser, newPassword)`.

### 4.3 Tempo Real (`FirebaseDataProvider` em `src/lib/provedor-dados/provedor.tsx`)
- Substitui o canal `supabase.channel('sgdi-mudancas-tempo-real')` por assinaturas **`onSnapshot`** do Firestore filtradas por `where('id_usuario', '==', user.uid)` para `cartoes`, `checklists`, `itens_checklist`, `comentarios`, `logs_auditoria` e `doc(db, 'usuarios', user.uid)`.
- Quando um snapshot muda, invalida as query keys correspondentes do TanStack Query (`["cards"]`, `["card"]`, `["comments"]`, `["comment-counts"]`, `["profile"]`, `["audit-logs"]`, KPIs do dashboard), garantindo sincronização multi-aba em tempo real com cleanup garantido no `return () => unsubs.forEach(u => u())`.

---

## 5. Arquitetura do Backend (`api_sgdi/`)

### 5.1 Inicialização `firebase-admin` (`api_sgdi/src/servicos/firebase.servico.ts`)
- Suporta **três modos transparentes** (prioridade em ordem):
  1. **Variáveis explícitas** (`FIREBASE_PROJECT_ID` + `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY`, convertendo `\\n` → `\n` automaticamente).
  2. **Application Default Credentials** (`GOOGLE_APPLICATION_CREDENTIALS` apontando para o arquivo JSON local da Service Account).
  3. **Fallback resiliente em memória** quando nenhuma credencial estiver configurada (mantém 100% dos testes unitários e `npm run api:test` passando offline sem credenciais reais!).
- Exporta `obterFirebaseAdmin()`, `obterFirestore()`, `obterFirebaseAuth()` e `obterFirebaseStorage()` (retornando `null` em modo fallback sem credenciais).

### 5.2 Middlewares de Autenticação (`api_sgdi/src/middlewares/autenticacao.ts`)
1. **`autenticarApiKey` (preservado 100% intacto):** continua protegendo `/api/demandas` e `/api/usuarios` via `X-API-Key` ou `Authorization: Bearer <API_KEY>` (zero quebra nos testes e integrações existentes).
2. **`autenticarJwtFirebase` (substitui `autenticarJwtSupabase`):**
   - Extrai `Authorization: Bearer <firebase_id_token>`.
   - Valida com `obterFirebaseAuth().verifyIdToken(token)`.
   - Injeta `req.usuarioId = decoded.uid` e `req.usuarioEmail = decoded.email`.
   - Em caso de falha/ausência, responde `401` no envelope padrão:
     ```json
     {
       "sucesso": false,
       "erro": "Não autorizado",
       "codigo_erro": "NAO_AUTORIZADO",
       "mensagem": "Token Firebase ausente, inválido ou expirado.",
       "codigo_status": 401
     }
     ```

---

## 6. Variáveis de Ambiente Canônicas

### Frontend (`Appiary/.env`)
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET` *(opcional no Spark)*
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_MEASUREMENT_ID` *(opcional)*
- `VITE_FIREBASE_USE_EMULATOR` *(opcional, `'true'` em dev com emulators)*
- `VITE_API_SGDI_URL` *(padrão `http://localhost:3001`)*

### Backend (`Appiary/api_sgdi/.env`)
- **Base:** `PORT`, `NODE_ENV`, `API_KEY`
- **Firebase Admin:** `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `FIREBASE_STORAGE_BUCKET` *(opcional)*, ou `GOOGLE_APPLICATION_CREDENTIALS`; Emulators: `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`
- **FMS / Segurança:** `FRONTEND_URL`, `API_BASE_URL`, `CORS_ORIGENS_PERMITIDAS`, `INTEGRACOES_MASTER_KEY`
- **Etapa 2 (IA):** `GEMINI_API_KEY`, `GEMINI_MODEL_RAPIDO`, `GEMINI_MODEL_CONTRATO`, `IA_TIMEOUT_MS`, `IA_RATE_LIMIT_JANELA_MS`, `IA_RATE_LIMIT_MAX_ITERACAO`, `IA_RATE_LIMIT_MAX_GERACAO`
- **Etapa 3 (GitHub):** `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`
- **Etapa 4 (Gmail):** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`

---

## 7. Portas e Desenvolvimento Local (Firebase Emulators)

> **Atenção:** O Vite roda na porta **`8080`** (`vite.config.ts`). Por isso, em `firebase.json`, o **Firestore Emulator** usa explicitamente a porta **`8081`** (evitando colisão com o frontend).

| Serviço | Porta | Observação |
| :--- | :---: | :--- |
| Frontend Vite (`npm run dev`) | `8080` | `http://localhost:8080` |
| Backend Express (`npm run api:dev`) | `3001` | `http://localhost:3001` |
| Firebase Emulator UI | `4000` | `http://localhost:4000` |
| Firebase Hosting Emulator | `5000` | `http://localhost:5000` |
| Cloud Firestore Emulator | **`8081`** | `FIRESTORE_EMULATOR_HOST=127.0.0.1:8081` |
| Firebase Auth Emulator | `9099` | `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099` |
| Firebase Storage Emulator | `9199` | Testar uploads/regras sem precisar de Blaze |

### Comandos de Deploy (Firebase CLI)
```bash
# 1. Subir emuladores locais (Auth + Firestore + Storage + UI)
firebase emulators:start

# 2. Publicar regras e índices compostos no Cloud Firestore / Storage
firebase deploy --only firestore:rules,firestore:indexes,storage

# 3. Build do frontend e deploy no Firebase Hosting
npm run build
firebase deploy --only hosting
```
