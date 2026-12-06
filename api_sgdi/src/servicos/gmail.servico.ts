import crypto from 'node:crypto';
import { config } from '../config/env.js';
import { obterFirebaseStorage, obterFirestore } from './firebase.servico.js';
import { criptografarSegredo, descriptografarSegredo } from './criptografia.servico.js';
import {
  codificarBase64Url,
  decodificarArvoreMime,
  decodificarBase64UrlParaBuffer,
  montarHeaderReferences,
  montarMensagemRawGmail,
  normalizarAssuntoResposta,
  obterHeaderMime,
  type AnexoEmailMetadado,
  type AnexoParaEnvio,
  type GmailHeader,
  type GmailMessagePart,
} from './mime.servico.js';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

export const ESCOPOS_GMAIL = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.modify',
  'openid',
  'email',
].join(' ');

const MARGEM_RENOVACAO_MS = 5 * 60 * 1000; // 5 minutos
const EXPIRACAO_STATE_MS = 10 * 60 * 1000; // 10 minutos

export class ErroIntegracaoGmail extends Error {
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
    this.name = 'ErroIntegracaoGmail';
    this.statusCode = statusCode;
    this.codigoErro = codigoErro;
    this.detalhes = detalhes;
  }
}

export interface CredencialGmailDoc {
  id_usuario: string;
  provedor: 'gmail';
  tipo_credencial: 'oauth';
  access_token_enc: string;
  refresh_token_enc: string;
  token_expira_em: string;
  refresh_emitido_em: string;
  conta_externa: string;
  status: 'ativo' | 'expirado';
  atualizado_em: string;
}

export interface ResumoThreadGmail {
  id: string;
  snippet: string;
  assunto: string;
  de: string;
  para: string;
  data: string;
  nao_lida: boolean;
  tem_anexo: boolean;
  qtd_mensagens: number;
}

export interface MensagemThreadGmail {
  id: string;
  thread_id: string;
  assunto: string;
  de: string;
  para: string;
  cc: string;
  data: string;
  message_id: string;
  in_reply_to: string;
  references: string;
  snippet: string;
  corpo_html: string;
  corpo_texto: string;
  nao_lida: boolean;
  anexos: AnexoEmailMetadado[];
}

export interface DetalheThreadGmail {
  id: string;
  assunto: string;
  nao_lida: boolean;
  mensagens: MensagemThreadGmail[];
}

export interface FiltrosThreadsGmail {
  cliente_id?: string;
  projeto_id?: string;
  email_cliente?: string;
  q?: string;
  apenas_nao_lidas?: boolean;
  limite?: number;
  page_token?: string;
}

export interface DadosEnvioEmailGmail {
  para: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  assunto: string;
  corpo_html: string;
  projeto_id?: string;
  cliente_id?: string;
  contrato_id?: string;
  anexos?: AnexoParaEnvio[];
}

export interface DadosRespostaThreadGmail {
  para?: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  corpo_html: string;
  projeto_id?: string;
  cliente_id?: string;
  contrato_id?: string;
  anexos?: AnexoParaEnvio[];
}

export interface DependenciasGmail {
  fetchImpl?: typeof fetch;
  usarMemoria?: boolean;
  baixarArquivoStorage?: (caminho: string) => Promise<Buffer>;
  agora?: () => number;
}

interface StatePayload {
  uid: string;
  nonce: string;
  exp: number;
}

interface GmailApiMessage {
  id: string;
  threadId?: string;
  labelIds?: string[];
  snippet?: string;
  payload?: GmailMessagePart & { headers?: GmailHeader[] };
}

interface GmailApiThread {
  id: string;
  snippet?: string;
  messages?: GmailApiMessage[];
}

function resolverChaveMestraState(): Buffer {
  const hex = (process.env.INTEGRACOES_MASTER_KEY ?? config.integracoesMasterKey ?? '').trim();
  if (!hex || !/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new ErroIntegracaoGmail(
      500,
      'CHAVE_MESTRA_AUSENTE',
      'INTEGRACOES_MASTER_KEY não configurada ou inválida para assinatura OAuth.'
    );
  }
  return Buffer.from(hex, 'hex');
}

function resolverConfigGoogle(): {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  frontendUrl: string;
} {
  return {
    clientId: (process.env.GOOGLE_CLIENT_ID ?? config.googleClientId ?? '').trim(),
    clientSecret: (process.env.GOOGLE_CLIENT_SECRET ?? config.googleClientSecret ?? '').trim(),
    redirectUri:
      (process.env.GOOGLE_REDIRECT_URI ?? config.googleRedirectUri ?? '').trim() ||
      'http://localhost:3001/api/integracoes/gmail/callback',
    frontendUrl:
      (process.env.FRONTEND_URL ?? config.frontendUrl ?? '').trim() || 'http://localhost:8080',
  };
}

function partePossuiAnexo(parte?: GmailMessagePart): boolean {
  if (!parte) return false;
  if (parte.body?.attachmentId && parte.filename) {
    return true;
  }
  if (Array.isArray(parte.parts)) {
    return parte.parts.some((filha) => partePossuiAnexo(filha));
  }
  return false;
}

export function criarServicoGmail(deps: DependenciasGmail = {}) {
  const fetchFn = deps.fetchImpl ?? globalThis.fetch;
  const agoraFn = deps.agora ?? (() => Date.now());
  const locksRenovacao = new Map<string, Promise<string>>();

  // Armazenamento em memória para testes offline ($0 em CI)
  const memIntegracoes = new Map<string, CredencialGmailDoc>();
  const memClientes = new Map<string, { id_usuario: string; email?: string; nome?: string }>();
  const memContratos = new Map<
    string,
    { id_usuario: string; titulo?: string; arquivo_pdf_path?: string | null }
  >();
  const memVinculos = new Map<string, Record<string, unknown>>();
  const memLogs: Record<string, unknown>[] = [];

  function usarFirestore(): boolean {
    if (deps.usarMemoria) return false;
    return obterFirestore() !== null;
  }

  async function lerCredencial(idUsuario: string): Promise<CredencialGmailDoc | null> {
    const docId = `${idUsuario}_gmail`;
    if (usarFirestore()) {
      const db = obterFirestore()!;
      const snap = await db.collection('integracoes_usuario').doc(docId).get();
      if (!snap.exists) return null;
      return snap.data() as CredencialGmailDoc;
    }
    return memIntegracoes.get(docId) ?? null;
  }

  async function salvarCredencial(idUsuario: string, doc: CredencialGmailDoc): Promise<void> {
    const docId = `${idUsuario}_gmail`;
    if (usarFirestore()) {
      const db = obterFirestore()!;
      await db.collection('integracoes_usuario').doc(docId).set(doc, { merge: true });
      return;
    }
    memIntegracoes.set(docId, { ...doc });
  }

  async function removerCredencial(idUsuario: string): Promise<void> {
    const docId = `${idUsuario}_gmail`;
    if (usarFirestore()) {
      const db = obterFirestore()!;
      await db.collection('integracoes_usuario').doc(docId).delete();
      return;
    }
    memIntegracoes.delete(docId);
  }

  async function registrarAuditoria(
    idUsuario: string,
    acao: string,
    detalhes: Record<string, unknown>
  ): Promise<void> {
    const registro = {
      id_usuario: idUsuario,
      acao,
      entidade: 'Email',
      detalhes,
      criado_em: new Date(agoraFn()).toISOString(),
    };
    if (usarFirestore()) {
      try {
        const db = obterFirestore()!;
        await db.collection('logs_auditoria').add(registro);
      } catch {
        // Best-effort para não bloquear envio de e-mail
      }
      return;
    }
    memLogs.push(registro);
  }

  async function salvarVinculoThread(
    idUsuario: string,
    gmailThreadId: string,
    dados: {
      gmail_message_id?: string;
      projeto_id?: string;
      cliente_id?: string;
      contrato_id?: string;
      assunto?: string;
      para?: string;
    }
  ): Promise<void> {
    const docId = `${idUsuario}_${gmailThreadId}`;
    const payload = {
      id_usuario: idUsuario,
      gmail_thread_id: gmailThreadId,
      gmail_message_id: dados.gmail_message_id ?? null,
      id_projeto: dados.projeto_id ?? null,
      id_cliente: dados.cliente_id ?? null,
      id_contrato: dados.contrato_id ?? null,
      assunto: dados.assunto ?? null,
      para: dados.para ?? null,
      atualizado_em: new Date(agoraFn()).toISOString(),
    };

    if (usarFirestore()) {
      const db = obterFirestore()!;
      await db.collection('emails_projetos_vinculos').doc(docId).set(payload, { merge: true });
      return;
    }
    memVinculos.set(docId, payload);
  }

  async function buscarEmailCliente(idUsuario: string, clienteId: string): Promise<string | null> {
    if (usarFirestore()) {
      const db = obterFirestore()!;
      const snap = await db.collection('clientes').doc(clienteId).get();
      if (!snap.exists) return null;
      const data = snap.data() as { id_usuario?: string; email?: string };
      if (data.id_usuario && data.id_usuario !== idUsuario) return null;
      return data.email?.trim() || null;
    }
    const cliente = memClientes.get(clienteId);
    if (!cliente || cliente.id_usuario !== idUsuario) return null;
    return cliente.email?.trim() || null;
  }

  async function obterAnexoPdfContrato(
    idUsuario: string,
    contratoId: string
  ): Promise<AnexoParaEnvio | null> {
    let arquivoPdfPath: string | null | undefined;
    let tituloContrato = 'contrato';

    if (usarFirestore()) {
      const db = obterFirestore()!;
      const snap = await db.collection('contratos').doc(contratoId).get();
      if (!snap.exists) return null;
      const data = snap.data() as {
        id_usuario?: string;
        titulo?: string;
        arquivo_pdf_path?: string | null;
      };
      if (data.id_usuario && data.id_usuario !== idUsuario) {
        throw new ErroIntegracaoGmail(
          403,
          'CONTRATO_NAO_AUTORIZADO',
          'Contrato não pertence ao usuário autenticado.'
        );
      }
      arquivoPdfPath = data.arquivo_pdf_path;
      if (data.titulo) tituloContrato = data.titulo;
    } else {
      const contrato = memContratos.get(contratoId);
      if (!contrato) return null;
      if (contrato.id_usuario !== idUsuario) {
        throw new ErroIntegracaoGmail(
          403,
          'CONTRATO_NAO_AUTORIZADO',
          'Contrato não pertence ao usuário autenticado.'
        );
      }
      arquivoPdfPath = contrato.arquivo_pdf_path;
      if (contrato.titulo) tituloContrato = contrato.titulo;
    }

    if (!arquivoPdfPath) {
      return null;
    }

    let buffer: Buffer;
    if (deps.baixarArquivoStorage) {
      buffer = await deps.baixarArquivoStorage(arquivoPdfPath);
    } else {
      const storage = obterFirebaseStorage();
      if (!storage) {
        return null;
      }
      const [conteudo] = await storage.bucket().file(arquivoPdfPath).download();
      buffer = conteudo;
    }

    const nomeArquivoSeguro =
      tituloContrato
        .replace(/[^\p{L}\p{N}\s._-]+/gu, '')
        .trim()
        .replace(/\s+/g, '_') || 'contrato';

    return {
      filename: nomeArquivoSeguro.toLowerCase().endsWith('.pdf')
        ? nomeArquivoSeguro
        : `${nomeArquivoSeguro}.pdf`,
      mimeType: 'application/pdf',
      content: buffer,
    };
  }

  function assinarState(idUsuario: string): string {
    const chave = resolverChaveMestraState();
    const payload: StatePayload = {
      uid: idUsuario,
      nonce: crypto.randomBytes(16).toString('hex'),
      exp: agoraFn() + EXPIRACAO_STATE_MS,
    };
    const payloadB64 = codificarBase64Url(JSON.stringify(payload));
    const assinatura = crypto.createHmac('sha256', chave).update(payloadB64).digest('base64url');
    return `${payloadB64}.${assinatura}`;
  }

  function validarState(state: string): StatePayload {
    const chave = resolverChaveMestraState();
    const partes = (state || '').split('.');
    if (partes.length !== 2 || !partes[0] || !partes[1]) {
      throw new ErroIntegracaoGmail(
        400,
        'STATE_OAUTH_INVALIDO',
        'Parâmetro state OAuth ausente ou malformado.'
      );
    }

    const [payloadB64, assinaturaRecebida] = partes;
    const assinaturaEsperada = crypto
      .createHmac('sha256', chave)
      .update(payloadB64)
      .digest('base64url');

    const bufRecebida = Buffer.from(assinaturaRecebida, 'utf8');
    const bufEsperada = Buffer.from(assinaturaEsperada, 'utf8');
    if (
      bufRecebida.length !== bufEsperada.length ||
      !crypto.timingSafeEqual(bufRecebida, bufEsperada)
    ) {
      throw new ErroIntegracaoGmail(
        400,
        'STATE_OAUTH_INVALIDO',
        'Assinatura do parâmetro state OAuth inválida.'
      );
    }

    let payload: StatePayload;
    try {
      const json = decodificarBase64UrlParaBuffer(payloadB64).toString('utf8');
      payload = JSON.parse(json) as StatePayload;
    } catch {
      throw new ErroIntegracaoGmail(
        400,
        'STATE_OAUTH_INVALIDO',
        'Payload do parâmetro state OAuth corrompido.'
      );
    }

    if (!payload.uid || typeof payload.exp !== 'number') {
      throw new ErroIntegracaoGmail(
        400,
        'STATE_OAUTH_INVALIDO',
        'Payload do parâmetro state OAuth incompleto.'
      );
    }

    if (agoraFn() > payload.exp) {
      throw new ErroIntegracaoGmail(
        400,
        'STATE_OAUTH_EXPIRADO',
        'Sessão de autorização OAuth expirada. Inicie a conexão novamente.'
      );
    }

    return payload;
  }

  async function gerarUrlAuthGmail(idUsuario: string): Promise<{ url: string; state: string }> {
    const { clientId, redirectUri } = resolverConfigGoogle();
    if (!clientId) {
      throw new ErroIntegracaoGmail(
        500,
        'GMAIL_CONFIG_AUSENTE',
        'GOOGLE_CLIENT_ID não configurado no servidor.'
      );
    }

    const state = assinarState(idUsuario);
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      scope: ESCOPOS_GMAIL,
      state,
    });

    return {
      url: `${GOOGLE_AUTH_URL}?${params.toString()}`,
      state,
    };
  }

  async function processarCallbackGmail(
    code: string,
    state: string
  ): Promise<{ redirectUrl: string; email: string; idUsuario: string }> {
    if (!code || !code.trim()) {
      throw new ErroIntegracaoGmail(
        400,
        'OAUTH_CODE_AUSENTE',
        'Código de autorização OAuth (code) ausente.'
      );
    }

    const payloadState = validarState(state);
    const idUsuario = payloadState.uid;
    const { clientId, clientSecret, redirectUri, frontendUrl } = resolverConfigGoogle();

    if (!clientId || !clientSecret) {
      throw new ErroIntegracaoGmail(
        500,
        'GMAIL_CONFIG_AUSENTE',
        'GOOGLE_CLIENT_ID ou GOOGLE_CLIENT_SECRET não configurados no servidor.'
      );
    }

    const bodyToken = new URLSearchParams({
      code: code.trim(),
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    });

    const respToken = await fetchFn(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: bodyToken.toString(),
    });

    const dadosToken = (await respToken.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    };

    if (!respToken.ok || !dadosToken.access_token) {
      throw new ErroIntegracaoGmail(
        400,
        'GMAIL_OAUTH_TROCA_FALHOU',
        dadosToken.error_description ||
          dadosToken.error ||
          'Falha ao trocar código OAuth pelos tokens do Google.'
      );
    }

    // Busca emailAddress do perfil Gmail
    const respProfile = await fetchFn(`${GMAIL_API_BASE}/profile`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${dadosToken.access_token}` },
    });

    const dadosProfile = (await respProfile.json().catch(() => ({}))) as {
      emailAddress?: string;
    };

    if (!respProfile.ok || !dadosProfile.emailAddress) {
      throw new ErroIntegracaoGmail(
        502,
        'GMAIL_PERFIL_FALHOU',
        'Não foi possível obter o endereço de e-mail da conta Gmail conectada.'
      );
    }

    const existente = await lerCredencial(idUsuario);
    const refreshTokenClaro =
      dadosToken.refresh_token ||
      (existente?.refresh_token_enc
        ? descriptografarSegredo(existente.refresh_token_enc, idUsuario, 'gmail')
        : '');

    if (!refreshTokenClaro) {
      throw new ErroIntegracaoGmail(
        400,
        'GMAIL_REFRESH_TOKEN_AUSENTE',
        'Google não retornou refresh_token. Remova o acesso anterior e tente conectar novamente.'
      );
    }

    const agora = agoraFn();
    const expiresInSec = typeof dadosToken.expires_in === 'number' ? dadosToken.expires_in : 3600;
    const doc: CredencialGmailDoc = {
      id_usuario: idUsuario,
      provedor: 'gmail',
      tipo_credencial: 'oauth',
      access_token_enc: criptografarSegredo(dadosToken.access_token, idUsuario, 'gmail'),
      refresh_token_enc: criptografarSegredo(refreshTokenClaro, idUsuario, 'gmail'),
      token_expira_em: new Date(agora + expiresInSec * 1000).toISOString(),
      refresh_emitido_em: new Date(agora).toISOString(),
      conta_externa: dadosProfile.emailAddress,
      status: 'ativo',
      atualizado_em: new Date(agora).toISOString(),
    };

    await salvarCredencial(idUsuario, doc);

    const baseFrontend = frontendUrl.replace(/\/+$/, '');
    return {
      redirectUrl: `${baseFrontend}/settings?aba=integracoes&gmail=conectado`,
      email: dadosProfile.emailAddress,
      idUsuario,
    };
  }

  async function renovarAccessToken(
    idUsuario: string,
    credencial: CredencialGmailDoc
  ): Promise<string> {
    const { clientId, clientSecret } = resolverConfigGoogle();
    const refreshToken = descriptografarSegredo(credencial.refresh_token_enc, idUsuario, 'gmail');

    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    });

    const resp = await fetchFn(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    const dados = (await resp.json().catch(() => ({}))) as {
      access_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    };

    if (!resp.ok) {
      if (resp.status === 400 && dados.error === 'invalid_grant') {
        await salvarCredencial(idUsuario, {
          ...credencial,
          status: 'expirado',
          atualizado_em: new Date(agoraFn()).toISOString(),
        });
        throw new ErroIntegracaoGmail(
          401,
          'GMAIL_REAUTH_NECESSARIA',
          'Sua conexão com o Gmail expirou ou foi revogada. Reconecte sua conta para continuar.'
        );
      }

      throw new ErroIntegracaoGmail(
        502,
        'GMAIL_REFRESH_FALHOU',
        dados.error_description || dados.error || 'Falha ao renovar token de acesso do Gmail.'
      );
    }

    if (!dados.access_token) {
      throw new ErroIntegracaoGmail(
        502,
        'GMAIL_REFRESH_FALHOU',
        'Resposta de renovação do Google sem access_token.'
      );
    }

    const agora = agoraFn();
    const expiresInSec = typeof dados.expires_in === 'number' ? dados.expires_in : 3600;
    await salvarCredencial(idUsuario, {
      ...credencial,
      access_token_enc: criptografarSegredo(dados.access_token, idUsuario, 'gmail'),
      token_expira_em: new Date(agora + expiresInSec * 1000).toISOString(),
      status: 'ativo',
      atualizado_em: new Date(agora).toISOString(),
    });

    return dados.access_token;
  }

  async function obterAccessTokenGmailValido(idUsuario: string): Promise<string> {
    const credencial = await lerCredencial(idUsuario);
    if (!credencial) {
      throw new ErroIntegracaoGmail(
        401,
        'GMAIL_NAO_CONECTADO',
        'Conta Gmail não conectada. Conecte sua conta em Configurações → Integrações.'
      );
    }

    if (credencial.status === 'expirado') {
      throw new ErroIntegracaoGmail(
        401,
        'GMAIL_REAUTH_NECESSARIA',
        'Sua conexão com o Gmail expirou. Reconecte sua conta em Configurações → Integrações.'
      );
    }

    const expiraMs = Date.parse(credencial.token_expira_em);
    const precisaRenovar = !Number.isFinite(expiraMs) || expiraMs - agoraFn() <= MARGEM_RENOVACAO_MS;

    if (!precisaRenovar) {
      return descriptografarSegredo(credencial.access_token_enc, idUsuario, 'gmail');
    }

    // Lock em memória por usuarioId para evitar race condition em requests simultâneos
    const emAndamento = locksRenovacao.get(idUsuario);
    if (emAndamento) {
      return emAndamento;
    }

    const promessaRenovacao = renovarAccessToken(idUsuario, credencial).finally(() => {
      locksRenovacao.delete(idUsuario);
    });

    locksRenovacao.set(idUsuario, promessaRenovacao);
    return promessaRenovacao;
  }

  async function desconectarGmail(idUsuario: string): Promise<{ desconectado: boolean }> {
    const credencial = await lerCredencial(idUsuario);
    if (credencial) {
      try {
        const refreshToken = descriptografarSegredo(
          credencial.refresh_token_enc,
          idUsuario,
          'gmail'
        );
        await fetchFn(`${GOOGLE_REVOKE_URL}?token=${encodeURIComponent(refreshToken)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        });
      } catch {
        // Best-effort: remove credencial local mesmo se revogação remota falhar
      }
      await removerCredencial(idUsuario);
    }
    return { desconectado: true };
  }

  async function chamarGmailApi<T>(
    idUsuario: string,
    caminho: string,
    init: RequestInit = {}
  ): Promise<T> {
    const token = await obterAccessTokenGmailValido(idUsuario);
    const url = `${GMAIL_API_BASE}${caminho}`;
    const resp = await fetchFn(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.headers || {}),
      },
    });

    if (resp.status === 401) {
      throw new ErroIntegracaoGmail(
        401,
        'GMAIL_REAUTH_NECESSARIA',
        'Token Gmail rejeitado pelo Google. Reconecte sua conta.'
      );
    }

    if (!resp.ok) {
      const textoErro = await resp.text().catch(() => '');
      throw new ErroIntegracaoGmail(
        resp.status >= 400 && resp.status < 500 ? resp.status : 502,
        'GMAIL_API_ERRO',
        `Erro na Gmail API (${resp.status}): ${textoErro || resp.statusText}`
      );
    }

    return (await resp.json()) as T;
  }

  async function listarThreadsGmail(
    idUsuario: string,
    filtros: FiltrosThreadsGmail = {}
  ): Promise<{ threads: ResumoThreadGmail[]; next_page_token: string | null }> {
    const partesQuery: string[] = [];

    let emailFiltro = filtros.email_cliente?.trim() || '';
    if (!emailFiltro && filtros.cliente_id) {
      emailFiltro = (await buscarEmailCliente(idUsuario, filtros.cliente_id)) ?? '';
    }

    if (emailFiltro) {
      partesQuery.push(`(from:${emailFiltro} OR to:${emailFiltro} OR cc:${emailFiltro})`);
    }

    if (filtros.apenas_nao_lidas) {
      partesQuery.push('is:unread');
    }

    if (filtros.q && filtros.q.trim()) {
      partesQuery.push(filtros.q.trim());
    }

    const limite = Math.min(Math.max(filtros.limite ?? 20, 1), 50);
    const params = new URLSearchParams({ maxResults: String(limite) });
    if (partesQuery.length > 0) {
      params.set('q', partesQuery.join(' '));
    }
    if (filtros.page_token) {
      params.set('pageToken', filtros.page_token);
    }

    const lista = await chamarGmailApi<{
      threads?: Array<{ id: string; snippet?: string }>;
      nextPageToken?: string;
    }>(idUsuario, `/threads?${params.toString()}`);

    const threadsBrutas = lista.threads ?? [];
    const resumos: ResumoThreadGmail[] = await Promise.all(
      threadsBrutas.map(async (item) => {
        const detalhe = await chamarGmailApi<GmailApiThread>(
          idUsuario,
          `/threads/${encodeURIComponent(item.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Date`
        );
        const mensagens = detalhe.messages ?? [];
        const ultima = mensagens[mensagens.length - 1];
        const headers = ultima?.payload?.headers;

        return {
          id: detalhe.id || item.id,
          snippet: ultima?.snippet ?? detalhe.snippet ?? item.snippet ?? '',
          assunto: obterHeaderMime(headers, 'Subject') || '(Sem assunto)',
          de: obterHeaderMime(headers, 'From'),
          para: obterHeaderMime(headers, 'To'),
          data: obterHeaderMime(headers, 'Date'),
          nao_lida: mensagens.some((m) => m.labelIds?.includes('UNREAD')),
          tem_anexo: mensagens.some((m) => partePossuiAnexo(m.payload)),
          qtd_mensagens: mensagens.length,
        };
      })
    );

    return {
      threads: resumos,
      next_page_token: lista.nextPageToken ?? null,
    };
  }

  async function obterThreadGmail(
    idUsuario: string,
    threadId: string
  ): Promise<DetalheThreadGmail> {
    const detalhe = await chamarGmailApi<GmailApiThread>(
      idUsuario,
      `/threads/${encodeURIComponent(threadId)}?format=full`
    );

    const mensagens: MensagemThreadGmail[] = (detalhe.messages ?? []).map((msg) => {
      const headers = msg.payload?.headers;
      const conteudo = decodificarArvoreMime(msg.payload);
      return {
        id: msg.id,
        thread_id: msg.threadId || detalhe.id,
        assunto: obterHeaderMime(headers, 'Subject') || '(Sem assunto)',
        de: obterHeaderMime(headers, 'From'),
        para: obterHeaderMime(headers, 'To'),
        cc: obterHeaderMime(headers, 'Cc'),
        data: obterHeaderMime(headers, 'Date'),
        message_id: obterHeaderMime(headers, 'Message-ID'),
        in_reply_to: obterHeaderMime(headers, 'In-Reply-To'),
        references: obterHeaderMime(headers, 'References'),
        snippet: msg.snippet ?? '',
        corpo_html: conteudo.html,
        corpo_texto: conteudo.texto,
        nao_lida: Boolean(msg.labelIds?.includes('UNREAD')),
        anexos: conteudo.anexos,
      };
    });

    return {
      id: detalhe.id,
      assunto: mensagens[0]?.assunto || '(Sem assunto)',
      nao_lida: mensagens.some((m) => m.nao_lida),
      mensagens,
    };
  }

  async function baixarAnexoGmail(
    idUsuario: string,
    messageId: string,
    attachmentId: string,
    opcoes?: { filename?: string; mimeType?: string }
  ): Promise<{ buffer: Buffer; filename: string; mimeType: string; size: number }> {
    const dados = await chamarGmailApi<{ data?: string; size?: number }>(
      idUsuario,
      `/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`
    );

    if (!dados.data) {
      throw new ErroIntegracaoGmail(404, 'ANEXO_NAO_ENCONTRADO', 'Anexo não encontrado no Gmail.');
    }

    const buffer = decodificarBase64UrlParaBuffer(dados.data);
    return {
      buffer,
      filename: opcoes?.filename || 'anexo.bin',
      mimeType: opcoes?.mimeType || 'application/octet-stream',
      size: dados.size ?? buffer.length,
    };
  }

  async function enviarEmailGmail(
    idUsuario: string,
    dados: DadosEnvioEmailGmail
  ): Promise<{ id: string; thread_id: string; anexos_enviados: string[] }> {
    const paraStr = Array.isArray(dados.para) ? dados.para.join(', ').trim() : (dados.para || '').trim();
    if (!paraStr) {
      throw new ErroIntegracaoGmail(400, 'PAYLOAD_INVALIDO', 'Destinatário (para) é obrigatório.');
    }
    if (!dados.assunto || !dados.assunto.trim()) {
      throw new ErroIntegracaoGmail(400, 'PAYLOAD_INVALIDO', 'Assunto é obrigatório.');
    }

    const credencial = await lerCredencial(idUsuario);
    const anexos: AnexoParaEnvio[] = [...(dados.anexos ?? [])];

    if (dados.contrato_id) {
      const pdfContrato = await obterAnexoPdfContrato(idUsuario, dados.contrato_id);
      if (pdfContrato) {
        anexos.push(pdfContrato);
      }
    }

    const raw = montarMensagemRawGmail({
      de: credencial?.conta_externa,
      para: dados.para,
      cc: dados.cc,
      bcc: dados.bcc,
      assunto: dados.assunto,
      corpoHtml: dados.corpo_html || '',
      anexos,
    });

    const enviado = await chamarGmailApi<{ id: string; threadId: string }>(
      idUsuario,
      '/messages/send',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw }),
      }
    );

    if (enviado.threadId) {
      await salvarVinculoThread(idUsuario, enviado.threadId, {
        gmail_message_id: enviado.id,
        projeto_id: dados.projeto_id,
        cliente_id: dados.cliente_id,
        contrato_id: dados.contrato_id,
        assunto: dados.assunto,
        para: paraStr,
      });
    }

    await registrarAuditoria(idUsuario, 'ENVIO_EMAIL', {
      gmail_message_id: enviado.id,
      gmail_thread_id: enviado.threadId,
      projeto_id: dados.projeto_id ?? null,
      cliente_id: dados.cliente_id ?? null,
      contrato_id: dados.contrato_id ?? null,
      qtd_anexos: anexos.length,
    });

    return {
      id: enviado.id,
      thread_id: enviado.threadId,
      anexos_enviados: anexos.map((a) => a.filename),
    };
  }

  async function responderThreadGmail(
    idUsuario: string,
    threadId: string,
    dados: DadosRespostaThreadGmail
  ): Promise<{ id: string; thread_id: string; assunto: string }> {
    const thread = await obterThreadGmail(idUsuario, threadId);
    const ultimaMensagem = thread.mensagens[thread.mensagens.length - 1];
    if (!ultimaMensagem) {
      throw new ErroIntegracaoGmail(404, 'THREAD_NAO_ENCONTRADA', 'Thread não possui mensagens.');
    }

    const credencial = await lerCredencial(idUsuario);
    const destinatario = dados.para || ultimaMensagem.de || ultimaMensagem.para;
    const assuntoResposta = normalizarAssuntoResposta(ultimaMensagem.assunto);
    const inReplyTo = ultimaMensagem.message_id || undefined;
    const references =
      montarHeaderReferences(ultimaMensagem.references, ultimaMensagem.message_id) || undefined;

    const anexos: AnexoParaEnvio[] = [...(dados.anexos ?? [])];
    if (dados.contrato_id) {
      const pdfContrato = await obterAnexoPdfContrato(idUsuario, dados.contrato_id);
      if (pdfContrato) {
        anexos.push(pdfContrato);
      }
    }

    const raw = montarMensagemRawGmail({
      de: credencial?.conta_externa,
      para: destinatario,
      cc: dados.cc,
      bcc: dados.bcc,
      assunto: assuntoResposta,
      corpoHtml: dados.corpo_html || '',
      inReplyTo,
      references,
      anexos,
    });

    const enviado = await chamarGmailApi<{ id: string; threadId: string }>(
      idUsuario,
      '/messages/send',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw, threadId }),
      }
    );

    await salvarVinculoThread(idUsuario, enviado.threadId || threadId, {
      gmail_message_id: enviado.id,
      projeto_id: dados.projeto_id,
      cliente_id: dados.cliente_id,
      contrato_id: dados.contrato_id,
      assunto: assuntoResposta,
      para: Array.isArray(destinatario) ? destinatario.join(', ') : destinatario,
    });

    await registrarAuditoria(idUsuario, 'ENVIO_EMAIL', {
      tipo: 'resposta_thread',
      gmail_message_id: enviado.id,
      gmail_thread_id: enviado.threadId || threadId,
      projeto_id: dados.projeto_id ?? null,
      cliente_id: dados.cliente_id ?? null,
      contrato_id: dados.contrato_id ?? null,
      qtd_anexos: anexos.length,
    });

    return {
      id: enviado.id,
      thread_id: enviado.threadId || threadId,
      assunto: assuntoResposta,
    };
  }

  async function alterarLeituraThreadGmail(
    idUsuario: string,
    threadId: string,
    lida: boolean
  ): Promise<{ thread_id: string; lida: boolean }> {
    const body = lida ? { removeLabelIds: ['UNREAD'] } : { addLabelIds: ['UNREAD'] };
    await chamarGmailApi<Record<string, unknown>>(
      idUsuario,
      `/threads/${encodeURIComponent(threadId)}/modify`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );

    return { thread_id: threadId, lida };
  }

  return {
    gerarUrlAuthGmail,
    processarCallbackGmail,
    obterAccessTokenGmailValido,
    desconectarGmail,
    listarThreadsGmail,
    obterThreadGmail,
    baixarAnexoGmail,
    enviarEmailGmail,
    responderThreadGmail,
    alterarLeituraThreadGmail,
    // Helpers de teste (modo memória)
    _memoria: {
      integracoes: memIntegracoes,
      clientes: memClientes,
      contratos: memContratos,
      vinculos: memVinculos,
      logs: memLogs,
    },
  };
}

export type ServicoGmail = ReturnType<typeof criarServicoGmail>;
export const servicoGmailPadrao = criarServicoGmail();
