/**
 * Tipos canônicos dos documentos Cloud Firestore — SGDI Freela (FMS).
 * Alinhados integralmente ao contrato definido em ARQUITETURA_FIREBASE.md.
 */

export const COLECOES_FIRESTORE = {
  USUARIOS: "usuarios",
  CARTOES: "cartoes",
  CHECKLISTS: "checklists",
  ITENS_CHECKLIST: "itens_checklist",
  COMENTARIOS: "comentarios",
  LOGS_AUDITORIA: "logs_auditoria",
  CLIENTES: "clientes",
  PROJETOS: "projetos",
  TEMPLATES: "templates",
  CONTRATOS: "contratos",
  REGISTROS_TEMPO: "registros_tempo",
  ANEXOS: "anexos",
  EMAILS_PROJETOS_VINCULOS: "emails_projetos_vinculos",
} as const;

export type NomeColecaoFirestore =
  (typeof COLECOES_FIRESTORE)[keyof typeof COLECOES_FIRESTORE];

export type TipoPrestador = "PF" | "PJ";
export type OrigemCartao = "manual" | "ia" | "github" | "template";
export type AprovacaoCliente =
  | "nao_requerida"
  | "pendente"
  | "aprovado"
  | "ajustes";
export type StatusCliente = "lead" | "ativo" | "pausado" | "arquivado";
export type StatusProjeto =
  | "lead"
  | "proposta"
  | "em_andamento"
  | "revisao"
  | "pausado"
  | "concluido"
  | "cancelado";
export type TipoCobrancaProjeto = "fixo" | "hora" | "recorrente";
export type TipoTemplate =
  | "projeto"
  | "checklist"
  | "contrato"
  | "proposta"
  | "email";
export type StatusContrato =
  | "rascunho"
  | "enviado"
  | "visualizado"
  | "assinado"
  | "recusado"
  | "cancelado";
export type TipoRegistroTempo = "sessao" | "pausa" | "conclusao" | "manual";
export type EntidadeAnexo = "projeto" | "cartao" | "contrato" | "cliente";
export type BucketAnexo = "contratos-pdf" | "entregaveis-projetos";

export interface ColunaConfigProjeto {
  id: string;
  label: string;
  icon: string;
}

export interface ChecklistTemplateProjeto {
  titulo: string;
  prioridade?: "low" | "medium" | "high";
  itens?: string[];
}

export interface CartaoTemplateProjeto {
  titulo: string;
  descricao?: string;
  coluna?: string;
  prioridade?: "low" | "medium" | "high";
  complexidade?: "low" | "medium" | "high" | "very-high";
  horas_estimadas?: number;
  fora_escopo?: boolean;
  checklists?: ChecklistTemplateProjeto[];
}

export interface EstruturaTemplateProjeto {
  colunas_config?: ColunaConfigProjeto[];
  tarefas?: CartaoTemplateProjeto[];
  cartoes?: CartaoTemplateProjeto[];
  tipo_cobranca?: TipoCobrancaProjeto;
  valor_hora_meta?: number;
  horas_estimadas?: number;
}

/** Coleção `usuarios` — Doc ID = `{uid}` do Firebase Auth */
export interface UsuarioDoc {
  id?: string;
  id_usuario: string | null;
  nome_completo: string;
  iniciais: string;
  email: string;
  funcao: string;
  status: string;
  tema: string;
  url_avatar: string | null;
  convidado_em: string | null;
  criado_em: string;
  atualizado_em?: string;
  cores_colunas?: Record<string, string> | null;
  documento?: string | null;
  telefone?: string | null;
  endereco?: string | null;
  cidade?: string | null;
  uf?: string | null;
  tipo_prestador?: TipoPrestador;
}

/** Coleção `cartoes` — Doc ID auto-gerado */
export interface CartaoDoc {
  id?: string;
  id_usuario: string;
  titulo: string;
  descricao: string;
  coluna: string;
  prioridade: string;
  data_vencimento: string | null;
  posicao: number;
  ids_responsaveis: string[];
  criado_em: string;
  atualizado_em?: string;
  cor?: string | null;
  complexidade?: string;
  id_projeto?: string | null;
  horas_estimadas?: number;
  fora_escopo?: boolean;
  origem?: OrigemCartao;
  visivel_cliente?: boolean;
  aprovacao_cliente?: AprovacaoCliente;
  github_issue_id?: number | null;
  github_issue_number?: number | null;
  github_issue_url?: string | null;
  github_issue_state?: "open" | "closed" | null;
  github_pr_number?: number | null;
  github_pr_url?: string | null;
  github_labels?: string[];
  github_milestone?: string | null;
  github_synced_at?: string | null;
  github_remote_updated_at?: string | null;
}

/** Coleção `checklists` — Doc ID auto-gerado */
export interface ChecklistDoc {
  id?: string;
  id_usuario: string;
  id_cartao: string;
  titulo: string;
  prioridade?: string;
  posicao: number;
  criado_em: string;
  atualizado_em?: string;
}

/** Coleção `itens_checklist` — Doc ID auto-gerado */
export interface ItemChecklistDoc {
  id?: string;
  id_usuario: string;
  id_cartao?: string | null;
  id_checklist: string;
  titulo: string;
  esta_concluido: boolean;
  posicao: number;
  criado_em: string;
  atualizado_em?: string;
}

/** Coleção `comentarios` — Doc ID auto-gerado */
export interface ComentarioDoc {
  id?: string;
  id_usuario: string;
  id_cartao: string;
  id_autor: string;
  autor_nome?: string;
  conteudo: string;
  visivel_cliente?: boolean;
  autor_externo_nome?: string | null;
  criado_em: string;
  atualizado_em?: string;
}

/** Coleção `logs_auditoria` — Doc ID auto-gerado (append-only) */
export interface LogAuditoriaDoc {
  id?: string;
  id_usuario: string;
  usuario_nome: string;
  usuario_email: string | null;
  acao: string;
  entidade: string;
  entidade_id: string | null;
  entidade_titulo: string | null;
  detalhes: string;
  metadados: Record<string, unknown> | null;
  criado_em: string;
}

/** Coleção `clientes` — FMS Etapa 1 */
export interface ClienteDoc {
  id?: string;
  id_usuario: string;
  nome: string;
  email: string;
  email_lower: string;
  status: StatusCliente;
  notas: string;
  criado_em: string;
  atualizado_em: string;
  empresa?: string | null;
  telefone?: string | null;
  documento?: string | null;
  endereco?: string | null;
}

/** Coleção `projetos` — FMS Etapa 1 */
export interface ProjetoDoc {
  id?: string;
  id_usuario: string;
  id_cliente: string;
  titulo: string;
  descricao: string;
  status: StatusProjeto;
  tipo_cobranca: TipoCobrancaProjeto;
  valor_total: number;
  valor_hora_meta: number;
  horas_estimadas: number;
  colunas_config: ColunaConfigProjeto[];
  github_branch_padrao: string;
  github_sync_ativo: boolean;
  github_resumo_cache: Record<string, unknown>;
  token_portal: string;
  portal_ativo: boolean;
  criado_em: string;
  atualizado_em: string;
  data_inicio?: string | null;
  data_entrega?: string | null;
  github_repo_owner?: string | null;
  github_repo_nome?: string | null;
  github_repo_url?: string | null;
  github_ultimo_sync_em?: string | null;
}

/** Coleção `templates` — FMS Etapa 1 */
export interface TemplateDoc {
  id?: string;
  id_usuario: string;
  tipo: TipoTemplate;
  titulo: string;
  descricao: string;
  conteudo_texto: string;
  estrutura_json: Record<string, unknown>;
  variaveis: string[];
  criado_em: string;
  atualizado_em: string;
}

/** Coleção `contratos` — FMS Etapa 1 */
export interface ContratoDoc {
  id?: string;
  id_usuario: string;
  id_cliente: string;
  titulo: string;
  conteudo_markdown: string;
  valor: number;
  status: StatusContrato;
  gerado_por_ia: boolean;
  metadados_ia: Record<string, unknown>;
  token_assinatura: string;
  criado_em: string;
  atualizado_em: string;
  id_projeto?: string | null;
  id_template?: string | null;
  arquivo_pdf_path?: string | null;
  assinado_em?: string | null;
  assinatura_nome?: string | null;
  assinatura_ip?: string | null;
}

/** Coleção `registros_tempo` — FMS Etapa 1 */
export interface RegistroTempoDoc {
  id?: string;
  id_usuario: string;
  id_cartao: string;
  id_projeto: string | null;
  iniciado_em: string;
  finalizado_em: string | null;
  duracao_segundos: number;
  motivo_pausa: string | null;
  tipo: TipoRegistroTempo;
  faturavel: boolean;
  criado_em: string;
  atualizado_em?: string;
}

/** Coleção `anexos` — FMS Etapa 1 */
export interface AnexoDoc {
  id?: string;
  id_usuario: string;
  entidade_tipo: EntidadeAnexo;
  entidade_id: string;
  nome_arquivo: string;
  mime_type: string | null;
  tamanho_bytes: number;
  bucket: BucketAnexo;
  storage_path: string;
  visivel_cliente: boolean;
  criado_em: string;
  atualizado_em?: string;
}

/** Coleção `emails_projetos_vinculos` — FMS Etapa 4 */
export interface EmailProjetoVinculoDoc {
  id?: string;
  id_usuario: string;
  id_cliente: string | null;
  id_projeto: string | null;
  gmail_thread_id: string;
  assunto: string | null;
  ultima_interacao_em: string | null;
  criado_em: string;
}

/**
 * Normaliza valores de data/hora vindos do Firestore (ISO string, Date ou Timestamp)
 * para string ISO-8601 UTC.
 */
export function normalizarIso(val: unknown): string {
  if (typeof val === "string" && val.length > 0) {
    return val;
  }
  if (val instanceof Date) {
    return val.toISOString();
  }
  if (
    val &&
    typeof val === "object" &&
    "toDate" in val &&
    typeof (val as { toDate: () => Date }).toDate === "function"
  ) {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  return new Date().toISOString();
}
