/**
 * Cliente HTTP autenticado para os endpoints `/api/integracoes/*` (GitHub) da `api_sgdi/`.
 *
 * Reutiliza `obterIdToken` e `obterBaseUrlApiIa` de `@/lib/ia/cliente-ia` para
 * enviar `Authorization: Bearer <token>` e desembrulhar o envelope padrão
 * `{ sucesso: true, dados }` / `{ sucesso: false, erro, codigo_erro, mensagem }`.
 */

import { obterBaseUrlApiIa, obterIdToken } from '@/lib/ia/cliente-ia';

export const ROTAS_API_GITHUB = {
  STATUS: '/api/integracoes/status',
  CONECTAR: '/api/integracoes/github/conectar',
  DESCONECTAR: '/api/integracoes/github/desconectar',
  REPOSITORIOS: '/api/integracoes/github/repositorios',
  vincularProjeto: (projetoId: string) =>
    `/api/integracoes/github/projetos/${encodeURIComponent(projetoId)}/vincular`,
  progressoProjeto: (projetoId: string) =>
    `/api/integracoes/github/projetos/${encodeURIComponent(projetoId)}/progresso`,
  sincronizarProjeto: (projetoId: string) =>
    `/api/integracoes/github/projetos/${encodeURIComponent(projetoId)}/sincronizar`,
  publicarIssueCartao: (projetoId: string, cartaoId: string) =>
    `/api/integracoes/github/projetos/${encodeURIComponent(projetoId)}/cartoes/${encodeURIComponent(cartaoId)}/publicar-issue`,
  publicarLoteProjeto: (projetoId: string) =>
    `/api/integracoes/github/projetos/${encodeURIComponent(projetoId)}/publicar-lote`,
} as const;

export interface StatusIntegracaoGithub {
  conectado: boolean;
  conta_externa?: string | null;
  usuario?: string | null;
  login?: string | null;
  avatar_url?: string | null;
  tipo_credencial?: 'pat' | 'oauth' | null;
  conectado_em?: string | null;
  atualizado_em?: string | null;
}

export interface StatusIntegracaoGmail {
  conectado: boolean;
  email?: string | null;
  status?: 'ativo' | 'expirado' | 'desconectado' | null;
  dias_restantes_refresh?: number | null;
  conectado_em?: string | null;
}

export interface StatusIntegracoes {
  github: StatusIntegracaoGithub;
  gmail?: StatusIntegracaoGmail;
}

export interface EntradaConectarGithub {
  token: string;
  tipo?: 'pat';
}

export interface RespostaConectarGithub {
  conectado: boolean;
  conta_externa?: string | null;
  usuario?: string;
  avatar_url?: string | null;
  tipo_credencial?: 'pat' | 'oauth';
}

export interface RepositorioGithub {
  id: number;
  nome: string;
  name?: string;
  nome_completo: string;
  full_name?: string;
  owner: string;
  privado: boolean;
  private?: boolean;
  url: string;
  html_url?: string;
  branch_padrao: string;
  default_branch?: string;
  descricao?: string | null;
  description?: string | null;
  atualizado_em?: string | null;
}

export interface ParametrosRepositoriosGithub {
  busca?: string;
  pagina?: number;
  limite?: number;
}

export interface RespostaRepositoriosGithub {
  repositorios: RepositorioGithub[];
  pagina: number;
  limite: number;
  total?: number;
  tem_proxima?: boolean;
}

export interface EntradaVincularRepositorio {
  owner: string;
  repo: string;
  branch_padrao?: string;
  criar_webhook?: boolean;
  sincronizar_status_reverso?: boolean;
}

export interface RespostaVincularRepositorio {
  projeto_id: string;
  github_repo_owner: string;
  github_repo_nome: string;
  github_repo_url?: string | null;
  github_branch_padrao: string;
  github_sync_ativo: boolean;
  sincronizar_status_reverso?: boolean;
  webhook_criado?: boolean;
}

export interface CommitGithubResumo {
  sha: string;
  mensagem: string;
  autor: string;
  data: string;
  url: string;
}

export interface PrGithubResumo {
  numero: number;
  titulo: string;
  estado: 'open' | 'closed' | 'merged' | string;
  merged?: boolean;
  autor: string;
  url: string;
  atualizado_em?: string | null;
  issues_vinculadas?: number[];
}

export interface MilestoneGithubResumo {
  titulo: string;
  total?: number;
  concluidas: number;
  abertas: number;
  percentual?: number;
  data_limite?: string | null;
  data_vencimento?: string | null;
}

export interface ProgressoGithub {
  vinculado: boolean;
  owner?: string | null;
  repo?: string | null;
  repo_url?: string | null;
  branch_padrao?: string | null;
  sincronizar_status_reverso?: boolean;
  total_issues: number;
  abertas: number;
  em_andamento: number;
  concluidas: number;
  percentual_concluido: number;
  milestones: MilestoneGithubResumo[];
  ultimos_commits: CommitGithubResumo[];
  prs_recentes: PrGithubResumo[];
  atualizado_em?: string | null;
}

export interface ConflitoSincronizacaoGithub {
  cartao_id: string;
  github_issue_number: number;
  campo?: 'titulo' | 'descricao' | string;
  valor_local?: string;
  valor_remoto?: string;
  titulo_local?: string;
  titulo_remoto?: string;
  descricao_local?: string;
  descricao_remota?: string;
  motivo?: string;
}

export interface RateLimitGithub {
  restante?: number;
  limite?: number;
  reset_em?: string | null;
}

export interface EntradaSincronizarGithub {
  estrategia_conflito?: 'remoto' | 'local';
  forcar?: boolean;
}

export interface RespostaSincronizarGithub {
  criadas: number;
  atualizadas: number;
  movidas: number;
  conflitos: ConflitoSincronizacaoGithub[];
  rate_limit?: RateLimitGithub;
  nao_modificado?: boolean;
  sem_alteracoes?: boolean;
}

export interface RespostaPublicarIssue {
  cartao_id: string;
  github_issue_id?: number;
  github_issue_number: number;
  github_issue_url: string;
  github_issue_state: 'open' | 'closed';
}

export interface EntradaPublicarLote {
  cartao_ids: Array<string | number>;
}

export interface RespostaPublicarLote {
  publicadas: RespostaPublicarIssue[];
  falhas?: Array<{ cartao_id: string | number; erro: string }>;
  erros?: Array<{ cartao_id: string | number; mensagem: string }>;
  total_publicadas?: number;
  rate_limit?: RateLimitGithub;
}

interface EnvelopeErroApi {
  sucesso?: false;
  erro?: string;
  codigo_erro?: string;
  mensagem?: string;
  detalhes?: unknown;
  reset_em?: string;
}

export class ErroApiGithub extends Error {
  readonly status: number;
  readonly codigoErro: string;
  readonly detalhes?: unknown;
  readonly resetEm?: string;

  constructor(params: {
    mensagem: string;
    status?: number;
    codigoErro?: string;
    detalhes?: unknown;
    resetEm?: string;
  }) {
    super(params.mensagem);
    this.name = 'ErroApiGithub';
    this.status = params.status ?? 500;
    this.codigoErro = params.codigoErro ?? 'ERRO_GITHUB';
    this.detalhes = params.detalhes;
    this.resetEm = params.resetEm;
  }
}

function montarUrl(rota: string): string {
  const base = obterBaseUrlApiIa();
  const caminho = rota.startsWith('/') ? rota : `/${rota}`;
  return `${base}${caminho}`;
}

function desembrulharResposta<TSaida>(json: unknown): TSaida {
  if (json && typeof json === 'object') {
    const obj = json as Record<string, unknown>;
    if ('sucesso' in obj && obj.sucesso === true && 'dados' in obj) {
      return obj.dados as TSaida;
    }
  }
  return json as TSaida;
}

async function construirErro(res: Response): Promise<ErroApiGithub> {
  let corpo: EnvelopeErroApi | null = null;
  try {
    corpo = (await res.json()) as EnvelopeErroApi;
  } catch {
    corpo = null;
  }

  const codigoErro =
    (typeof corpo?.codigo_erro === 'string' && corpo.codigo_erro) ||
    (res.status === 401
      ? 'NAO_AUTORIZADO'
      : res.status === 429
        ? 'GITHUB_RATE_LIMIT'
        : 'ERRO_GITHUB');

  const mensagem =
    (typeof corpo?.mensagem === 'string' && corpo.mensagem.trim()) ||
    (typeof corpo?.erro === 'string' && corpo.erro.trim()) ||
    (res.status === 401
      ? 'Sessão expirada ou credencial GitHub inválida.'
      : res.status === 429
        ? 'Limite de requisições da API do GitHub atingido. Tente novamente em instantes.'
        : `Erro ao comunicar com a API do GitHub (HTTP ${res.status}).`);

  return new ErroApiGithub({
    mensagem,
    status: res.status,
    codigoErro,
    detalhes: corpo?.detalhes,
    resetEm: typeof corpo?.reset_em === 'string' ? corpo.reset_em : undefined,
  });
}

async function requisitarApiGithub<TSaida>(
  metodo: 'GET' | 'POST' | 'PUT' | 'DELETE',
  rota: string,
  body?: unknown
): Promise<TSaida> {
  const token = await obterIdToken();
  if (!token) {
    throw new ErroApiGithub({
      mensagem: 'Sessão expirada ou não autenticada. Faça login novamente.',
      status: 401,
      codigoErro: 'NAO_AUTORIZADO',
    });
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let res: Response;
  try {
    res = await fetch(montarUrl(rota), {
      method: metodo,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    throw new ErroApiGithub({
      mensagem:
        err instanceof Error && err.message
          ? `Falha de conexão com a api_sgdi: ${err.message}`
          : 'Não foi possível conectar ao servidor da API.',
      status: 0,
      codigoErro: 'REDE_INDISPONIVEL',
      detalhes: err,
    });
  }

  if (!res.ok) {
    throw await construirErro(res);
  }

  if (res.status === 204) {
    return undefined as TSaida;
  }

  const json: unknown = await res.json();
  return desembrulharResposta<TSaida>(json);
}

export async function obterStatusIntegracoes(): Promise<StatusIntegracoes> {
  return requisitarApiGithub<StatusIntegracoes>('GET', ROTAS_API_GITHUB.STATUS);
}

export async function conectarGithub(
  entrada: EntradaConectarGithub
): Promise<RespostaConectarGithub> {
  return requisitarApiGithub<RespostaConectarGithub>(
    'POST',
    ROTAS_API_GITHUB.CONECTAR,
    { token: entrada.token, tipo: entrada.tipo ?? 'pat' }
  );
}

export async function desconectarGithub(): Promise<{ desconectado?: boolean }> {
  return requisitarApiGithub<{ desconectado?: boolean }>(
    'DELETE',
    ROTAS_API_GITHUB.DESCONECTAR
  );
}

export async function listarRepositoriosGithub(
  params: ParametrosRepositoriosGithub = {}
): Promise<RespostaRepositoriosGithub> {
  const search = new URLSearchParams();
  if (params.busca && params.busca.trim()) {
    search.set('busca', params.busca.trim());
  }
  if (params.pagina) {
    search.set('pagina', String(params.pagina));
  }
  if (params.limite) {
    search.set('limite', String(params.limite));
  }
  const qs = search.toString();
  const rota = qs
    ? `${ROTAS_API_GITHUB.REPOSITORIOS}?${qs}`
    : ROTAS_API_GITHUB.REPOSITORIOS;

  const dados = await requisitarApiGithub<
    RespostaRepositoriosGithub | RepositorioGithub[]
  >('GET', rota);

  if (Array.isArray(dados)) {
    return {
      repositorios: dados,
      pagina: params.pagina ?? 1,
      limite: params.limite ?? 30,
      total: dados.length,
    };
  }
  return {
    repositorios: dados.repositorios ?? [],
    pagina: dados.pagina ?? params.pagina ?? 1,
    limite: dados.limite ?? params.limite ?? 30,
    total: dados.total,
    tem_proxima: dados.tem_proxima,
  };
}

export async function vincularRepositorioGithub(
  projetoId: string,
  entrada: EntradaVincularRepositorio
): Promise<RespostaVincularRepositorio> {
  return requisitarApiGithub<RespostaVincularRepositorio>(
    'PUT',
    ROTAS_API_GITHUB.vincularProjeto(projetoId),
    entrada
  );
}

export async function desvincularRepositorioGithub(
  projetoId: string
): Promise<{ desvinculado?: boolean }> {
  return requisitarApiGithub<{ desvinculado?: boolean }>(
    'DELETE',
    ROTAS_API_GITHUB.vincularProjeto(projetoId)
  );
}

export async function obterProgressoGithub(
  projetoId: string
): Promise<ProgressoGithub> {
  return requisitarApiGithub<ProgressoGithub>(
    'GET',
    ROTAS_API_GITHUB.progressoProjeto(projetoId)
  );
}

export async function sincronizarGithub(
  projetoId: string,
  entrada: EntradaSincronizarGithub = {}
): Promise<RespostaSincronizarGithub> {
  return requisitarApiGithub<RespostaSincronizarGithub>(
    'POST',
    ROTAS_API_GITHUB.sincronizarProjeto(projetoId),
    entrada
  );
}

export async function publicarCartaoGithub(
  projetoId: string,
  cartaoId: string
): Promise<RespostaPublicarIssue> {
  return requisitarApiGithub<RespostaPublicarIssue>(
    'POST',
    ROTAS_API_GITHUB.publicarIssueCartao(projetoId, cartaoId)
  );
}

export async function publicarLoteGithub(
  projetoId: string,
  entrada: EntradaPublicarLote
): Promise<RespostaPublicarLote> {
  return requisitarApiGithub<RespostaPublicarLote>(
    'POST',
    ROTAS_API_GITHUB.publicarLoteProjeto(projetoId),
    entrada
  );
}
