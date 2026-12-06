import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { obterFirestore } from './firebase.servico.js';
import { criptografarSegredo, descriptografarSegredo } from './criptografia.servico.js';

const GITHUB_API_BASE = 'https://api.github.com';
const GITHUB_API_VERSION = '2022-11-28';
const REGEX_FECHAR_ISSUE = /(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/gi;
const LABELS_EM_ANDAMENTO = new Set(['in-progress', 'em-andamento', 'doing', 'wip']);
const LABELS_PRIORIDADE_ALTA = new Set(['priority:high', 'urgente', 'bug']);
const LABELS_PRIORIDADE_BAIXA = new Set(['priority:low']);

export class ErroIntegracaoGithub extends Error {
  public readonly statusCode: number;
  public readonly codigoErro: string;
  public readonly detalhes?: Record<string, unknown>;

  constructor(
    statusCode: number,
    codigoErro: string,
    mensagem: string,
    detalhes?: Record<string, unknown>
  ) {
    super(mensagem);
    this.name = 'ErroIntegracaoGithub';
    this.statusCode = statusCode;
    this.codigoErro = codigoErro;
    this.detalhes = detalhes;
  }
}

export interface StatusIntegracoes {
  github: {
    conectado: boolean;
    conta_externa: string | null;
    tipo_credencial: 'pat' | 'oauth' | null;
    status: string | null;
    atualizado_em: string | null;
  };
  gmail: {
    conectado: boolean;
    conta_externa: string | null;
    status: string | null;
    refresh_emitido_em: string | null;
  };
}

export interface RepositorioGithub {
  id: number;
  owner: string;
  name: string;
  full_name: string;
  private: boolean;
  default_branch: string;
  html_url: string;
  description: string | null;
  updated_at: string;
}

export interface MilestoneResumo {
  titulo: string;
  abertas: number;
  concluidas: number;
  percentual: number;
  data_limite: string | null;
}

export interface CommitResumo {
  sha: string;
  mensagem: string;
  autor: string;
  data: string;
  url: string;
}

export interface PrResumo {
  numero: number;
  titulo: string;
  estado: string;
  merged: boolean;
  autor: string;
  url: string;
  atualizado_em: string;
  issues_vinculadas: number[];
}

export interface GithubResumoCache {
  total_issues: number;
  abertas: number;
  em_andamento: number;
  concluidas: number;
  percentual_concluido: number;
  milestones: MilestoneResumo[];
  ultimos_commits: CommitResumo[];
  prs_recentes: PrResumo[];
  atualizado_em: string;
}

export interface ConflitoSincronizacao {
  cartao_id: string;
  github_issue_number: number;
  campo: 'titulo' | 'descricao';
  valor_local: string;
  valor_remoto: string;
}

export interface InfoRateLimit {
  restante: number | null;
  limite: number | null;
  reset_em: string | null;
}

export interface ResultadoSincronizacao {
  criadas: number;
  atualizadas: number;
  movidas: number;
  conflitos: ConflitoSincronizacao[];
  nao_modificado?: boolean;
  rate_limit: InfoRateLimit;
  resumo?: GithubResumoCache;
}

export interface CartaoMemoria {
  id: string;
  id_usuario: string;
  id_projeto: string;
  titulo: string;
  descricao: string;
  coluna: string;
  prioridade: 'high' | 'medium' | 'low';
  origem: string;
  data_vencimento?: string | null;
  github_issue_number?: number | null;
  github_issue_url?: string | null;
  github_issue_state?: string | null;
  github_labels?: string[];
  github_milestone?: string | null;
  github_pr_number?: number | null;
  github_synced_at?: string | null;
  criado_em: string;
  atualizado_em: string;
}

export interface ChecklistMemoria {
  id: string;
  id_cartao: string;
  titulo: string;
  itens: Array<{ titulo: string; concluido: boolean }>;
}

export interface ProjetoMemoria {
  id: string;
  id_usuario: string;
  titulo: string;
  github_owner?: string | null;
  github_repo?: string | null;
  github_repo_owner?: string | null;
  github_repo_nome?: string | null;
  github_repo_url?: string | null;
  github_branch_padrao?: string | null;
  github_resumo_cache?: GithubResumoCache | null;
  atualizado_em: string;
}

export interface IntegracaoUsuarioDoc {
  id_usuario: string;
  provedor: 'github' | 'gmail';
  conta_externa: string;
  tipo_credencial?: 'pat' | 'oauth';
  token_enc?: string;
  status: string;
  refresh_emitido_em?: string | null;
  atualizado_em: string;
}

export interface ProjetoIntegracaoGithubDoc {
  id_projeto: string;
  id_usuario: string;
  owner: string;
  repo: string;
  branch_padrao: string;
  webhook_id?: number | null;
  webhook_secret_enc?: string | null;
  etag_issues?: string | null;
  sincronizar_status_reverso: boolean;
  atualizado_em: string;
}

export interface LogAuditoriaMemoria {
  id: string;
  id_usuario: string;
  entidade: string;
  acao: string;
  detalhes: Record<string, unknown>;
  criado_em: string;
}

export interface ArmazenamentoMemoriaGithub {
  integracoesUsuario: Map<string, IntegracaoUsuarioDoc>;
  projetoIntegracaoGithub: Map<string, ProjetoIntegracaoGithubDoc>;
  webhookEntregas: Set<string>;
  projetos: Map<string, ProjetoMemoria>;
  cartoes: Map<string, CartaoMemoria>;
  checklists: Map<string, ChecklistMemoria[]>;
  logsAuditoria: LogAuditoriaMemoria[];
}

export function criarArmazenamentoMemoria(): ArmazenamentoMemoriaGithub {
  return {
    integracoesUsuario: new Map(),
    projetoIntegracaoGithub: new Map(),
    webhookEntregas: new Set(),
    projetos: new Map(),
    cartoes: new Map(),
    checklists: new Map(),
    logsAuditoria: [],
  };
}

const memoriaGlobal = criarArmazenamentoMemoria();

export function obterArmazenamentoMemoriaGithub(): ArmazenamentoMemoriaGithub {
  return memoriaGlobal;
}

export function resetarArmazenamentoMemoriaGithub(): void {
  memoriaGlobal.integracoesUsuario.clear();
  memoriaGlobal.projetoIntegracaoGithub.clear();
  memoriaGlobal.webhookEntregas.clear();
  memoriaGlobal.projetos.clear();
  memoriaGlobal.cartoes.clear();
  memoriaGlobal.checklists.clear();
  memoriaGlobal.logsAuditoria.length = 0;
}

interface GithubIssueApi {
  number: number;
  title: string;
  body?: string | null;
  state: 'open' | 'closed';
  html_url: string;
  labels?: Array<string | { name?: string }>;
  milestone?: { title?: string; due_on?: string | null } | null;
  pull_request?: unknown;
  updated_at?: string;
}

interface GithubPrApi {
  number: number;
  title: string;
  body?: string | null;
  state: 'open' | 'closed';
  merged_at?: string | null;
  html_url: string;
  user?: { login?: string } | null;
  updated_at?: string;
}

interface GithubCommitApi {
  sha: string;
  html_url: string;
  commit?: {
    message?: string;
    author?: { name?: string; date?: string };
  };
  author?: { login?: string } | null;
}

export function extrairIssuesVinculadas(texto?: string | null): number[] {
  if (!texto) return [];
  const encontrados = new Set<number>();
  REGEX_FECHAR_ISSUE.lastIndex = 0;
  let match: RegExpExecArray | null = REGEX_FECHAR_ISSUE.exec(texto);
  while (match !== null) {
    const num = Number(match[1]);
    if (Number.isInteger(num) && num > 0) {
      encontrados.add(num);
    }
    match = REGEX_FECHAR_ISSUE.exec(texto);
  }
  return Array.from(encontrados);
}

function extrairNomesLabels(labels?: Array<string | { name?: string }>): string[] {
  if (!Array.isArray(labels)) return [];
  return labels
    .map((l) => (typeof l === 'string' ? l : l?.name ?? ''))
    .map((nome) => nome.trim())
    .filter((nome) => nome.length > 0);
}

export function mapearColunaIssue(
  state: string,
  labels: string[],
  possuiPrAberto: boolean
): 'todo' | 'in-progress' | 'done' {
  if (state === 'closed') {
    return 'done';
  }
  const temLabelEmAndamento = labels.some((l) => LABELS_EM_ANDAMENTO.has(l.toLowerCase()));
  if (state === 'open' && (possuiPrAberto || temLabelEmAndamento)) {
    return 'in-progress';
  }
  return 'todo';
}

export function mapearPrioridadeIssue(labels: string[]): 'high' | 'medium' | 'low' {
  const lower = labels.map((l) => l.toLowerCase());
  if (lower.some((l) => LABELS_PRIORIDADE_ALTA.has(l))) {
    return 'high';
  }
  if (lower.some((l) => LABELS_PRIORIDADE_BAIXA.has(l))) {
    return 'low';
  }
  return 'medium';
}

export function converterChecklistsParaMarkdown(
  descricao: string,
  checklists: Array<{ titulo: string; itens: Array<{ titulo: string; concluido: boolean }> }>,
  cartaoId: string
): string {
  const partes: string[] = [];
  if (descricao && descricao.trim().length > 0) {
    partes.push(descricao.trim());
  }

  for (const checklist of checklists) {
    if (!checklist.itens || checklist.itens.length === 0) continue;
    const linhas = checklist.itens.map(
      (item) => `- [${item.concluido ? 'x' : ' '}] ${item.titulo}`
    );
    partes.push(`### ${checklist.titulo}\n${linhas.join('\n')}`);
  }

  partes.push(`<!-- sgdi-card-id: ${cartaoId} -->`);
  return partes.join('\n\n');
}

function extrairRateLimit(headers: Headers): InfoRateLimit {
  const remainingRaw = headers.get('x-ratelimit-remaining');
  const limitRaw = headers.get('x-ratelimit-limit');
  const resetRaw = headers.get('x-ratelimit-reset');

  const restante = remainingRaw !== null ? Number(remainingRaw) : null;
  const limite = limitRaw !== null ? Number(limitRaw) : null;
  const resetSegundos = resetRaw !== null ? Number(resetRaw) : null;
  const reset_em =
    resetSegundos !== null && Number.isFinite(resetSegundos)
      ? new Date(resetSegundos * 1000).toISOString()
      : null;

  return {
    restante: restante !== null && Number.isFinite(restante) ? restante : null,
    limite: limite !== null && Number.isFinite(limite) ? limite : null,
    reset_em,
  };
}

function verificarRateLimitBaixo(rateLimit: InfoRateLimit): void {
  if (rateLimit.restante !== null && rateLimit.restante < 50) {
    throw new ErroIntegracaoGithub(
      429,
      'GITHUB_RATE_LIMIT',
      'Limite de requisições da API do GitHub próximo do esgotamento (< 50 restantes). Tente novamente após o reset.',
      {
        reset_em: rateLimit.reset_em,
        restante: rateLimit.restante,
        limite: rateLimit.limite,
      }
    );
  }
}

export interface OpcoesServicoGithub {
  fetchFn?: typeof fetch;
  chaveMestraHex?: string;
  memoria?: ArmazenamentoMemoriaGithub;
}

export function criarServicoGithub(opcoes: OpcoesServicoGithub = {}) {
  const fetchFn = opcoes.fetchFn ?? globalThis.fetch;
  const memoria = opcoes.memoria ?? memoriaGlobal;
  const chaveMestraHex = opcoes.chaveMestraHex;

  async function requisicaoGithub(
    caminho: string,
    token: string,
    init: RequestInit = {}
  ): Promise<{ response: Response; rateLimit: InfoRateLimit }> {
    const url = caminho.startsWith('http') ? caminho : `${GITHUB_API_BASE}${caminho}`;
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    headers.set('Accept', 'application/vnd.github+json');
    headers.set('X-GitHub-Api-Version', GITHUB_API_VERSION);
    headers.set('User-Agent', 'SGDI-Freela-API');

    const response = await fetchFn(url, { ...init, headers });
    const rateLimit = extrairRateLimit(response.headers);
    return { response, rateLimit };
  }

  // --- Helpers de persistência (Firestore Admin com fallback em memória) ---

  async function lerIntegracaoUsuario(
    idUsuario: string,
    provedor: 'github' | 'gmail'
  ): Promise<IntegracaoUsuarioDoc | null> {
    const docId = `${idUsuario}_${provedor}`;
    const db = obterFirestore();
    if (db) {
      const snap = await db.collection('integracoes_usuario').doc(docId).get();
      if (!snap.exists) return null;
      return snap.data() as IntegracaoUsuarioDoc;
    }
    return memoria.integracoesUsuario.get(docId) ?? null;
  }

  async function salvarIntegracaoUsuario(doc: IntegracaoUsuarioDoc): Promise<void> {
    const docId = `${doc.id_usuario}_${doc.provedor}`;
    const db = obterFirestore();
    if (db) {
      await db.collection('integracoes_usuario').doc(docId).set(doc, { merge: true });
      return;
    }
    memoria.integracoesUsuario.set(docId, doc);
  }

  async function removerIntegracaoUsuario(
    idUsuario: string,
    provedor: 'github' | 'gmail'
  ): Promise<void> {
    const docId = `${idUsuario}_${provedor}`;
    const db = obterFirestore();
    if (db) {
      await db.collection('integracoes_usuario').doc(docId).delete();
      return;
    }
    memoria.integracoesUsuario.delete(docId);
  }

  async function lerProjetoIntegracao(
    projetoId: string
  ): Promise<ProjetoIntegracaoGithubDoc | null> {
    const db = obterFirestore();
    if (db) {
      const snap = await db.collection('projeto_integracao_github').doc(projetoId).get();
      if (!snap.exists) return null;
      return snap.data() as ProjetoIntegracaoGithubDoc;
    }
    return memoria.projetoIntegracaoGithub.get(projetoId) ?? null;
  }

  async function salvarProjetoIntegracao(doc: ProjetoIntegracaoGithubDoc): Promise<void> {
    const db = obterFirestore();
    if (db) {
      await db
        .collection('projeto_integracao_github')
        .doc(doc.id_projeto)
        .set(doc, { merge: true });
      return;
    }
    memoria.projetoIntegracaoGithub.set(doc.id_projeto, doc);
  }

  async function removerProjetoIntegracao(projetoId: string): Promise<void> {
    const db = obterFirestore();
    if (db) {
      await db.collection('projeto_integracao_github').doc(projetoId).delete();
      return;
    }
    memoria.projetoIntegracaoGithub.delete(projetoId);
  }

  async function atualizarProjeto(
    projetoId: string,
    idUsuario: string,
    dados: Partial<ProjetoMemoria>
  ): Promise<void> {
    const agora = new Date().toISOString();
    const db = obterFirestore();
    if (db) {
      await db
        .collection('projetos')
        .doc(projetoId)
        .set({ ...dados, id_usuario: idUsuario, atualizado_em: agora }, { merge: true });
      return;
    }
    const atual = memoria.projetos.get(projetoId) ?? {
      id: projetoId,
      id_usuario: idUsuario,
      titulo: `Projeto ${projetoId}`,
      atualizado_em: agora,
    };
    memoria.projetos.set(projetoId, { ...atual, ...dados, atualizado_em: agora });
  }

  async function lerProjeto(projetoId: string): Promise<ProjetoMemoria | null> {
    const db = obterFirestore();
    if (db) {
      const snap = await db.collection('projetos').doc(projetoId).get();
      if (!snap.exists) return null;
      return { id: snap.id, ...(snap.data() as Omit<ProjetoMemoria, 'id'>) };
    }
    return memoria.projetos.get(projetoId) ?? null;
  }

  async function listarCartoesProjeto(projetoId: string): Promise<CartaoMemoria[]> {
    const db = obterFirestore();
    if (db) {
      const snap = await db.collection('cartoes').where('id_projeto', '==', projetoId).get();
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CartaoMemoria, 'id'>) }));
    }
    return Array.from(memoria.cartoes.values()).filter((c) => c.id_projeto === projetoId);
  }

  async function lerCartao(cartaoId: string): Promise<CartaoMemoria | null> {
    const db = obterFirestore();
    if (db) {
      const snap = await db.collection('cartoes').doc(cartaoId).get();
      if (!snap.exists) return null;
      return { id: snap.id, ...(snap.data() as Omit<CartaoMemoria, 'id'>) };
    }
    return memoria.cartoes.get(cartaoId) ?? null;
  }

  async function salvarCartao(cartao: CartaoMemoria): Promise<void> {
    const db = obterFirestore();
    if (db) {
      await db.collection('cartoes').doc(cartao.id).set(cartao, { merge: true });
      return;
    }
    memoria.cartoes.set(cartao.id, cartao);
  }

  async function listarChecklistsCartao(
    cartaoId: string
  ): Promise<Array<{ titulo: string; itens: Array<{ titulo: string; concluido: boolean }> }>> {
    const db = obterFirestore();
    if (db) {
      const clSnap = await db.collection('checklists').where('id_cartao', '==', cartaoId).get();
      const itensSnap = await db
        .collection('itens_checklist')
        .where('id_cartao', '==', cartaoId)
        .get();
      const itensPorChecklist = new Map<string, Array<{ titulo: string; concluido: boolean }>>();
      for (const doc of itensSnap.docs) {
        const data = doc.data() as { id_checklist: string; titulo: string; concluido?: boolean };
        const lista = itensPorChecklist.get(data.id_checklist) ?? [];
        lista.push({ titulo: data.titulo, concluido: Boolean(data.concluido) });
        itensPorChecklist.set(data.id_checklist, lista);
      }
      return clSnap.docs.map((doc) => {
        const data = doc.data() as { titulo?: string };
        return {
          titulo: data.titulo || 'Checklist',
          itens: itensPorChecklist.get(doc.id) ?? [],
        };
      });
    }
    return memoria.checklists.get(cartaoId) ?? [];
  }

  async function registrarAuditoria(
    idUsuario: string,
    acao: string,
    detalhes: Record<string, unknown>
  ): Promise<void> {
    const agora = new Date().toISOString();
    const registro: LogAuditoriaMemoria = {
      id: crypto.randomUUID(),
      id_usuario: idUsuario,
      entidade: 'GitHub',
      acao,
      detalhes,
      criado_em: agora,
    };
    const db = obterFirestore();
    if (db) {
      await db.collection('logs_auditoria').doc(registro.id).set(registro);
      return;
    }
    memoria.logsAuditoria.push(registro);
  }

  async function registrarEntregaWebhook(
    deliveryId: string,
    projetoId: string,
    evento: string
  ): Promise<boolean> {
    const db = obterFirestore();
    if (db) {
      try {
        await db.collection('github_webhook_entregas').doc(deliveryId).create({
          delivery_id: deliveryId,
          id_projeto: projetoId,
          evento,
          recebido_em: new Date().toISOString(),
        });
        return true;
      } catch (err: unknown) {
        const codigo = (err as { code?: number | string })?.code;
        if (codigo === 6 || codigo === 'ALREADY_EXISTS') {
          return false;
        }
        throw err;
      }
    }
    if (memoria.webhookEntregas.has(deliveryId)) {
      return false;
    }
    memoria.webhookEntregas.add(deliveryId);
    return true;
  }

  function calcularResumoCache(
    cartoes: CartaoMemoria[],
    ultimosCommits: CommitResumo[],
    prsRecentes: PrResumo[]
  ): GithubResumoCache {
    const cartoesComIssue = cartoes.filter((c) => typeof c.github_issue_number === 'number');
    const total = cartoesComIssue.length;
    const concluidas = cartoesComIssue.filter((c) => c.coluna === 'done').length;
    const emAndamento = cartoesComIssue.filter((c) => c.coluna === 'in-progress').length;
    const abertas = total - concluidas;
    const percentual = total > 0 ? Math.round((concluidas / total) * 100) : 0;

    const milestonesMap = new Map<
      string,
      { abertas: number; concluidas: number; data_limite: string | null }
    >();
    for (const c of cartoesComIssue) {
      if (!c.github_milestone) continue;
      const atual = milestonesMap.get(c.github_milestone) ?? {
        abertas: 0,
        concluidas: 0,
        data_limite: c.data_vencimento ?? null,
      };
      if (c.coluna === 'done') {
        atual.concluidas += 1;
      } else {
        atual.abertas += 1;
      }
      if (!atual.data_limite && c.data_vencimento) {
        atual.data_limite = c.data_vencimento;
      }
      milestonesMap.set(c.github_milestone, atual);
    }

    const milestones: MilestoneResumo[] = Array.from(milestonesMap.entries()).map(
      ([titulo, dados]) => {
        const soma = dados.abertas + dados.concluidas;
        return {
          titulo,
          abertas: dados.abertas,
          concluidas: dados.concluidas,
          percentual: soma > 0 ? Math.round((dados.concluidas / soma) * 100) : 0,
          data_limite: dados.data_limite,
        };
      }
    );

    return {
      total_issues: total,
      abertas,
      em_andamento: emAndamento,
      concluidas,
      percentual_concluido: percentual,
      milestones,
      ultimos_commits: ultimosCommits,
      prs_recentes: prsRecentes,
      atualizado_em: new Date().toISOString(),
    };
  }

  // --- Métodos públicos do serviço ---

  async function obterStatusIntegracoes(idUsuario: string): Promise<StatusIntegracoes> {
    const [githubDoc, gmailDoc] = await Promise.all([
      lerIntegracaoUsuario(idUsuario, 'github'),
      lerIntegracaoUsuario(idUsuario, 'gmail'),
    ]);

    return {
      github: {
        conectado: Boolean(githubDoc && githubDoc.status === 'ativo'),
        conta_externa: githubDoc?.conta_externa ?? null,
        tipo_credencial: githubDoc?.tipo_credencial ?? null,
        status: githubDoc?.status ?? null,
        atualizado_em: githubDoc?.atualizado_em ?? null,
      },
      gmail: {
        conectado: Boolean(gmailDoc && gmailDoc.status === 'ativo'),
        conta_externa: gmailDoc?.conta_externa ?? null,
        status: gmailDoc?.status ?? null,
        refresh_emitido_em: gmailDoc?.refresh_emitido_em ?? null,
      },
    };
  }

  async function conectarGithub(
    idUsuario: string,
    token: string,
    tipo: 'pat' | 'oauth' = 'pat'
  ) {
    if (!token || token.trim().length === 0) {
      throw new ErroIntegracaoGithub(400, 'PAYLOAD_INVALIDO', 'Token do GitHub é obrigatório.');
    }

    const { response, rateLimit } = await requisicaoGithub('/user', token.trim(), {
      method: 'GET',
    });
    verificarRateLimitBaixo(rateLimit);

    if (!response.ok) {
      throw new ErroIntegracaoGithub(
        401,
        'GITHUB_TOKEN_INVALIDO',
        'Token do GitHub inválido ou sem permissões suficientes.'
      );
    }

    const usuarioGithub = (await response.json()) as { login?: string };
    const login = usuarioGithub.login || 'desconhecido';
    const tokenEnc = criptografarSegredo(token.trim(), idUsuario, 'github', chaveMestraHex);
    const agora = new Date().toISOString();

    await salvarIntegracaoUsuario({
      id_usuario: idUsuario,
      provedor: 'github',
      conta_externa: login,
      tipo_credencial: tipo,
      token_enc: tokenEnc,
      status: 'ativo',
      atualizado_em: agora,
    });

    return {
      conectado: true,
      conta_externa: login,
      tipo_credencial: tipo,
      status: 'ativo',
      atualizado_em: agora,
    };
  }

  async function desconectarGithub(idUsuario: string): Promise<{ desconectado: boolean }> {
    await removerIntegracaoUsuario(idUsuario, 'github');

    // Desativa syncs reversos dos projetos do usuário
    const db = obterFirestore();
    if (db) {
      const snap = await db
        .collection('projeto_integracao_github')
        .where('id_usuario', '==', idUsuario)
        .get();
      for (const doc of snap.docs) {
        await doc.ref.set(
          { sincronizar_status_reverso: false, atualizado_em: new Date().toISOString() },
          { merge: true }
        );
      }
    } else {
      for (const [chave, doc] of memoria.projetoIntegracaoGithub.entries()) {
        if (doc.id_usuario === idUsuario) {
          memoria.projetoIntegracaoGithub.set(chave, {
            ...doc,
            sincronizar_status_reverso: false,
            atualizado_em: new Date().toISOString(),
          });
        }
      }
    }

    return { desconectado: true };
  }

  async function obterTokenGithub(
    idUsuario: string
  ): Promise<{ token: string; tipo_credencial: 'pat' | 'oauth'; conta_externa: string }> {
    const doc = await lerIntegracaoUsuario(idUsuario, 'github');
    if (!doc || !doc.token_enc || doc.status !== 'ativo') {
      throw new ErroIntegracaoGithub(
        401,
        'GITHUB_NAO_CONECTADO',
        'Conta GitHub não conectada para este usuário.'
      );
    }

    const token = descriptografarSegredo(doc.token_enc, idUsuario, 'github', chaveMestraHex);
    return {
      token,
      tipo_credencial: doc.tipo_credencial ?? 'pat',
      conta_externa: doc.conta_externa,
    };
  }

  async function listarRepositoriosGithub(
    idUsuario: string,
    filtros: { busca?: string; pagina?: number; limite?: number } = {}
  ): Promise<RepositorioGithub[]> {
    const { token } = await obterTokenGithub(idUsuario);
    const pagina = Math.max(1, filtros.pagina ?? 1);
    const limite = Math.min(100, Math.max(1, filtros.limite ?? 30));

    const { response, rateLimit } = await requisicaoGithub(
      `/user/repos?per_page=${limite}&page=${pagina}&sort=updated&affiliation=owner,collaborator,organization_member`,
      token
    );
    verificarRateLimitBaixo(rateLimit);

    if (!response.ok) {
      throw new ErroIntegracaoGithub(
        response.status === 401 ? 401 : 502,
        'GITHUB_API_ERRO',
        'Não foi possível listar repositórios do GitHub.'
      );
    }

    const dados = (await response.json()) as Array<{
      id: number;
      name: string;
      full_name: string;
      private: boolean;
      default_branch: string;
      html_url: string;
      description: string | null;
      updated_at: string;
      owner?: { login?: string };
    }>;

    let repos: RepositorioGithub[] = dados.map((r) => ({
      id: r.id,
      owner: r.owner?.login ?? r.full_name.split('/')[0] ?? '',
      name: r.name,
      full_name: r.full_name,
      private: Boolean(r.private),
      default_branch: r.default_branch || 'main',
      html_url: r.html_url,
      description: r.description ?? null,
      updated_at: r.updated_at,
    }));

    if (filtros.busca && filtros.busca.trim().length > 0) {
      const termo = filtros.busca.trim().toLowerCase();
      repos = repos.filter(
        (r) =>
          r.full_name.toLowerCase().includes(termo) ||
          r.name.toLowerCase().includes(termo) ||
          (r.description ?? '').toLowerCase().includes(termo)
      );
    }

    return repos;
  }

  async function vincularRepositorioProjeto(
    idUsuario: string,
    projetoId: string,
    dados: {
      owner: string;
      repo: string;
      branch_padrao?: string;
      criar_webhook?: boolean;
      sincronizar_status_reverso?: boolean;
    }
  ) {
    if (!dados.owner || !dados.repo) {
      throw new ErroIntegracaoGithub(
        400,
        'PAYLOAD_INVALIDO',
        'owner e repo são obrigatórios para vincular repositório.'
      );
    }

    const { token } = await obterTokenGithub(idUsuario);
    const { response, rateLimit } = await requisicaoGithub(
      `/repos/${encodeURIComponent(dados.owner)}/${encodeURIComponent(dados.repo)}`,
      token
    );
    verificarRateLimitBaixo(rateLimit);

    if (!response.ok) {
      throw new ErroIntegracaoGithub(
        response.status === 404 ? 404 : 502,
        'GITHUB_REPO_NAO_ENCONTRADO',
        `Repositório ${dados.owner}/${dados.repo} não encontrado ou sem permissão de acesso.`
      );
    }

    const repoApi = (await response.json()) as { default_branch?: string; html_url?: string };
    const branchPadrao = dados.branch_padrao?.trim() || repoApi.default_branch || 'main';
    const repoUrl = repoApi.html_url || `https://github.com/${dados.owner}/${dados.repo}`;
    let webhookId: number | null = null;
    let webhookSecretEnc: string | null = null;

    if (dados.criar_webhook) {
      const segredoWebhook = crypto.randomBytes(32).toString('hex');
      webhookSecretEnc = criptografarSegredo(
        segredoWebhook,
        idUsuario,
        `github_webhook:${projetoId}`,
        chaveMestraHex
      );

      const hookResp = await requisicaoGithub(
        `/repos/${encodeURIComponent(dados.owner)}/${encodeURIComponent(dados.repo)}/hooks`,
        token,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'web',
            active: true,
            events: ['issues', 'pull_request', 'push'],
            config: {
              url: `${config.apiBaseUrl}/api/integracoes/github/webhook/${projetoId}`,
              content_type: 'json',
              secret: segredoWebhook,
              insecure_ssl: '0',
            },
          }),
        }
      );

      if (hookResp.response.ok) {
        const hookData = (await hookResp.response.json()) as { id?: number };
        webhookId = hookData.id ?? null;
      }
    }

    const agora = new Date().toISOString();
    const docIntegracao: ProjetoIntegracaoGithubDoc = {
      id_projeto: projetoId,
      id_usuario: idUsuario,
      owner: dados.owner,
      repo: dados.repo,
      branch_padrao: branchPadrao,
      webhook_id: webhookId,
      webhook_secret_enc: webhookSecretEnc,
      etag_issues: null,
      sincronizar_status_reverso: Boolean(dados.sincronizar_status_reverso),
      atualizado_em: agora,
    };

    await salvarProjetoIntegracao(docIntegracao);
    await atualizarProjeto(projetoId, idUsuario, {
      github_owner: dados.owner,
      github_repo: dados.repo,
      github_repo_owner: dados.owner,
      github_repo_nome: dados.repo,
      github_repo_url: repoUrl,
      github_branch_padrao: branchPadrao,
    });

    return {
      projeto_id: projetoId,
      owner: dados.owner,
      repo: dados.repo,
      repo_url: repoUrl,
      branch_padrao: branchPadrao,
      webhook_criado: Boolean(webhookId),
      sincronizar_status_reverso: docIntegracao.sincronizar_status_reverso,
      atualizado_em: agora,
    };
  }

  async function desvincularRepositorioProjeto(idUsuario: string, projetoId: string) {
    await removerProjetoIntegracao(projetoId);
    await atualizarProjeto(projetoId, idUsuario, {
      github_owner: null,
      github_repo: null,
      github_repo_owner: null,
      github_repo_nome: null,
      github_repo_url: null,
      github_branch_padrao: null,
      github_resumo_cache: null,
    });

    return { projeto_id: projetoId, desvinculado: true };
  }

  async function obterProgressoGithub(idUsuario: string, projetoId: string) {
    const integracao = await lerProjetoIntegracao(projetoId);
    if (!integracao || integracao.id_usuario !== idUsuario) {
      throw new ErroIntegracaoGithub(
        404,
        'GITHUB_PROJETO_NAO_VINCULADO',
        'Nenhum repositório GitHub vinculado a este projeto.'
      );
    }

    const projeto = await lerProjeto(projetoId);
    if (projeto?.github_resumo_cache) {
      return {
        vinculado: true,
        owner: integracao.owner,
        repo: integracao.repo,
        branch_padrao: integracao.branch_padrao,
        ...projeto.github_resumo_cache,
      };
    }

    const cartoes = await listarCartoesProjeto(projetoId);
    const resumo = calcularResumoCache(cartoes, [], []);
    return {
      vinculado: true,
      owner: integracao.owner,
      repo: integracao.repo,
      branch_padrao: integracao.branch_padrao,
      ...resumo,
    };
  }

  async function sincronizarProjetoGithub(
    idUsuario: string,
    projetoId: string,
    opcoesSync: { estrategia_conflito?: 'remoto' | 'local'; forcar?: boolean } = {}
  ): Promise<ResultadoSincronizacao> {
    const integracao = await lerProjetoIntegracao(projetoId);
    if (!integracao || integracao.id_usuario !== idUsuario) {
      throw new ErroIntegracaoGithub(
        404,
        'GITHUB_PROJETO_NAO_VINCULADO',
        'Nenhum repositório GitHub vinculado a este projeto.'
      );
    }

    const { token } = await obterTokenGithub(idUsuario);
    const headersIssues: Record<string, string> = {};
    if (!opcoesSync.forcar && integracao.etag_issues) {
      headersIssues['If-None-Match'] = integracao.etag_issues;
    }

    const { response: respIssues, rateLimit } = await requisicaoGithub(
      `/repos/${encodeURIComponent(integracao.owner)}/${encodeURIComponent(integracao.repo)}/issues?state=all&per_page=100&sort=updated`,
      token,
      { headers: headersIssues }
    );

    verificarRateLimitBaixo(rateLimit);

    if (respIssues.status === 304) {
      return {
        criadas: 0,
        atualizadas: 0,
        movidas: 0,
        conflitos: [],
        nao_modificado: true,
        rate_limit: rateLimit,
      };
    }

    if (!respIssues.ok) {
      throw new ErroIntegracaoGithub(
        502,
        'GITHUB_SYNC_ERRO',
        `Erro ao buscar issues do GitHub (HTTP ${respIssues.status}).`
      );
    }

    const novoEtag = respIssues.headers.get('etag');
    const itensBrutos = (await respIssues.json()) as GithubIssueApi[];
    // Filtro obrigatório: descarta objetos com pull_request definida
    const issues = itensBrutos.filter((item) => item.pull_request === undefined);

    // Busca PRs recentes para vincular PR <-> Issue
    const { response: respPrs, rateLimit: rateLimitPrs } = await requisicaoGithub(
      `/repos/${encodeURIComponent(integracao.owner)}/${encodeURIComponent(integracao.repo)}/pulls?state=all&per_page=30&sort=updated`,
      token
    );
    verificarRateLimitBaixo(rateLimitPrs);

    const prsApi: GithubPrApi[] = respPrs.ok ? ((await respPrs.json()) as GithubPrApi[]) : [];
    const prsAbertosPorIssue = new Map<number, number>();
    const prsRecentes: PrResumo[] = prsApi.map((pr) => {
      const vinculadas = extrairIssuesVinculadas(`${pr.title}\n${pr.body ?? ''}`);
      if (pr.state === 'open') {
        for (const issueNum of vinculadas) {
          prsAbertosPorIssue.set(issueNum, pr.number);
        }
      }
      return {
        numero: pr.number,
        titulo: pr.title,
        estado: pr.state,
        merged: Boolean(pr.merged_at),
        autor: pr.user?.login ?? 'desconhecido',
        url: pr.html_url,
        atualizado_em: pr.updated_at ?? new Date().toISOString(),
        issues_vinculadas: vinculadas,
      };
    });

    // Busca últimos commits na branch padrão
    const { response: respCommits } = await requisicaoGithub(
      `/repos/${encodeURIComponent(integracao.owner)}/${encodeURIComponent(integracao.repo)}/commits?sha=${encodeURIComponent(integracao.branch_padrao)}&per_page=10`,
      token
    );
    const commitsApi: GithubCommitApi[] = respCommits.ok
      ? ((await respCommits.json()) as GithubCommitApi[])
      : [];
    const ultimosCommits: CommitResumo[] = commitsApi.map((c) => ({
      sha: c.sha,
      mensagem: (c.commit?.message ?? '').split('\n')[0] ?? '',
      autor: c.author?.login ?? c.commit?.author?.name ?? 'desconhecido',
      data: c.commit?.author?.date ?? new Date().toISOString(),
      url: c.html_url,
    }));

    const cartoesExistentes = await listarCartoesProjeto(projetoId);
    const cartoesPorIssue = new Map<number, CartaoMemoria>();
    for (const c of cartoesExistentes) {
      if (typeof c.github_issue_number === 'number') {
        cartoesPorIssue.set(c.github_issue_number, c);
      }
    }

    let criadas = 0;
    let atualizadas = 0;
    let movidas = 0;
    const conflitos: ConflitoSincronizacao[] = [];
    const agora = new Date().toISOString();

    for (const issue of issues) {
      const labels = extrairNomesLabels(issue.labels);
      const prAbertoNumero = prsAbertosPorIssue.get(issue.number) ?? null;
      const novaColuna = mapearColunaIssue(issue.state, labels, prAbertoNumero !== null);
      const prioridade = mapearPrioridadeIssue(labels);
      const milestoneTitulo = issue.milestone?.title ?? null;
      const milestoneDueOn = issue.milestone?.due_on ?? null;
      const descricaoRemota = issue.body ?? '';

      const existente = cartoesPorIssue.get(issue.number);
      if (!existente) {
        const novoCartao: CartaoMemoria = {
          id: `gh-${projetoId}-${issue.number}`,
          id_usuario: idUsuario,
          id_projeto: projetoId,
          titulo: issue.title,
          descricao: descricaoRemota,
          coluna: novaColuna,
          prioridade,
          origem: 'github',
          data_vencimento: milestoneDueOn,
          github_issue_number: issue.number,
          github_issue_url: issue.html_url,
          github_issue_state: issue.state,
          github_labels: labels,
          github_milestone: milestoneTitulo,
          github_pr_number: prAbertoNumero,
          github_synced_at: agora,
          criado_em: agora,
          atualizado_em: agora,
        };
        await salvarCartao(novoCartao);
        cartoesPorIssue.set(issue.number, novoCartao);
        criadas += 1;
      } else {
        let tituloFinal = existente.titulo;
        let descricaoFinal = existente.descricao;

        const alteradoLocalmente =
          Boolean(existente.github_synced_at) &&
          existente.atualizado_em > (existente.github_synced_at ?? '');
        const alteradoRemotamente =
          Boolean(issue.updated_at) &&
          Boolean(existente.github_synced_at) &&
          (issue.updated_at ?? '') > (existente.github_synced_at ?? '');

        if (alteradoLocalmente && alteradoRemotamente) {
          if (existente.titulo !== issue.title) {
            if (opcoesSync.estrategia_conflito === 'remoto') {
              tituloFinal = issue.title;
            } else if (opcoesSync.estrategia_conflito !== 'local') {
              conflitos.push({
                cartao_id: existente.id,
                github_issue_number: issue.number,
                campo: 'titulo',
                valor_local: existente.titulo,
                valor_remoto: issue.title,
              });
            }
          }
          if (existente.descricao !== descricaoRemota) {
            if (opcoesSync.estrategia_conflito === 'remoto') {
              descricaoFinal = descricaoRemota;
            } else if (opcoesSync.estrategia_conflito !== 'local') {
              conflitos.push({
                cartao_id: existente.id,
                github_issue_number: issue.number,
                campo: 'descricao',
                valor_local: existente.descricao,
                valor_remoto: descricaoRemota,
              });
            }
          }
        } else {
          tituloFinal = issue.title;
          descricaoFinal = descricaoRemota;
        }

        if (existente.coluna !== novaColuna) {
          movidas += 1;
        }

        const cartaoAtualizado: CartaoMemoria = {
          ...existente,
          titulo: tituloFinal,
          descricao: descricaoFinal,
          coluna: novaColuna,
          prioridade,
          // Preserva origem local (ia / manual / template)
          origem: existente.origem,
          // Preserva data_vencimento manual se já definida
          data_vencimento: existente.data_vencimento ?? milestoneDueOn,
          github_issue_url: issue.html_url,
          github_issue_state: issue.state,
          github_labels: labels,
          github_milestone: milestoneTitulo,
          github_pr_number: prAbertoNumero ?? existente.github_pr_number ?? null,
          github_synced_at: agora,
          atualizado_em: agora,
        };
        await salvarCartao(cartaoAtualizado);
        cartoesPorIssue.set(issue.number, cartaoAtualizado);
        atualizadas += 1;
      }
    }

    const todosCartoes = await listarCartoesProjeto(projetoId);
    const resumo = calcularResumoCache(todosCartoes, ultimosCommits, prsRecentes);

    await salvarProjetoIntegracao({
      ...integracao,
      etag_issues: novoEtag ?? integracao.etag_issues ?? null,
      atualizado_em: agora,
    });
    await atualizarProjeto(projetoId, idUsuario, { github_resumo_cache: resumo });
    await registrarAuditoria(idUsuario, 'SYNC_GITHUB', {
      projeto_id: projetoId,
      criadas,
      atualizadas,
      movidas,
    });

    return {
      criadas,
      atualizadas,
      movidas,
      conflitos,
      rate_limit: rateLimitPrs.restante !== null ? rateLimitPrs : rateLimit,
      resumo,
    };
  }

  async function publicarCartaoComoIssue(
    idUsuario: string,
    projetoId: string,
    cartaoId: string
  ) {
    const integracao = await lerProjetoIntegracao(projetoId);
    if (!integracao || integracao.id_usuario !== idUsuario) {
      throw new ErroIntegracaoGithub(
        404,
        'GITHUB_PROJETO_NAO_VINCULADO',
        'Nenhum repositório GitHub vinculado a este projeto.'
      );
    }

    const cartao = await lerCartao(cartaoId);
    if (!cartao || cartao.id_projeto !== projetoId) {
      throw new ErroIntegracaoGithub(
        404,
        'CARTAO_NAO_ENCONTRADO',
        `Cartão '${cartaoId}' não encontrado no projeto '${projetoId}'.`
      );
    }

    const checklists = await listarChecklistsCartao(cartaoId);
    const corpoMarkdown = converterChecklistsParaMarkdown(
      cartao.descricao ?? '',
      checklists,
      cartao.id
    );

    const labels: string[] = [];
    if (cartao.prioridade === 'high') labels.push('priority:high');
    if (cartao.prioridade === 'low') labels.push('priority:low');
    if (cartao.coluna === 'in-progress') labels.push('in-progress');

    const { token } = await obterTokenGithub(idUsuario);
    const { response, rateLimit } = await requisicaoGithub(
      `/repos/${encodeURIComponent(integracao.owner)}/${encodeURIComponent(integracao.repo)}/issues`,
      token,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: cartao.titulo,
          body: corpoMarkdown,
          labels,
        }),
      }
    );

    verificarRateLimitBaixo(rateLimit);

    if (!response.ok) {
      throw new ErroIntegracaoGithub(
        502,
        'GITHUB_PUBLICAR_ERRO',
        `Falha ao criar Issue no GitHub (HTTP ${response.status}).`
      );
    }

    const issueCriada = (await response.json()) as {
      number: number;
      html_url: string;
      state: string;
    };
    const agora = new Date().toISOString();

    const cartaoAtualizado: CartaoMemoria = {
      ...cartao,
      github_issue_number: issueCriada.number,
      github_issue_url: issueCriada.html_url,
      github_issue_state: issueCriada.state || 'open',
      github_synced_at: agora,
      atualizado_em: agora,
    };
    await salvarCartao(cartaoAtualizado);

    return {
      cartao_id: cartao.id,
      github_issue_number: issueCriada.number,
      github_issue_url: issueCriada.html_url,
      corpo_markdown: corpoMarkdown,
      rate_limit: rateLimit,
    };
  }

  async function publicarLoteNoGithub(
    idUsuario: string,
    projetoId: string,
    cartaoIds: Array<string | number>,
    intervaloMs = 300
  ) {
    if (!Array.isArray(cartaoIds) || cartaoIds.length === 0) {
      throw new ErroIntegracaoGithub(
        400,
        'PAYLOAD_INVALIDO',
        'Informe ao menos um cartao_id em cartao_ids.'
      );
    }

    const publicadas: Array<{
      cartao_id: string;
      github_issue_number: number;
      github_issue_url: string;
    }> = [];
    const falhas: Array<{ cartao_id: string; erro: string }> = [];

    for (let i = 0; i < cartaoIds.length; i += 1) {
      if (i > 0 && intervaloMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, intervaloMs));
      }
      const id = String(cartaoIds[i]);
      try {
        const res = await publicarCartaoComoIssue(idUsuario, projetoId, id);
        publicadas.push({
          cartao_id: res.cartao_id,
          github_issue_number: res.github_issue_number,
          github_issue_url: res.github_issue_url,
        });
      } catch (err) {
        if (err instanceof ErroIntegracaoGithub && err.statusCode === 429) {
          throw err;
        }
        falhas.push({
          cartao_id: id,
          erro: err instanceof Error ? err.message : 'Erro desconhecido',
        });
      }
    }

    return { publicadas, falhas };
  }

  async function processarWebhookGithub(
    projetoId: string,
    entrada: {
      rawBody?: Buffer;
      signature256?: string;
      event?: string;
      deliveryId?: string;
      payload: Record<string, unknown>;
    }
  ) {
    const integracao = await lerProjetoIntegracao(projetoId);
    if (!integracao || !integracao.webhook_secret_enc) {
      throw new ErroIntegracaoGithub(
        401,
        'WEBHOOK_NAO_CONFIGURADO',
        'Webhook não configurado para este projeto.'
      );
    }

    if (!entrada.signature256 || !entrada.rawBody) {
      throw new ErroIntegracaoGithub(
        401,
        'WEBHOOK_ASSINATURA_AUSENTE',
        'Cabeçalho X-Hub-Signature-256 ou corpo bruto ausente.'
      );
    }

    const segredo = descriptografarSegredo(
      integracao.webhook_secret_enc,
      integracao.id_usuario,
      `github_webhook:${projetoId}`,
      chaveMestraHex
    );

    const esperado = `sha256=${crypto
      .createHmac('sha256', segredo)
      .update(entrada.rawBody)
      .digest('hex')}`;

    const bufRecebido = Buffer.from(entrada.signature256, 'utf8');
    const bufEsperado = Buffer.from(esperado, 'utf8');

    if (
      bufRecebido.length !== bufEsperado.length ||
      !crypto.timingSafeEqual(bufRecebido, bufEsperado)
    ) {
      throw new ErroIntegracaoGithub(
        401,
        'WEBHOOK_ASSINATURA_INVALIDA',
        'Assinatura HMAC-SHA256 do webhook GitHub inválida.'
      );
    }

    const deliveryId = entrada.deliveryId?.trim() || crypto.randomUUID();
    const evento = entrada.event?.trim() || 'unknown';

    const novaEntrega = await registrarEntregaWebhook(deliveryId, projetoId, evento);
    if (!novaEntrega) {
      return { sucesso: true, duplicado: true };
    }

    if (evento === 'ping') {
      return { sucesso: true, evento: 'ping', mensagem: 'Webhook validado com sucesso.' };
    }

    const agora = new Date().toISOString();
    const cartoes = await listarCartoesProjeto(projetoId);
    const projetoAtual = await lerProjeto(projetoId);
    const cacheAtual = projetoAtual?.github_resumo_cache;
    let ultimosCommits = cacheAtual?.ultimos_commits ?? [];
    const prsRecentes = cacheAtual?.prs_recentes ?? [];

    if (evento === 'issues' && entrada.payload.issue) {
      const issue = entrada.payload.issue as GithubIssueApi;
      const labels = extrairNomesLabels(issue.labels);
      const novaColuna = mapearColunaIssue(issue.state, labels, false);
      const prioridade = mapearPrioridadeIssue(labels);
      const existente = cartoes.find((c) => c.github_issue_number === issue.number);

      if (existente) {
        await salvarCartao({
          ...existente,
          titulo: issue.title ?? existente.titulo,
          descricao: issue.body ?? existente.descricao,
          coluna: novaColuna,
          prioridade,
          github_issue_state: issue.state,
          github_labels: labels,
          github_milestone: issue.milestone?.title ?? null,
          github_synced_at: agora,
          atualizado_em: agora,
        });
      } else {
        await salvarCartao({
          id: `gh-${projetoId}-${issue.number}`,
          id_usuario: integracao.id_usuario,
          id_projeto: projetoId,
          titulo: issue.title,
          descricao: issue.body ?? '',
          coluna: novaColuna,
          prioridade,
          origem: 'github',
          data_vencimento: issue.milestone?.due_on ?? null,
          github_issue_number: issue.number,
          github_issue_url: issue.html_url,
          github_issue_state: issue.state,
          github_labels: labels,
          github_milestone: issue.milestone?.title ?? null,
          github_synced_at: agora,
          criado_em: agora,
          atualizado_em: agora,
        });
      }
    } else if (evento === 'pull_request' && entrada.payload.pull_request) {
      const pr = entrada.payload.pull_request as {
        number: number;
        title?: string;
        body?: string;
        state?: string;
        merged?: boolean;
      };
      const issuesRef = extrairIssuesVinculadas(`${pr.title ?? ''}\n${pr.body ?? ''}`);
      const acao = String(entrada.payload.action ?? '');

      for (const issueNum of issuesRef) {
        const cartao = cartoes.find((c) => c.github_issue_number === issueNum);
        if (!cartao) continue;

        let novaColuna = cartao.coluna;
        if (pr.merged === true) {
          novaColuna = 'done';
        } else if (acao === 'opened' || acao === 'reopened' || pr.state === 'open') {
          novaColuna = 'in-progress';
        }

        await salvarCartao({
          ...cartao,
          coluna: novaColuna,
          github_pr_number: pr.number,
          github_synced_at: agora,
          atualizado_em: agora,
        });
      }
    } else if (evento === 'push') {
      const ref = String(entrada.payload.ref ?? '');
      const refEsperada = `refs/heads/${integracao.branch_padrao}`;
      if (!ref || ref === refEsperada) {
        const commitsPayload = Array.isArray(entrada.payload.commits)
          ? (entrada.payload.commits as Array<{
              id?: string;
              message?: string;
              timestamp?: string;
              url?: string;
              author?: { name?: string; username?: string };
            }>)
          : [];

        const novosCommits: CommitResumo[] = commitsPayload.map((c) => ({
          sha: c.id ?? '',
          mensagem: (c.message ?? '').split('\n')[0] ?? '',
          autor: c.author?.username ?? c.author?.name ?? 'desconhecido',
          data: c.timestamp ?? agora,
          url: c.url ?? '',
        }));

        ultimosCommits = [...novosCommits, ...ultimosCommits].slice(0, 10);

        const issuesFechadas = new Set<number>();
        for (const c of commitsPayload) {
          for (const num of extrairIssuesVinculadas(c.message)) {
            issuesFechadas.add(num);
          }
        }

        for (const issueNum of issuesFechadas) {
          const cartao = cartoes.find((c) => c.github_issue_number === issueNum);
          if (cartao) {
            await salvarCartao({
              ...cartao,
              coluna: 'done',
              github_issue_state: 'closed',
              github_synced_at: agora,
              atualizado_em: agora,
            });
          }
        }
      }
    }

    const cartoesAtualizados = await listarCartoesProjeto(projetoId);
    const resumo = calcularResumoCache(cartoesAtualizados, ultimosCommits, prsRecentes);
    await atualizarProjeto(projetoId, integracao.id_usuario, { github_resumo_cache: resumo });
    await registrarAuditoria(integracao.id_usuario, 'SYNC_GITHUB', {
      projeto_id: projetoId,
      evento,
      delivery_id: deliveryId,
    });

    return { sucesso: true, evento, delivery_id: deliveryId };
  }

  return {
    obterStatusIntegracoes,
    conectarGithub,
    desconectarGithub,
    obterTokenGithub,
    listarRepositoriosGithub,
    vincularRepositorioProjeto,
    desvincularRepositorioProjeto,
    obterProgressoGithub,
    sincronizarProjetoGithub,
    publicarCartaoComoIssue,
    publicarLoteNoGithub,
    processarWebhookGithub,
  };
}

export type ServicoGithub = ReturnType<typeof criarServicoGithub>;

export const servicoGithubPadrao = criarServicoGithub();
