/**
 * Cliente HTTP autenticado para os endpoints `/api/integracoes/gmail/*` da `api_sgdi/`.
 *
 * Reutiliza `obterIdToken` e `obterBaseUrlApiIa` de `@/lib/ia/cliente-ia`,
 * desembrulha `{ sucesso: true, dados }`, detecta `GMAIL_REAUTH_NECESSARIA`
 * e suporta `FormData` (envio com anexos) e `Blob` (download binário).
 */

import { obterBaseUrlApiIa, obterIdToken } from '@/lib/ia/cliente-ia';

export const ROTAS_API_GMAIL = {
  AUTH_URL: '/api/integracoes/gmail/auth-url',
  DESCONECTAR: '/api/integracoes/gmail/desconectar',
  THREADS: '/api/integracoes/gmail/threads',
  thread: (threadId: string) =>
    `/api/integracoes/gmail/threads/${encodeURIComponent(threadId)}`,
  responderThread: (threadId: string) =>
    `/api/integracoes/gmail/threads/${encodeURIComponent(threadId)}/responder`,
  leituraThread: (threadId: string) =>
    `/api/integracoes/gmail/threads/${encodeURIComponent(threadId)}/leitura`,
  anexoMensagem: (messageId: string, attachmentId: string) =>
    `/api/integracoes/gmail/mensagens/${encodeURIComponent(messageId)}/anexos/${encodeURIComponent(attachmentId)}`,
  ENVIAR: '/api/integracoes/gmail/enviar',
} as const;

export interface RespostaAuthUrlGmail {
  url: string;
}

export interface AnexoEmailMetadados {
  attachmentId: string;
  filename: string;
  mimeType: string;
  size: number;
}

export interface ResumoThreadGmail {
  id: string;
  snippet?: string;
  assunto: string;
  de: string;
  para?: string;
  data: string;
  nao_lida: boolean;
  tem_anexo: boolean;
  qtd_mensagens?: number;
}

export interface RespostaListaThreadsGmail {
  threads: ResumoThreadGmail[];
  next_page_token?: string | null;
  total_estimado?: number;
}

export interface MensagemThreadGmail {
  id: string;
  thread_id?: string;
  assunto: string;
  de: string;
  para: string;
  cc?: string | null;
  data: string;
  message_id?: string | null;
  references?: string | null;
  in_reply_to?: string | null;
  nao_lida?: boolean;
  corpo_html: string;
  corpo_texto?: string;
  anexos: AnexoEmailMetadados[];
}

export interface DetalheThreadGmail {
  id: string;
  assunto: string;
  nao_lida: boolean;
  mensagens: MensagemThreadGmail[];
}

export interface ParametrosListarThreadsGmail {
  cliente_id?: string;
  projeto_id?: string;
  email_cliente?: string;
  q?: string;
  apenas_nao_lidas?: boolean;
  limite?: number;
  page_token?: string;
}

export interface EntradaEnviarEmailGmail {
  para: string;
  cc?: string;
  bcc?: string;
  assunto: string;
  corpo_html: string;
  projeto_id?: string;
  cliente_id?: string;
  contrato_id?: string;
  anexos?: File[];
}

export interface EntradaResponderThreadGmail {
  corpo_html: string;
  cc?: string;
  bcc?: string;
  projeto_id?: string;
  cliente_id?: string;
  contrato_id?: string;
  anexos?: File[];
}

export interface RespostaEnvioEmailGmail {
  id: string;
  thread_id: string;
  enviado?: boolean;
}

interface EnvelopeErroApi {
  sucesso?: false;
  erro?: string;
  codigo_erro?: string;
  mensagem?: string;
  detalhes?: unknown;
}

export class ErroApiGmail extends Error {
  readonly status: number;
  readonly codigoErro: string;
  readonly detalhes?: unknown;
  readonly requerReauth: boolean;

  constructor(params: {
    mensagem: string;
    status?: number;
    codigoErro?: string;
    detalhes?: unknown;
  }) {
    super(params.mensagem);
    this.name = 'ErroApiGmail';
    this.status = params.status ?? 500;
    this.codigoErro = params.codigoErro ?? 'ERRO_GMAIL';
    this.detalhes = params.detalhes;
    this.requerReauth = this.codigoErro === 'GMAIL_REAUTH_NECESSARIA';
  }
}

export function ehErroReauthGmail(erro: unknown): erro is ErroApiGmail {
  return erro instanceof ErroApiGmail && erro.codigoErro === 'GMAIL_REAUTH_NECESSARIA';
}

const JANELA_TESTING_GMAIL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Calcula quantos dias restam na janela de 7 dias do refresh_token em modo Testing,
 * usando `dias_restantes_refresh` quando fornecido ou derivando de `refresh_emitido_em`.
 */
export function calcularDiasRestantesRefreshGmail(
  gmail?: {
    dias_restantes_refresh?: number | null;
    refresh_emitido_em?: string | null;
  } | null
): number | null {
  if (!gmail) return null;
  if (
    typeof gmail.dias_restantes_refresh === 'number' &&
    Number.isFinite(gmail.dias_restantes_refresh)
  ) {
    return Math.max(0, Math.ceil(gmail.dias_restantes_refresh));
  }
  if (typeof gmail.refresh_emitido_em === 'string' && gmail.refresh_emitido_em) {
    const emitidoEm = Date.parse(gmail.refresh_emitido_em);
    if (Number.isFinite(emitidoEm)) {
      const restanteMs = emitidoEm + JANELA_TESTING_GMAIL_MS - Date.now();
      return Math.max(0, Math.ceil(restanteMs / (24 * 60 * 60 * 1000)));
    }
  }
  return null;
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

async function construirErro(res: Response): Promise<ErroApiGmail> {
  let corpo: EnvelopeErroApi | null = null;
  try {
    corpo = (await res.json()) as EnvelopeErroApi;
  } catch {
    corpo = null;
  }

  const codigoErro =
    (typeof corpo?.codigo_erro === 'string' && corpo.codigo_erro) ||
    (typeof corpo?.erro === 'string' && corpo.erro === 'GMAIL_REAUTH_NECESSARIA'
      ? 'GMAIL_REAUTH_NECESSARIA'
      : res.status === 401
        ? 'NAO_AUTORIZADO'
        : 'ERRO_GMAIL');

  const mensagem =
    (typeof corpo?.mensagem === 'string' && corpo.mensagem.trim()) ||
    (typeof corpo?.erro === 'string' && corpo.erro.trim()) ||
    (codigoErro === 'GMAIL_REAUTH_NECESSARIA'
      ? 'Sua conexão com o Gmail expirou. Reconecte para continuar sem perder o rascunho.'
      : res.status === 401
        ? 'Sessão expirada ou não autorizada.'
        : `Erro ao comunicar com a API do Gmail (HTTP ${res.status}).`);

  return new ErroApiGmail({
    mensagem,
    status: res.status,
    codigoErro,
    detalhes: corpo?.detalhes,
  });
}

async function requisitarApiGmail<TSaida>(
  metodo: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  rota: string,
  body?: unknown
): Promise<TSaida> {
  const token = await obterIdToken();
  if (!token) {
    throw new ErroApiGmail({
      mensagem: 'Sessão expirada ou não autenticada. Faça login novamente.',
      status: 401,
      codigoErro: 'NAO_AUTORIZADO',
    });
  }

  const ehFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
  };
  if (body !== undefined && !ehFormData) {
    headers['Content-Type'] = 'application/json';
  }

  let res: Response;
  try {
    res = await fetch(montarUrl(rota), {
      method: metodo,
      headers,
      body:
        body === undefined
          ? undefined
          : ehFormData
            ? (body as FormData)
            : JSON.stringify(body),
    });
  } catch (err) {
    throw new ErroApiGmail({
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

export async function obterUrlAuthGmail(): Promise<RespostaAuthUrlGmail> {
  return requisitarApiGmail<RespostaAuthUrlGmail>('GET', ROTAS_API_GMAIL.AUTH_URL);
}

export async function desconectarGmail(): Promise<{ desconectado?: boolean }> {
  return requisitarApiGmail<{ desconectado?: boolean }>(
    'DELETE',
    ROTAS_API_GMAIL.DESCONECTAR
  );
}

export async function listarThreadsGmail(
  params: ParametrosListarThreadsGmail = {}
): Promise<RespostaListaThreadsGmail> {
  const search = new URLSearchParams();
  if (params.cliente_id) search.set('cliente_id', params.cliente_id);
  if (params.projeto_id) search.set('projeto_id', params.projeto_id);
  if (params.email_cliente) search.set('email_cliente', params.email_cliente);
  if (params.q && params.q.trim()) search.set('q', params.q.trim());
  if (params.apenas_nao_lidas) search.set('apenas_nao_lidas', 'true');
  if (params.limite) search.set('limite', String(params.limite));
  if (params.page_token) search.set('page_token', params.page_token);

  const qs = search.toString();
  const rota = qs ? `${ROTAS_API_GMAIL.THREADS}?${qs}` : ROTAS_API_GMAIL.THREADS;

  const dados = await requisitarApiGmail<RespostaListaThreadsGmail>(
    'GET',
    rota
  );
  return {
    threads: dados.threads ?? [],
    next_page_token: dados.next_page_token ?? null,
    total_estimado: dados.total_estimado,
  };
}

export async function obterThreadGmail(
  threadId: string
): Promise<DetalheThreadGmail> {
  return requisitarApiGmail<DetalheThreadGmail>(
    'GET',
    ROTAS_API_GMAIL.thread(threadId)
  );
}

export async function baixarAnexoGmail(
  messageId: string,
  attachmentId: string
): Promise<Blob> {
  const token = await obterIdToken();
  if (!token) {
    throw new ErroApiGmail({
      mensagem: 'Sessão expirada ou não autenticada.',
      status: 401,
      codigoErro: 'NAO_AUTORIZADO',
    });
  }

  let res: Response;
  try {
    res = await fetch(
      montarUrl(ROTAS_API_GMAIL.anexoMensagem(messageId, attachmentId)),
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );
  } catch (err) {
    throw new ErroApiGmail({
      mensagem: 'Falha de rede ao baixar anexo do Gmail.',
      status: 0,
      codigoErro: 'REDE_INDISPONIVEL',
      detalhes: err,
    });
  }

  if (!res.ok) {
    throw await construirErro(res);
  }

  return res.blob();
}

export async function enviarEmailGmail(
  entrada: EntradaEnviarEmailGmail
): Promise<RespostaEnvioEmailGmail> {
  if (entrada.anexos && entrada.anexos.length > 0) {
    const form = new FormData();
    form.append('para', entrada.para);
    if (entrada.cc) form.append('cc', entrada.cc);
    if (entrada.bcc) form.append('bcc', entrada.bcc);
    form.append('assunto', entrada.assunto);
    form.append('corpo_html', entrada.corpo_html);
    if (entrada.projeto_id) form.append('projeto_id', entrada.projeto_id);
    if (entrada.cliente_id) form.append('cliente_id', entrada.cliente_id);
    if (entrada.contrato_id) form.append('contrato_id', entrada.contrato_id);
    entrada.anexos.forEach((arquivo) => {
      form.append('anexos', arquivo, arquivo.name);
    });

    return requisitarApiGmail<RespostaEnvioEmailGmail>(
      'POST',
      ROTAS_API_GMAIL.ENVIAR,
      form
    );
  }

  return requisitarApiGmail<RespostaEnvioEmailGmail>(
    'POST',
    ROTAS_API_GMAIL.ENVIAR,
    {
      para: entrada.para,
      cc: entrada.cc,
      bcc: entrada.bcc,
      assunto: entrada.assunto,
      corpo_html: entrada.corpo_html,
      projeto_id: entrada.projeto_id,
      cliente_id: entrada.cliente_id,
      contrato_id: entrada.contrato_id,
    }
  );
}

export async function responderThreadGmail(
  threadId: string,
  entrada: EntradaResponderThreadGmail
): Promise<RespostaEnvioEmailGmail> {
  if (entrada.anexos && entrada.anexos.length > 0) {
    const form = new FormData();
    form.append('corpo_html', entrada.corpo_html);
    if (entrada.cc) form.append('cc', entrada.cc);
    if (entrada.bcc) form.append('bcc', entrada.bcc);
    if (entrada.projeto_id) form.append('projeto_id', entrada.projeto_id);
    if (entrada.cliente_id) form.append('cliente_id', entrada.cliente_id);
    if (entrada.contrato_id) form.append('contrato_id', entrada.contrato_id);
    entrada.anexos.forEach((arquivo) => {
      form.append('anexos', arquivo, arquivo.name);
    });

    return requisitarApiGmail<RespostaEnvioEmailGmail>(
      'POST',
      ROTAS_API_GMAIL.responderThread(threadId),
      form
    );
  }

  return requisitarApiGmail<RespostaEnvioEmailGmail>(
    'POST',
    ROTAS_API_GMAIL.responderThread(threadId),
    {
      corpo_html: entrada.corpo_html,
      cc: entrada.cc,
      bcc: entrada.bcc,
      projeto_id: entrada.projeto_id,
      cliente_id: entrada.cliente_id,
      contrato_id: entrada.contrato_id,
    }
  );
}

export async function alterarLeituraThreadGmail(
  threadId: string,
  lida: boolean
): Promise<{ thread_id?: string; lida: boolean }> {
  return requisitarApiGmail<{ thread_id?: string; lida: boolean }>(
    'PATCH',
    ROTAS_API_GMAIL.leituraThread(threadId),
    { lida }
  );
}
