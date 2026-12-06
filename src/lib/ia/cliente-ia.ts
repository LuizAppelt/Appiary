/**
 * Cliente HTTP autenticado para os endpoints `/api/ia/*` da `api_sgdi/`.
 *
 * Responsabilidades:
 * - Injetar automaticamente o Firebase ID Token (`Authorization: Bearer <token>`)
 * - Gerenciar cancelamento (`AbortController` + `signal` externo + timeout)
 * - Normalizar erros estruturados em `ErroApiIa`
 * - Consumir streaming SSE (`?stream=true`) em `lerStreamContrato` com fallback automático para JSON
 */

import { auth } from '@/integracoes/firebase/cliente';
import {
  ROTAS_API_IA,
  type CallbacksStreamContrato,
  type CodigoErroIa,
  type EntradaGerarContrato,
  type EnvelopeErroApiIa,
  type SaidaGerarContrato,
  type UsoTokensIa,
} from './tipos-ia';

const URL_BASE_PADRAO = 'http://localhost:3001';
const TIMEOUT_PADRAO_MS = 60_000;

export interface OpcoesChamadaIa {
  signal?: AbortSignal;
  timeoutMs?: number;
  obterToken?: () => Promise<string | null>;
}

export class ErroApiIa extends Error {
  readonly status: number;
  readonly codigoErro: CodigoErroIa;
  readonly retryAfterSegundos?: number;
  readonly detalhes?: unknown;
  readonly cancelado: boolean;

  constructor(params: {
    mensagem: string;
    status?: number;
    codigoErro?: CodigoErroIa;
    retryAfterSegundos?: number;
    detalhes?: unknown;
    cancelado?: boolean;
  }) {
    super(params.mensagem);
    this.name = 'ErroApiIa';
    this.status = params.status ?? 500;
    this.codigoErro = params.codigoErro ?? 'ERRO_DESCONHECIDO';
    this.retryAfterSegundos = params.retryAfterSegundos;
    this.detalhes = params.detalhes;
    this.cancelado = Boolean(params.cancelado);
  }
}

export function obterBaseUrlApiIa(): string {
  const envUrl = (import.meta.env.VITE_API_SGDI_URL ?? '').trim();
  const base = envUrl.length > 0 ? envUrl : URL_BASE_PADRAO;
  return base.replace(/\/+$/, '');
}

/**
 * Obtém o Firebase ID Token do usuário autenticado atual.
 */
export async function obterIdToken(
  forcarAtualizacao = false
): Promise<string | null> {
  const usuarioAtual = auth?.currentUser;
  if (!usuarioAtual) return null;
  try {
    return await usuarioAtual.getIdToken(forcarAtualizacao);
  } catch (err) {
    console.warn('Aviso ao obter Firebase ID Token para chamada de IA:', err);
    return null;
  }
}

function normalizarCodigoErro(
  codigoBruto: unknown,
  status: number
): CodigoErroIa {
  const conhecidos: CodigoErroIa[] = [
    'PAYLOAD_INVALIDO',
    'NAO_AUTORIZADO',
    'IA_RESPOSTA_BLOQUEADA',
    'IA_SCHEMA_INVALIDO',
    'LIMITE_REQUISICOES_EXCEDIDO',
    'GEMINI_QUOTA_EXCEDIDA',
    'GEMINI_INDISPONIVEL',
    'GEMINI_TIMEOUT',
    'REDE_INDISPONIVEL',
    'REQUISICAO_CANCELADA',
    'ERRO_DESCONHECIDO',
  ];

  if (typeof codigoBruto === 'string') {
    const upper = codigoBruto.trim().toUpperCase() as CodigoErroIa;
    if (conhecidos.includes(upper)) return upper;
  }

  if (status === 400) return 'PAYLOAD_INVALIDO';
  if (status === 401 || status === 403) return 'NAO_AUTORIZADO';
  if (status === 422) return 'IA_SCHEMA_INVALIDO';
  if (status === 429) return 'LIMITE_REQUISICOES_EXCEDIDO';
  if (status === 502 || status === 503) return 'GEMINI_INDISPONIVEL';
  if (status === 504) return 'GEMINI_TIMEOUT';
  return 'ERRO_DESCONHECIDO';
}

function mensagemPadraoPorCodigo(
  codigo: CodigoErroIa,
  retryAfterSegundos?: number
): string {
  switch (codigo) {
    case 'NAO_AUTORIZADO':
      return 'Sessão expirada ou não autenticada. Faça login novamente para usar a IA.';
    case 'PAYLOAD_INVALIDO':
      return 'Os dados enviados para a IA estão incompletos ou inválidos.';
    case 'IA_RESPOSTA_BLOQUEADA':
      return 'A resposta da IA foi bloqueada pelas políticas de segurança. Tente reformular o contexto.';
    case 'IA_SCHEMA_INVALIDO':
      return 'A IA retornou um formato inesperado. Tente gerar novamente.';
    case 'LIMITE_REQUISICOES_EXCEDIDO':
    case 'GEMINI_QUOTA_EXCEDIDA':
      return retryAfterSegundos
        ? `Limite de requisições de IA atingido. Tente novamente em ${retryAfterSegundos}s.`
        : 'Limite de requisições de IA atingido. Aguarde alguns instantes e tente novamente.';
    case 'GEMINI_INDISPONIVEL':
      return 'O serviço de IA está temporariamente indisponível. Tente novamente em instantes.';
    case 'GEMINI_TIMEOUT':
      return 'A IA demorou mais do que o esperado para responder. Tente novamente.';
    case 'REQUISICAO_CANCELADA':
      return 'Geração cancelada pelo usuário.';
    case 'REDE_INDISPONIVEL':
      return 'Não foi possível conectar ao servidor da API. Verifique se a api_sgdi está em execução.';
    default:
      return 'Ocorreu um erro inesperado ao comunicar com o serviço de IA.';
  }
}

function parseRetryAfter(headerValor: string | null): number | undefined {
  if (!headerValor) return undefined;
  const segundos = Number(headerValor.trim());
  if (Number.isFinite(segundos) && segundos > 0) {
    return Math.ceil(segundos);
  }
  const dataMs = Date.parse(headerValor);
  if (Number.isFinite(dataMs)) {
    const diff = Math.ceil((dataMs - Date.now()) / 1000);
    return diff > 0 ? diff : undefined;
  }
  return undefined;
}

function criarControladorCombinado(
  signalExterno?: AbortSignal,
  timeoutMs: number = TIMEOUT_PADRAO_MS
): {
  controller: AbortController;
  limpar: () => void;
  foiTimeout: () => boolean;
} {
  const controller = new AbortController();
  let expirouPorTimeout = false;

  const aoAbortarExterno = () => {
    controller.abort(signalExterno?.reason ?? new DOMException('Abortado', 'AbortError'));
  };

  if (signalExterno) {
    if (signalExterno.aborted) {
      aoAbortarExterno();
    } else {
      signalExterno.addEventListener('abort', aoAbortarExterno, { once: true });
    }
  }

  const timer =
    timeoutMs > 0
      ? setTimeout(() => {
          expirouPorTimeout = true;
          controller.abort(new Error('GEMINI_TIMEOUT'));
        }, timeoutMs)
      : null;

  return {
    controller,
    foiTimeout: () => expirouPorTimeout,
    limpar: () => {
      if (timer !== null) clearTimeout(timer);
      if (signalExterno) {
        signalExterno.removeEventListener('abort', aoAbortarExterno);
      }
    },
  };
}

function montarUrl(rota: string): string {
  const base = obterBaseUrlApiIa();
  const caminho = rota.startsWith('/') ? rota : `/${rota}`;
  return `${base}${caminho}`;
}

async function construirErroDeResposta(res: Response): Promise<ErroApiIa> {
  const retryAfterSegundos = parseRetryAfter(res.headers.get('Retry-After'));
  let corpo: EnvelopeErroApiIa | null = null;
  try {
    corpo = (await res.json()) as EnvelopeErroApiIa;
  } catch {
    corpo = null;
  }

  const codigoErro = normalizarCodigoErro(corpo?.codigo_erro, res.status);
  const mensagem =
    (typeof corpo?.mensagem === 'string' && corpo.mensagem.trim()) ||
    (typeof corpo?.erro === 'string' && corpo.erro.trim()) ||
    mensagemPadraoPorCodigo(codigoErro, retryAfterSegundos);

  return new ErroApiIa({
    mensagem,
    status: res.status,
    codigoErro,
    retryAfterSegundos,
    detalhes: corpo?.detalhes,
  });
}

function extrairUsageEnvelope(
  obj: Record<string, unknown>
): UsoTokensIa | undefined {
  const metadados =
    obj.metadados_ia && typeof obj.metadados_ia === 'object'
      ? (obj.metadados_ia as Record<string, unknown>)
      : null;

  const usageBruto =
    (metadados?.usage && typeof metadados.usage === 'object'
      ? (metadados.usage as UsoTokensIa)
      : undefined) ??
    (obj.usage && typeof obj.usage === 'object'
      ? (obj.usage as UsoTokensIa)
      : undefined) ??
    (obj.uso && typeof obj.uso === 'object'
      ? (obj.uso as UsoTokensIa)
      : undefined);

  const modelo =
    (metadados && typeof metadados.modelo === 'string'
      ? metadados.modelo
      : undefined) ?? usageBruto?.modelo;
  const geradoEm =
    (metadados && typeof metadados.gerado_em === 'string'
      ? metadados.gerado_em
      : undefined) ?? usageBruto?.gerado_em;

  if (!usageBruto && !modelo && !geradoEm) return undefined;

  return {
    ...(usageBruto ?? {}),
    ...(modelo ? { modelo } : {}),
    ...(geradoEm ? { gerado_em: geradoEm } : {}),
  };
}

function desembrulharRespostaJson<TSaida>(json: unknown): TSaida {
  if (json && typeof json === 'object') {
    const obj = json as Record<string, unknown>;
    if ('sucesso' in obj && obj.sucesso === true && 'dados' in obj) {
      const dados = obj.dados;
      const usage = extrairUsageEnvelope(obj);
      if (
        usage &&
        dados &&
        typeof dados === 'object' &&
        !Array.isArray(dados)
      ) {
        const dadosObj = dados as Record<string, unknown>;
        const usageAtual =
          dadosObj.usage && typeof dadosObj.usage === 'object'
            ? (dadosObj.usage as UsoTokensIa)
            : undefined;
        return {
          ...dadosObj,
          usage: { ...(usageAtual ?? {}), ...usage },
        } as TSaida;
      }
      return dados as TSaida;
    }
  }
  return json as TSaida;
}

/**
 * Executa chamada POST autenticada para qualquer rota `/api/ia/*` retornando JSON tipado.
 */
export async function chamarApiIa<TEntrada, TSaida>(
  rota: string,
  payload: TEntrada,
  opcoes?: OpcoesChamadaIa
): Promise<TSaida> {
  const token = opcoes?.obterToken
    ? await opcoes.obterToken()
    : await obterIdToken();

  if (!token) {
    throw new ErroApiIa({
      mensagem: mensagemPadraoPorCodigo('NAO_AUTORIZADO'),
      status: 401,
      codigoErro: 'NAO_AUTORIZADO',
    });
  }

  const { controller, limpar, foiTimeout } = criarControladorCombinado(
    opcoes?.signal,
    opcoes?.timeoutMs ?? TIMEOUT_PADRAO_MS
  );

  try {
    const res = await fetch(montarUrl(rota), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw await construirErroDeResposta(res);
    }

    const json: unknown = await res.json();
    return desembrulharRespostaJson<TSaida>(json);
  } catch (err) {
    if (err instanceof ErroApiIa) {
      throw err;
    }

    if (foiTimeout()) {
      throw new ErroApiIa({
        mensagem: mensagemPadraoPorCodigo('GEMINI_TIMEOUT'),
        status: 504,
        codigoErro: 'GEMINI_TIMEOUT',
      });
    }

    if (
      (err instanceof DOMException && err.name === 'AbortError') ||
      (err instanceof Error && err.name === 'AbortError') ||
      opcoes?.signal?.aborted
    ) {
      throw new ErroApiIa({
        mensagem: mensagemPadraoPorCodigo('REQUISICAO_CANCELADA'),
        status: 499,
        codigoErro: 'REQUISICAO_CANCELADA',
        cancelado: true,
      });
    }

    throw new ErroApiIa({
      mensagem:
        err instanceof Error && err.message
          ? `Falha de comunicação com a API de IA: ${err.message}`
          : mensagemPadraoPorCodigo('REDE_INDISPONIVEL'),
      status: 0,
      codigoErro: 'REDE_INDISPONIVEL',
      detalhes: err,
    });
  } finally {
    limpar();
  }
}

interface EventoSseBruto {
  evento: string;
  dado: string;
}

function extrairEventosSse(buffer: string): {
  eventos: EventoSseBruto[];
  restante: string;
} {
  const normalizado = buffer.replace(/\r\n/g, '\n');
  const blocos = normalizado.split('\n\n');
  const restante = blocos.pop() ?? '';
  const eventos: EventoSseBruto[] = [];

  for (const bloco of blocos) {
    if (!bloco.trim()) continue;
    let evento = 'message';
    const linhasDados: string[] = [];

    for (const linha of bloco.split('\n')) {
      if (linha.startsWith(':')) continue;
      if (linha.startsWith('event:')) {
        evento = linha.slice('event:'.length).trim();
      } else if (linha.startsWith('data:')) {
        linhasDados.push(linha.slice('data:'.length).trimStart());
      }
    }

    if (linhasDados.length > 0) {
      eventos.push({ evento, dado: linhasDados.join('\n') });
    }
  }

  return { eventos, restante };
}

/**
 * Consome `POST /api/ia/contrato/gerar?stream=true` via SSE (`text/event-stream`),
 * com fallback automático para modo JSON caso o servidor ou proxy bloqueie SSE.
 */
export async function lerStreamContrato(
  payload: EntradaGerarContrato,
  callbacks: CallbacksStreamContrato = {},
  opcoes?: OpcoesChamadaIa
): Promise<SaidaGerarContrato> {
  const token = opcoes?.obterToken
    ? await opcoes.obterToken()
    : await obterIdToken();

  if (!token) {
    const erroAuth = new ErroApiIa({
      mensagem: mensagemPadraoPorCodigo('NAO_AUTORIZADO'),
      status: 401,
      codigoErro: 'NAO_AUTORIZADO',
    });
    callbacks.onErro?.({
      codigo_erro: erroAuth.codigoErro,
      mensagem: erroAuth.message,
      status: erroAuth.status,
    });
    throw erroAuth;
  }

  const executarFallbackJson = async (): Promise<SaidaGerarContrato> => {
    callbacks.onStatus?.(
      'Conectando em modo padrão para finalizar a geração do contrato...',
      'fallback_json'
    );
    const resultado = await chamarApiIa<
      EntradaGerarContrato,
      SaidaGerarContrato
    >(ROTAS_API_IA.CONTRATO_GERAR, payload, opcoes);
    callbacks.onConcluido?.(resultado, resultado.usage);
    return resultado;
  };

  const { controller, limpar, foiTimeout } = criarControladorCombinado(
    opcoes?.signal,
    opcoes?.timeoutMs ?? 90_000
  );

  let resultadoConcluido: SaidaGerarContrato | null = null;
  let recebeuErroExplicito = false;

  try {
    const res = await fetch(
      montarUrl(`${ROTAS_API_IA.CONTRATO_GERAR}?stream=true`),
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream, application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      const erroHttp = await construirErroDeResposta(res);
      // Se um proxy rejeitar SSE com 406/415/501, faz fallback automático para JSON
      if (res.status === 406 || res.status === 415 || res.status === 501) {
        limpar();
        return await executarFallbackJson();
      }
      callbacks.onErro?.({
        codigo_erro: erroHttp.codigoErro,
        mensagem: erroHttp.message,
        status: erroHttp.status,
      });
      throw erroHttp;
    }

    const contentType = (res.headers.get('Content-Type') ?? '').toLowerCase();

    // Se o backend ou proxy retornou JSON direto, trata sem erro
    if (contentType.includes('application/json')) {
      const json: unknown = await res.json();
      const resultado = desembrulharRespostaJson<SaidaGerarContrato>(json);
      callbacks.onConcluido?.(resultado, resultado.usage);
      return resultado;
    }

    if (!contentType.includes('text/event-stream') || !res.body) {
      limpar();
      return await executarFallbackJson();
    }

    const leitor = res.body.getReader();
    const decodificador = new TextDecoder('utf-8');
    let buffer = '';

    for (;;) {
      const { value, done } = await leitor.read();
      if (done) break;

      buffer += decodificador.decode(value, { stream: true });
      const { eventos, restante } = extrairEventosSse(buffer);
      buffer = restante;

      for (const item of eventos) {
        let parsed: Record<string, unknown> | null = null;
        try {
          parsed = JSON.parse(item.dado) as Record<string, unknown>;
        } catch {
          parsed = null;
        }

        if (item.evento === 'status') {
          const msg =
            (parsed && typeof parsed.mensagem === 'string'
              ? parsed.mensagem
              : item.dado) || 'Gerando minuta contratual...';
          const etapa =
            parsed && typeof parsed.etapa === 'string'
              ? parsed.etapa
              : undefined;
          callbacks.onStatus?.(msg, etapa);
        } else if (item.evento === 'delta') {
          const texto =
            parsed && typeof parsed.texto === 'string'
              ? parsed.texto
              : item.dado;
          if (texto) {
            callbacks.onDelta?.(texto);
          }
        } else if (item.evento === 'concluido') {
          if (parsed) {
            const dados = desembrulharRespostaJson<SaidaGerarContrato>(parsed);
            const usage = extrairUsageEnvelope(parsed) ?? dados.usage;
            resultadoConcluido = usage ? { ...dados, usage } : dados;
            callbacks.onConcluido?.(resultadoConcluido, usage);
          }
        } else if (item.evento === 'erro') {
          recebeuErroExplicito = true;
          const status =
            parsed && typeof parsed.codigo_status === 'number'
              ? parsed.codigo_status
              : 500;
          const codigoErro = normalizarCodigoErro(parsed?.codigo_erro, status);
          const mensagem =
            (parsed && typeof parsed.mensagem === 'string'
              ? parsed.mensagem
              : undefined) || mensagemPadraoPorCodigo(codigoErro);

          callbacks.onErro?.({ codigo_erro: codigoErro, mensagem, status });
          throw new ErroApiIa({ mensagem, status, codigoErro });
        }
      }
    }

    if (resultadoConcluido) {
      return resultadoConcluido;
    }

    // Stream fechou sem evento 'concluido' (ex.: proxy cortou SSE) -> fallback JSON
    limpar();
    return await executarFallbackJson();
  } catch (err) {
    if (recebeuErroExplicito || err instanceof ErroApiIa) {
      throw err;
    }

    if (foiTimeout()) {
      const erroTimeout = new ErroApiIa({
        mensagem: mensagemPadraoPorCodigo('GEMINI_TIMEOUT'),
        status: 504,
        codigoErro: 'GEMINI_TIMEOUT',
      });
      callbacks.onErro?.({
        codigo_erro: erroTimeout.codigoErro,
        mensagem: erroTimeout.message,
        status: erroTimeout.status,
      });
      throw erroTimeout;
    }

    if (
      (err instanceof DOMException && err.name === 'AbortError') ||
      (err instanceof Error && err.name === 'AbortError') ||
      opcoes?.signal?.aborted
    ) {
      const erroCancelado = new ErroApiIa({
        mensagem: mensagemPadraoPorCodigo('REQUISICAO_CANCELADA'),
        status: 499,
        codigoErro: 'REQUISICAO_CANCELADA',
        cancelado: true,
      });
      callbacks.onErro?.({
        codigo_erro: erroCancelado.codigoErro,
        mensagem: erroCancelado.message,
        status: erroCancelado.status,
      });
      throw erroCancelado;
    }

    // Fallback automático para modo JSON se o stream quebrar por rede/proxy
    limpar();
    try {
      return await executarFallbackJson();
    } catch (erroFallback) {
      if (erroFallback instanceof ErroApiIa) {
        callbacks.onErro?.({
          codigo_erro: erroFallback.codigoErro,
          mensagem: erroFallback.message,
          status: erroFallback.status,
        });
        throw erroFallback;
      }
      const erroFinal = new ErroApiIa({
        mensagem: mensagemPadraoPorCodigo('REDE_INDISPONIVEL'),
        status: 0,
        codigoErro: 'REDE_INDISPONIVEL',
        detalhes: erroFallback,
      });
      callbacks.onErro?.({
        codigo_erro: erroFinal.codigoErro,
        mensagem: erroFinal.message,
        status: erroFinal.status,
      });
      throw erroFinal;
    }
  } finally {
    limpar();
  }
}
