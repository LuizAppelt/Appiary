import type {
  CartaoTarefa,
  Comentario,
  MembroEquipe,
  PerfilUsuario,
  Prioridade,
  IdColuna,
  Tema,
  Complexidade,
  RastreadorTempoTarefa,
  ListaVerificacao,
  ItemListaVerificacao,
} from "@/tipos/quadro";
import type {
  LogAuditoria,
  EntradaRegistrarLog,
  FiltrosLogs,
} from "@/tipos/auditoria";
import type {
  AnexoDoc,
  AprovacaoCliente,
  BucketAnexo,
  ClienteDoc,
  ColunaConfigProjeto,
  ContratoDoc,
  EntidadeAnexo,
  OrigemCartao,
  ProjetoDoc,
  RegistroTempoDoc,
  StatusCliente,
  StatusContrato,
  StatusProjeto,
  TemplateDoc,
  TipoCobrancaProjeto,
  TipoPrestador,
  TipoRegistroTempo,
  TipoTemplate,
} from "@/integracoes/firebase/tipos";

// ── Aliases de Entidades ──────────────────────────────────────────────
export type Card = CartaoTarefa;
export type Comment = Comentario;
export type TeamMember = MembroEquipe;
export type PerfilUsuarioFms = PerfilUsuario & {
  documento?: string | null;
  telefone?: string | null;
  endereco?: string | null;
  cidade?: string | null;
  uf?: string | null;
  tipo_prestador?: TipoPrestador | null;
};
export type Profile = PerfilUsuarioFms;
export type Priority = Prioridade;
export type ColumnId = IdColuna;
export type Theme = Tema;
export type Complexity = Complexidade;
export type TaskTimeTracker = RastreadorTempoTarefa;
export type Checklist = ListaVerificacao;
export type ChecklistItem = ItemListaVerificacao;

// ── Entidades FMS (Etapa 1) ───────────────────────────────────────────
export type Cliente = Omit<ClienteDoc, "id"> & { id: string };
export type Projeto = Omit<ProjetoDoc, "id"> & { id: string };
export type Contrato = Omit<ContratoDoc, "id"> & { id: string };
export type TemplateFms = Omit<TemplateDoc, "id"> & { id: string };
export type Template = TemplateFms;
export type RegistroTempo = Omit<RegistroTempoDoc, "id"> & { id: string };
export type Anexo = Omit<AnexoDoc, "id"> & { id: string };

// ── Tipos de Entrada (Core) ───────────────────────────────────────────

export interface EntradaCriarCartao {
  titulo?: string;
  title?: string;
  id_usuario?: string | null;
  user_id?: string | null;
  id_projeto?: string | null;
  coluna?: IdColuna | string;
  column?: IdColuna | string;
  nextPosition?: number;
  posicao?: number;
  descricao?: string;
  description?: string;
  prioridade?: Prioridade;
  priority?: Prioridade;
  complexidade?: Complexidade;
  complexity?: Complexity;
  horas_estimadas?: number;
  fora_escopo?: boolean;
  origem?: OrigemCartao;
  visivel_cliente?: boolean;
  aprovacao_cliente?: AprovacaoCliente;
  id_responsavel?: string | null;
  assignee_id?: string | null;
  ids_responsaveis?: string[] | null;
  assignee_ids?: string[] | null;
  data_vencimento?: string | null;
  due_date?: string | null;
  cor?: string | null;
  color?: string | null;
  id?: string | number;
}
export type CreateCardInput = EntradaCriarCartao;

export interface EntradaAtualizarCartao {
  titulo?: string;
  title?: string;
  id_usuario?: string | null;
  user_id?: string | null;
  id_projeto?: string | null;
  descricao?: string;
  description?: string;
  coluna?: IdColuna | string;
  column?: IdColuna | string;
  prioridade?: Prioridade;
  priority?: Prioridade;
  complexidade?: Complexidade;
  complexity?: Complexity;
  horas_estimadas?: number;
  fora_escopo?: boolean;
  origem?: OrigemCartao;
  visivel_cliente?: boolean;
  aprovacao_cliente?: AprovacaoCliente;
  id_responsavel?: string | null;
  assignee_id?: string | null;
  ids_responsaveis?: string[] | null;
  assignee_ids?: string[] | null;
  data_vencimento?: string | null;
  due_date?: string | null;
  posicao?: number;
  position?: number;
  cor?: string | null;
  color?: string | null;
  rastreador_tempo?: TaskTimeTracker;
  time_tracker?: TaskTimeTracker;
}
export type UpdateCardInput = EntradaAtualizarCartao;

export interface EntradaReordenar {
  id: string;
  coluna?: IdColuna | string;
  column?: IdColuna | string;
  posicao?: number;
  position?: number;
}
export type ReorderInput = EntradaReordenar;

export interface EntradaCriarComentario {
  idCartao?: string;
  cardId?: string;
  idAutor?: string;
  authorId?: string;
  idUsuario?: string;
  userId?: string;
  conteudo?: string;
  body?: string;
}
export type CreateCommentInput = EntradaCriarComentario;

export interface EntradaAtualizarPerfil {
  nomeCompleto?: string;
  fullName?: string;
  iniciais?: string;
  initials?: string;
  email?: string;
  documento?: string | null;
  telefone?: string | null;
  endereco?: string | null;
  cidade?: string | null;
  uf?: string | null;
  tipo_prestador?: TipoPrestador | null;
}
export type UpdateProfileInput = EntradaAtualizarPerfil;

export interface EntradaAtualizarSenha {
  currentPassword: string;
  newPassword: string;
}
export type UpdatePasswordInput = EntradaAtualizarSenha;

// ── Tipos de Entrada & Filtros (FMS) ──────────────────────────────────

export interface FiltrosRegistrosTempo {
  idProjeto?: string;
  idCartao?: string;
}

export interface EntradaCriarRegistroTempoManual {
  id_cartao: string;
  id_projeto?: string | null;
  iniciado_em: string;
  finalizado_em?: string | null;
  duracao_segundos: number;
  motivo_pausa?: string | null;
  tipo?: TipoRegistroTempo;
  faturavel?: boolean;
}

export interface FiltrosClientes {
  status?: StatusCliente | "todos";
  busca?: string;
}

export interface EntradaCriarCliente {
  nome: string;
  email: string;
  status?: StatusCliente;
  notas?: string;
  empresa?: string | null;
  telefone?: string | null;
  documento?: string | null;
  endereco?: string | null;
}

export interface EntradaAtualizarCliente {
  nome?: string;
  email?: string;
  status?: StatusCliente;
  notas?: string;
  empresa?: string | null;
  telefone?: string | null;
  documento?: string | null;
  endereco?: string | null;
}

export interface FiltrosProjetos {
  idCliente?: string;
  status?: StatusProjeto | "todos";
  busca?: string;
}

export interface EntradaCriarProjeto {
  id_cliente: string;
  titulo: string;
  descricao?: string;
  status?: StatusProjeto;
  tipo_cobranca?: TipoCobrancaProjeto;
  valor_total?: number;
  valor_hora_meta?: number;
  horas_estimadas?: number;
  data_inicio?: string | null;
  data_entrega?: string | null;
  colunas_config?: ColunaConfigProjeto[];
  portal_ativo?: boolean;
}

export interface EntradaAtualizarProjeto {
  id_cliente?: string;
  titulo?: string;
  descricao?: string;
  status?: StatusProjeto;
  tipo_cobranca?: TipoCobrancaProjeto;
  valor_total?: number;
  valor_hora_meta?: number;
  horas_estimadas?: number;
  data_inicio?: string | null;
  data_entrega?: string | null;
  colunas_config?: ColunaConfigProjeto[];
  portal_ativo?: boolean;
  github_branch_padrao?: string;
  github_sync_ativo?: boolean;
  github_repo_owner?: string | null;
  github_repo_nome?: string | null;
  github_repo_url?: string | null;
  github_ultimo_sync_em?: string | null;
  github_resumo_cache?: Record<string, unknown>;
}

export interface EntradaCriarProjetoDeTemplate {
  idTemplate: string;
  id_cliente: string;
  titulo: string;
  descricao?: string;
  status?: StatusProjeto;
  tipo_cobranca?: TipoCobrancaProjeto;
  valor_total?: number;
  valor_hora_meta?: number;
  horas_estimadas?: number;
  data_inicio?: string | null;
  data_entrega?: string | null;
}

export interface ResultadoCriarProjetoDeTemplate {
  projeto: Projeto;
  cartoesCriados: number;
  checklistsCriados: number;
  itensCriados: number;
}

export interface FiltrosContratos {
  idCliente?: string;
  idProjeto?: string;
  status?: StatusContrato | "todos";
}

export interface EntradaCriarContrato {
  id_cliente: string;
  id_projeto?: string | null;
  id_template?: string | null;
  titulo: string;
  conteudo_markdown?: string;
  valor?: number;
  status?: StatusContrato;
  gerado_por_ia?: boolean;
  metadados_ia?: Record<string, unknown>;
}

export interface EntradaAtualizarContrato {
  id_cliente?: string;
  id_projeto?: string | null;
  id_template?: string | null;
  titulo?: string;
  conteudo_markdown?: string;
  valor?: number;
  status?: StatusContrato;
  arquivo_pdf_path?: string | null;
  gerado_por_ia?: boolean;
  metadados_ia?: Record<string, unknown>;
  assinado_em?: string | null;
  assinatura_nome?: string | null;
  assinatura_ip?: string | null;
}

export interface FiltrosTemplates {
  tipo?: TipoTemplate | "todos";
  busca?: string;
}

export interface EntradaCriarTemplate {
  tipo: TipoTemplate;
  titulo: string;
  descricao?: string;
  conteudo_texto?: string;
  estrutura_json?: Record<string, unknown>;
  variaveis?: string[];
}

export interface EntradaAtualizarTemplate {
  tipo?: TipoTemplate;
  titulo?: string;
  descricao?: string;
  conteudo_texto?: string;
  estrutura_json?: Record<string, unknown>;
  variaveis?: string[];
}

export interface FiltrosAnexos {
  entidadeTipo?: EntidadeAnexo;
  entidadeId?: string;
}

export interface EntradaUploadAnexo {
  arquivo: File;
  entidade_tipo: EntidadeAnexo;
  entidade_id: string;
  bucket?: BucketAnexo;
  visivel_cliente?: boolean;
}

export interface EntradaUploadContratoPdf {
  idContrato: string;
  blob: Blob;
  nomeArquivo?: string;
}

export interface ResultadoUploadContratoPdf {
  anexo: Anexo;
  storagePath: string;
  downloadUrl: string;
}

// ── Tipos de Agregação / Painel ───────────────────────────────────────

export interface KpisPainel {
  total: number;
  done: number;
  inProgress: number;
  todo: number;
}
export type DashboardKpis = KpisPainel;

export interface ConclusaoPorSemana {
  weekStart: string;
  count: number;
}
export type CompletionByWeek = ConclusaoPorSemana;

export interface RoscaPrioridade {
  priority: string;
  count: number;
}
export type PriorityDonut = RoscaPrioridade;

export interface VelocidadePorDia {
  date: string;
  count: number;
}
export type VelocityByDay = VelocidadePorDia;

// ── Cartão com Responsável Vinculado ──────────────────────────────────

export interface CartaoComResponsavel extends CartaoTarefa {
  id_projeto?: string | null;
  horas_estimadas?: number;
  fora_escopo?: boolean;
  origem?: OrigemCartao;
  visivel_cliente?: boolean;
  aprovacao_cliente?: AprovacaoCliente;
  responsavel?: {
    id: string;
    nome_completo: string;
    iniciais: string;
    url_avatar?: string | null;
    full_name?: string;
    initials?: string;
    avatar_url?: string | null;
  } | null;
  assignee?: {
    id: string;
    nome_completo: string;
    iniciais: string;
    url_avatar?: string | null;
    full_name?: string;
    initials?: string;
    avatar_url?: string | null;
  } | null;
}
export type CardWithAssignee = CartaoComResponsavel;

// ── Interface Central do Provedor de Dados ────────────────────────────

export interface ProvedorDadosApp {
  // Quadro
  useCards(): { data: CartaoComResponsavel[]; isLoading: boolean };
  useCard(id: string): { data: CartaoComResponsavel | null; isLoading: boolean };
  useCreateCard(): {
    mutate: (input: EntradaCriarCartao) => void;
    mutateAsync?: (input: EntradaCriarCartao) => Promise<unknown>;
    isPending: boolean;
  };
  useUpdateCard(): {
    mutate: (id: string, fields: EntradaAtualizarCartao) => void;
    isPending: boolean;
  };
  useDeleteCard(): {
    mutate: (id: string) => void;
    mutateAsync?: (id: string) => Promise<void>;
    isPending: boolean;
  };
  useReorderCards(): {
    mutate: (reordered: EntradaReordenar[]) => void;
    isPending: boolean;
  };

  // Checklists (até 5 por cartão)
  useCreateChecklist(): {
    mutate: (input: {
      cardId?: string;
      card_id?: string;
      title?: string;
      titulo?: string;
      prioridade?: Prioridade;
      priority?: Prioridade;
      itensIniciais?: string[];
      initialItems?: string[];
    }) => void;
    isPending: boolean;
  };
  useUpdateChecklist(): {
    mutate: (input: {
      cardId?: string;
      card_id?: string;
      checklistId?: string;
      checklist_id?: string;
      title?: string;
      titulo?: string;
      prioridade?: Prioridade;
      priority?: Prioridade;
    }) => void;
    isPending: boolean;
  };
  useDeleteChecklist(): {
    mutate: (input: {
      cardId?: string;
      card_id?: string;
      checklistId?: string;
      checklist_id?: string;
    }) => void;
    isPending: boolean;
  };
  useCreateChecklistItem(): {
    mutate: (input: {
      cardId?: string;
      card_id?: string;
      checklistId?: string;
      checklist_id?: string;
      title?: string;
      titulo?: string;
    }) => void;
    isPending: boolean;
  };
  useUpdateChecklistItem(): {
    mutate: (input: {
      cardId?: string;
      card_id?: string;
      checklistId?: string;
      checklist_id?: string;
      itemId?: string;
      item_id?: string;
      title?: string;
      titulo?: string;
    }) => void;
    isPending: boolean;
  };
  useDeleteChecklistItem(): {
    mutate: (input: {
      cardId?: string;
      card_id?: string;
      checklistId?: string;
      checklist_id?: string;
      itemId?: string;
      item_id?: string;
    }) => void;
    isPending: boolean;
  };
  useToggleChecklistItem(): {
    mutate: (input: {
      cardId?: string;
      card_id?: string;
      checklistId?: string;
      checklist_id?: string;
      itemId?: string;
      item_id?: string;
    }) => void;
    isPending: boolean;
  };

  // Cronômetro, Registros de Tempo e Complexidade
  useStartTaskTimer(): {
    mutate: (cardId: string) => void;
    isPending: boolean;
  };
  usePauseTaskTimer(): {
    mutate: (input: {
      cardId?: string;
      card_id?: string;
      reason?: string;
      motivo?: string;
    }) => void;
    isPending: boolean;
  };
  useResumeTaskTimer(): {
    mutate: (cardId: string) => void;
    isPending: boolean;
  };
  useStopTaskTimer(): {
    mutate: (cardId: string) => void;
    isPending: boolean;
  };
  useMarkTaskCompleted(): {
    mutate: (cardId: string) => void;
    isPending: boolean;
  };
  useUpdateTaskComplexity(): {
    mutate: (input: {
      cardId?: string;
      card_id?: string;
      complexity?: Complexity;
      complexidade?: Complexity;
      horas_estimadas?: number;
      estimatedHours?: number;
    }) => void;
    isPending: boolean;
  };
  useRegistrosTempo(filtros?: FiltrosRegistrosTempo): {
    data: RegistroTempo[];
    isLoading: boolean;
  };
  useCriarRegistroTempoManual(): {
    mutate: (input: EntradaCriarRegistroTempoManual) => void;
    mutateAsync: (input: EntradaCriarRegistroTempoManual) => Promise<RegistroTempo>;
    isPending: boolean;
  };

  // Comentários
  useComments(cardId: string): { data: Comment[]; isLoading: boolean };
  useCommentCounts(): { data: Record<string, number>; isLoading: boolean };
  useCreateComment(): {
    mutate: (input: EntradaCriarComentario) => void;
    isPending: boolean;
  };
  useDeleteComment(): {
    mutate: (id: string) => void;
    isPending: boolean;
  };

  // Membros / Usuários
  useTeamMembers(): { data: TeamMember[]; isLoading: boolean };

  // Perfil / Configurações
  useCurrentUser(): { data: Profile | null; isLoading: boolean };
  useProfiles(): { data: Profile[]; isLoading: boolean };
  useUpdateProfile(): {
    mutate: (fields: EntradaAtualizarPerfil) => void;
    isPending: boolean;
  };
  useUpdatePassword(): {
    mutate: (fields: EntradaAtualizarSenha) => void;
    isPending: boolean;
  };
  useUpdateTheme(): { mutate: (theme: Theme) => void; isPending: boolean };
  useUpdateColumnColors(): {
    mutate: (coresColunas: Record<string, string>) => void;
    isPending: boolean;
  };
  useDeleteBoardData(): { mutate: () => void; isPending: boolean };

  // Auditoria e Logs
  useAuditLogs(filtros?: FiltrosLogs): {
    data: LogAuditoria[];
    isLoading: boolean;
    refetch: () => void;
  };
  useLogAuditoria(): {
    mutate: (entrada: EntradaRegistrarLog) => void;
    isPending: boolean;
  };

  // Painel
  useDashboardKpis(): { data: KpisPainel; isLoading: boolean };
  useCompletionByWeek(): { data: ConclusaoPorSemana[]; isLoading: boolean };
  usePriorityDonut(): { data: RoscaPrioridade[]; isLoading: boolean };
  useVelocityByDay(): { data: VelocidadePorDia[]; isLoading: boolean };

  // ── FMS Etapa 1: Clientes ───────────────────────────────────────────
  useClientes(filtros?: FiltrosClientes): { data: Cliente[]; isLoading: boolean };
  useCliente(id: string): { data: Cliente | null; isLoading: boolean };
  useCriarCliente(): {
    mutate: (input: EntradaCriarCliente) => void;
    mutateAsync: (input: EntradaCriarCliente) => Promise<Cliente>;
    isPending: boolean;
  };
  useAtualizarCliente(): {
    mutate: (input: { id: string; dados: EntradaAtualizarCliente }) => void;
    mutateAsync: (input: {
      id: string;
      dados: EntradaAtualizarCliente;
    }) => Promise<Partial<Cliente> & { id: string }>;
    isPending: boolean;
  };
  useExcluirCliente(): {
    mutate: (id: string) => void;
    mutateAsync: (id: string) => Promise<void>;
    isPending: boolean;
  };

  // ── FMS Etapa 1: Projetos ───────────────────────────────────────────
  useProjetos(filtros?: FiltrosProjetos): { data: Projeto[]; isLoading: boolean };
  useProjeto(id: string): { data: Projeto | null; isLoading: boolean };
  useCriarProjeto(): {
    mutate: (input: EntradaCriarProjeto) => void;
    mutateAsync: (input: EntradaCriarProjeto) => Promise<Projeto>;
    isPending: boolean;
  };
  useAtualizarProjeto(): {
    mutate: (input: { id: string; dados: EntradaAtualizarProjeto }) => void;
    mutateAsync: (input: {
      id: string;
      dados: EntradaAtualizarProjeto;
    }) => Promise<Partial<Projeto> & { id: string }>;
    isPending: boolean;
  };
  useExcluirProjeto(): {
    mutate: (id: string) => void;
    mutateAsync: (id: string) => Promise<void>;
    isPending: boolean;
  };
  useCriarProjetoDeTemplate(): {
    mutate: (input: EntradaCriarProjetoDeTemplate) => void;
    mutateAsync: (
      input: EntradaCriarProjetoDeTemplate
    ) => Promise<ResultadoCriarProjetoDeTemplate>;
    isPending: boolean;
  };

  // ── FMS Etapa 1: Contratos ──────────────────────────────────────────
  useContratos(filtros?: FiltrosContratos): { data: Contrato[]; isLoading: boolean };
  useContrato(id: string): { data: Contrato | null; isLoading: boolean };
  useCriarContrato(): {
    mutate: (input: EntradaCriarContrato) => void;
    mutateAsync: (input: EntradaCriarContrato) => Promise<Contrato>;
    isPending: boolean;
  };
  useAtualizarContrato(): {
    mutate: (input: { id: string; dados: EntradaAtualizarContrato }) => void;
    mutateAsync: (input: {
      id: string;
      dados: EntradaAtualizarContrato;
    }) => Promise<Partial<Contrato> & { id: string }>;
    isPending: boolean;
  };
  useExcluirContrato(): {
    mutate: (id: string) => void;
    mutateAsync: (id: string) => Promise<void>;
    isPending: boolean;
  };

  // ── FMS Etapa 1: Templates ──────────────────────────────────────────
  useTemplates(filtros?: FiltrosTemplates): {
    data: TemplateFms[];
    isLoading: boolean;
  };
  useTemplate(id: string): { data: TemplateFms | null; isLoading: boolean };
  useCriarTemplate(): {
    mutate: (input: EntradaCriarTemplate) => void;
    mutateAsync: (input: EntradaCriarTemplate) => Promise<TemplateFms>;
    isPending: boolean;
  };
  useAtualizarTemplate(): {
    mutate: (input: { id: string; dados: EntradaAtualizarTemplate }) => void;
    mutateAsync: (input: {
      id: string;
      dados: EntradaAtualizarTemplate;
    }) => Promise<Partial<TemplateFms> & { id: string }>;
    isPending: boolean;
  };
  useExcluirTemplate(): {
    mutate: (id: string) => void;
    mutateAsync: (id: string) => Promise<void>;
    isPending: boolean;
  };

  // ── FMS Etapa 1: Anexos ─────────────────────────────────────────────
  useAnexos(filtros?: FiltrosAnexos): { data: Anexo[]; isLoading: boolean };
  useUploadAnexo(): {
    mutate: (input: EntradaUploadAnexo) => void;
    mutateAsync: (input: EntradaUploadAnexo) => Promise<Anexo>;
    isPending: boolean;
  };
  useExcluirAnexo(): {
    mutate: (anexo: Anexo | string) => void;
    mutateAsync: (anexo: Anexo | string) => Promise<void>;
    isPending: boolean;
  };
  useUploadContratoPdf(): {
    mutate: (input: EntradaUploadContratoPdf) => void;
    mutateAsync: (
      input: EntradaUploadContratoPdf
    ) => Promise<ResultadoUploadContratoPdf>;
    isPending: boolean;
  };
}

export type AppDataProvider = ProvedorDadosApp;
