/**
 * Contratos TypeScript canônicos dos 5 endpoints de IA (`/api/ia/*`).
 * Compartilhados entre o Planejador de Projeto com IA e o Gerador de Contratos com IA.
 * Alinhados à Seção 4.2 de PLANO_EVOLUCAO_FMS.md.
 */

export type CodigoErroIa =
  | 'PAYLOAD_INVALIDO'
  | 'NAO_AUTORIZADO'
  | 'IA_RESPOSTA_BLOQUEADA'
  | 'IA_SCHEMA_INVALIDO'
  | 'LIMITE_REQUISICOES_EXCEDIDO'
  | 'GEMINI_QUOTA_EXCEDIDA'
  | 'GEMINI_INDISPONIVEL'
  | 'GEMINI_TIMEOUT'
  | 'REDE_INDISPONIVEL'
  | 'REQUISICAO_CANCELADA'
  | 'ERRO_DESCONHECIDO';

export interface UsoTokensIa {
  modelo?: string;
  gerado_em?: string;
  tokens_entrada?: number;
  tokens_saida?: number;
  tokens_total?: number;
  prompt_tokens?: number;
  candidate_tokens?: number;
  total_tokens?: number;
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  totalTokenCount?: number;
}

export interface MetadadosIaEnvelope {
  modelo?: string;
  usage?: UsoTokensIa;
  gerado_em?: string;
}

export interface EnvelopeSucessoApiIa<T> {
  sucesso: true;
  dados: T;
  metadados_ia?: MetadadosIaEnvelope;
  usage?: UsoTokensIa;
  uso?: UsoTokensIa;
  mensagem?: string;
}

export interface EnvelopeErroApiIa {
  sucesso: false;
  erro?: string;
  codigo_erro?: CodigoErroIa | string;
  mensagem?: string;
  codigo_status?: number;
  detalhes?: unknown;
}

// =============================================================================
// A) POST /api/ia/planejar-projeto
// =============================================================================

export type PrioridadeTarefaIa = 'high' | 'medium' | 'low';
export type ComplexidadeTarefaIa = 'low' | 'medium' | 'high' | 'very-high';
export type StatusViabilidadePrazo = 'confortavel' | 'apertado' | 'inviavel';
export type TipoCobrancaIa = 'fixo' | 'hora' | 'recorrente';

export interface ColunaDisponivelIa {
  id: string;
  label: string;
}

export interface EntradaPlanejarProjeto {
  projeto: {
    id?: string;
    titulo: string;
    descricao: string;
    tipo_cobranca: TipoCobrancaIa;
    valor_total: number;
    valor_hora_meta: number;
    data_inicio?: string | null;
    data_entrega?: string | null;
    horas_disponiveis_dia?: number;
  };
  cliente: {
    nome: string;
    empresa?: string | null;
  };
  contrato_resumo?: string;
  instrucao_extra?: string;
  colunas_disponiveis: string[];
}

export interface TarefaPlanejadaIa {
  titulo: string;
  descricao: string;
  prioridade: PrioridadeTarefaIa;
  complexidade: ComplexidadeTarefaIa;
  horas_estimadas: number;
  data_vencimento: string | null;
  coluna_inicial: string;
  checklist_titulo: string;
  subtarefas: string[];
}

export interface FasePlanejadaIa {
  ordem: number;
  nome: string;
  objetivo: string;
  data_marco_sugerida: string | null;
  tarefas: TarefaPlanejadaIa[];
}

export interface ViabilidadePrazoIa {
  status: StatusViabilidadePrazo;
  justificativa: string;
}

export interface SaidaPlanejarProjeto {
  resumo_executivo: string;
  horas_totais_estimadas: number;
  viabilidade_prazo: ViabilidadePrazoIa;
  fases: FasePlanejadaIa[];
  riscos_e_premissas: string[];
  usage?: UsoTokensIa;
}

// =============================================================================
// B) POST /api/ia/contrato/entrevista (9 Blocos Essenciais BR)
// =============================================================================

export const BLOCOS_ENTREVISTA_CONTRATO = [
  'objeto_entregaveis',
  'nao_incluso',
  'prazo_dependencias',
  'valor_pagamento',
  'revisoes_alteracoes',
  'propriedade_intelectual',
  'confidencialidade_lgpd',
  'atraso_rescisao_multa',
  'vinculo_foro',
] as const;

export type BlocoEntrevistaContrato =
  (typeof BLOCOS_ENTREVISTA_CONTRATO)[number];

export type PerfilContratoIa = 'protetivo' | 'equilibrado' | 'flexivel';

export interface OpcaoRapidaEntrevista {
  id: string;
  rotulo: string;
  perfil: PerfilContratoIa;
  recomendada: boolean;
  valor_resposta: string;
}

export interface EntendaEssaClausula {
  por_que_importa: string;
  risco_se_omitir: string;
  dica_pratica: string;
}

export interface TurnoHistoricoEntrevista {
  papel: 'assistente' | 'usuario';
  bloco?: BlocoEntrevistaContrato;
  conteudo: string;
}

export interface ContextoProjetoContratoIa {
  id?: string;
  titulo?: string;
  descricao?: string;
  tipo_cobranca?: TipoCobrancaIa;
  valor_total?: number | null;
  valor_hora_meta?: number | null;
  data_inicio?: string | null;
  data_entrega?: string | null;
  horas_estimadas?: number | null;
  cliente_nome?: string | null;
  cliente_empresa?: string | null;
  prestador_nome?: string | null;
  cidade_foro?: string | null;
}

export interface EntradaEntrevistaContrato {
  historico?: TurnoHistoricoEntrevista[];
  respostas_parciais: Record<string, string>;
  bloco_atual?: BlocoEntrevistaContrato;
  resposta_atual?: string;
  contexto_projeto?: ContextoProjetoContratoIa;
}

export interface SaidaEntrevistaContrato {
  bloco: BlocoEntrevistaContrato;
  progresso_atual: number;
  progresso_total: number;
  entrevista_concluida: boolean;
  pergunta: string;
  entenda_essa_clausula: EntendaEssaClausula;
  opcoes_rapidas: OpcaoRapidaEntrevista[];
  resumo_parcial_clausula: string | null;
  usage?: UsoTokensIa;
}

// =============================================================================
// C) POST /api/ia/contrato/explicar-clausula
// =============================================================================

export type NivelProtecaoFreelancer = 'alto' | 'equilibrado' | 'baixo';

export interface EntradaExplicarClausula {
  titulo_clausula: string;
  texto_clausula: string;
  duvida_usuario?: string;
}

export interface SaidaExplicarClausula {
  traducao_simples: string;
  como_te_protege: string;
  pontos_de_atencao: string[];
  nivel_protecao_freelancer: NivelProtecaoFreelancer;
  sugestoes_ajuste: string[];
  usage?: UsoTokensIa;
}

// =============================================================================
// D) POST /api/ia/contrato/gerar (JSON ou ?stream=true SSE)
// =============================================================================

export interface ClausulaContratoIa {
  id: string;
  numero: number;
  titulo: string;
  conteudo_markdown: string;
  resumo_leigo: string;
  foi_alterada?: boolean;
}

export interface EntradaGerarContrato {
  respostas_entrevista: Record<string, string>;
  tom: PerfilContratoIa;
  incluir_variaveis_template: boolean;
  contexto_projeto?: ContextoProjetoContratoIa;
}

export interface SaidaGerarContrato {
  titulo_sugerido: string;
  preambulo_markdown: string;
  clausulas: ClausulaContratoIa[];
  bloco_assinaturas_markdown: string;
  variaveis_utilizadas: string[];
  checklist_revisao_humana: string[];
  aviso_legal: string;
  usage?: UsoTokensIa;
}

export interface CallbacksStreamContrato {
  onStatus?: (mensagem: string, etapa?: string) => void;
  onDelta?: (texto: string) => void;
  onConcluido?: (resultado: SaidaGerarContrato, usage?: UsoTokensIa) => void;
  onErro?: (erro: {
    codigo_erro: CodigoErroIa;
    mensagem: string;
    status?: number;
  }) => void;
}

// =============================================================================
// E) POST /api/ia/contrato/refinar
// =============================================================================

export interface EntradaRefinarContrato {
  clausulas_atuais: ClausulaContratoIa[];
  clausula_alvo_id?: string;
  instrucao: string;
}

export interface ClausulaRefinadaIa extends ClausulaContratoIa {
  foi_alterada: boolean;
}

export interface SaidaRefinarContrato {
  clausulas_atualizadas: ClausulaRefinadaIa[];
  resumo_alteracoes: string;
  alerta_risco: string | null;
  usage?: UsoTokensIa;
}

// =============================================================================
// Rotas tipadas de IA
// =============================================================================

export const ROTAS_API_IA = {
  PLANEJAR_PROJETO: '/api/ia/planejar-projeto',
  CONTRATO_ENTREVISTA: '/api/ia/contrato/entrevista',
  CONTRATO_EXPLICAR_CLAUSULA: '/api/ia/contrato/explicar-clausula',
  CONTRATO_GERAR: '/api/ia/contrato/gerar',
  CONTRATO_REFINAR: '/api/ia/contrato/refinar',
} as const;
