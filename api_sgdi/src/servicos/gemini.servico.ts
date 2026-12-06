import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { z } from 'zod';
import { config } from '../config/env.js';
import { obterFirestoreAdmin } from './firebase.servico.js';

export type CodigoErroIa =
  | 'PAYLOAD_INVALIDO'
  | 'IA_RESPOSTA_BLOQUEADA'
  | 'IA_SCHEMA_INVALIDO'
  | 'GEMINI_QUOTA_EXCEDIDA'
  | 'GEMINI_INDISPONIVEL'
  | 'GEMINI_TIMEOUT';

export type NivelPensamentoGemini = 'minimal' | 'low' | 'medium' | 'high';

export class ErroIa extends Error {
  public readonly codigoErro: CodigoErroIa;
  public readonly statusHttp: number;
  public readonly detalhes?: unknown;

  constructor(
    codigoErro: CodigoErroIa,
    statusHttp: number,
    mensagem: string,
    detalhes?: unknown
  ) {
    super(mensagem);
    this.name = 'ErroIa';
    this.codigoErro = codigoErro;
    this.statusHttp = statusHttp;
    this.detalhes = detalhes;
  }
}

export interface UsoTokensIa {
  tokens_entrada: number;
  tokens_saida: number;
  tokens_total: number;
}

export interface RespostaBrutaGemini {
  text?: string;
  candidates?: Array<{
    finishReason?: string;
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  promptFeedback?: {
    blockReason?: string;
  };
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
}

export interface ClienteGeminiInjetavel {
  models: {
    generateContent: (params: Record<string, unknown>) => Promise<RespostaBrutaGemini>;
    generateContentStream: (
      params: Record<string, unknown>
    ) => Promise<AsyncIterable<RespostaBrutaGemini>>;
  };
}

export interface ParametrosGeracaoJson<T> {
  modelo: string;
  systemInstruction: string;
  promptUsuario: string;
  jsonSchema: Record<string, unknown>;
  schemaSaida: z.ZodType<T>;
  temperature: number;
  thinkingLevel: NivelPensamentoGemini;
  maxOutputTokens: number;
  signal?: AbortSignal;
}

export interface ResultadoGeracaoJson<T> {
  dados: T;
  usage: UsoTokensIa;
  modelo: string;
  duracaoMs: number;
}

export interface TelemetriaIaPayload {
  idUsuario?: string;
  acao: string;
  endpoint: string;
  modelo: string;
  usage?: UsoTokensIa;
  duracaoMs: number;
  sucesso: boolean;
  codigoErro?: CodigoErroIa;
}

export interface OpcoesServicoGemini {
  atrasosRetryMs?: number[];
  timeoutMs?: number;
}

const FINISH_REASONS_BLOQUEIO = new Set([
  'SAFETY',
  'RECITATION',
  'PROHIBITED_CONTENT',
  'BLOCKLIST',
  'SPII',
  'IMAGE_SAFETY',
]);

const MAPA_THINKING_LEVEL: Record<NivelPensamentoGemini, ThinkingLevel> = {
  minimal: ThinkingLevel.MINIMAL,
  low: ThinkingLevel.LOW,
  medium: ThinkingLevel.MEDIUM,
  high: ThinkingLevel.HIGH,
};

function extrairStatusHttpErro(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const obj = err as Record<string, unknown>;
  if (typeof obj.status === 'number') return obj.status;
  if (typeof obj.statusCode === 'number') return obj.statusCode;
  if (obj.error && typeof obj.error === 'object') {
    const nested = obj.error as Record<string, unknown>;
    if (typeof nested.code === 'number') return nested.code;
  }
  return undefined;
}

function extrairCodigoErroRede(err: unknown): string | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const obj = err as Record<string, unknown>;
  if (typeof obj.code === 'string') return obj.code;
  if (obj.cause && typeof obj.cause === 'object') {
    const cause = obj.cause as Record<string, unknown>;
    if (typeof cause.code === 'string') return cause.code;
  }
  return undefined;
}

function ehErroTimeout(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const obj = err as { name?: string; code?: string; message?: string };
  const nome = obj.name ?? '';
  const codigo = extrairCodigoErroRede(err) ?? '';
  const mensagem = (obj.message ?? '').toLowerCase();

  return (
    nome === 'TimeoutError' ||
    nome === 'AbortError' ||
    codigo === 'ETIMEDOUT' ||
    codigo === 'ABORT_ERR' ||
    mensagem.includes('timed out') ||
    mensagem.includes('timeout')
  );
}

function ehErroTransitorioRetentavel(err: unknown): boolean {
  const status = extrairStatusHttpErro(err);
  if (status === 429 || status === 503) {
    return true;
  }

  const codigoRede = extrairCodigoErroRede(err);
  if (codigoRede === 'ECONNRESET') {
    return true;
  }

  const mensagem = err instanceof Error ? err.message : '';
  return /\b(429|503|ECONNRESET)\b/i.test(mensagem);
}

function mapearErroGemini(err: unknown): ErroIa {
  if (err instanceof ErroIa) {
    return err;
  }

  if (ehErroTimeout(err)) {
    return new ErroIa(
      'GEMINI_TIMEOUT',
      504,
      'A requisição para a IA excedeu o tempo limite configurado. Tente novamente em instantes.'
    );
  }

  const status = extrairStatusHttpErro(err);
  const mensagem = err instanceof Error ? err.message : '';

  if (status === 429 || /RESOURCE_EXHAUSTED|quota|429/i.test(mensagem)) {
    return new ErroIa(
      'GEMINI_QUOTA_EXCEDIDA',
      429,
      'Cota temporária da API Gemini excedida. Aguarde alguns instantes e tente novamente.'
    );
  }

  return new ErroIa(
    'GEMINI_INDISPONIVEL',
    502,
    'Serviço de inteligência artificial temporariamente indisponível. Tente novamente em instantes.'
  );
}

function aguardar(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extrairTextoResposta(resposta: RespostaBrutaGemini): string {
  if (typeof resposta.text === 'string') {
    return resposta.text;
  }

  const partes = resposta.candidates?.[0]?.content?.parts;
  if (!Array.isArray(partes)) {
    return '';
  }

  return partes
    .map((parte) => (typeof parte.text === 'string' ? parte.text : ''))
    .join('');
}

function verificarBloqueioResposta(resposta: RespostaBrutaGemini): void {
  const blockReason = resposta.promptFeedback?.blockReason;
  if (blockReason && blockReason !== 'BLOCK_REASON_UNSPECIFIED') {
    throw new ErroIa(
      'IA_RESPOSTA_BLOQUEADA',
      422,
      `A solicitação foi bloqueada pelas políticas de segurança da IA (${blockReason}).`
    );
  }

  const finishReason = resposta.candidates?.[0]?.finishReason;
  if (finishReason && FINISH_REASONS_BLOQUEIO.has(finishReason)) {
    throw new ErroIa(
      'IA_RESPOSTA_BLOQUEADA',
      422,
      `A resposta da IA foi interrompida por política de segurança (${finishReason}).`
    );
  }
}

function extrairUsoTokens(resposta?: RespostaBrutaGemini): UsoTokensIa {
  const meta = resposta?.usageMetadata;
  const entrada = meta?.promptTokenCount ?? 0;
  const saida = meta?.candidatesTokenCount ?? 0;
  const total = meta?.totalTokenCount ?? entrada + saida;

  return {
    tokens_entrada: entrada,
    tokens_saida: saida,
    tokens_total: total,
  };
}

function parseJsonComValidacao<T>(textoBruto: string, schemaSaida: z.ZodType<T>): T {
  const limpo = textoBruto
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (!limpo) {
    throw new ErroIa(
      'IA_SCHEMA_INVALIDO',
      422,
      'A IA retornou uma resposta vazia fora do formato JSON esperado.'
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(limpo);
  } catch (err) {
    throw new ErroIa(
      'IA_SCHEMA_INVALIDO',
      422,
      'A resposta da IA não pôde ser interpretada como JSON válido.',
      err instanceof Error ? err.message : undefined
    );
  }

  const validacao = schemaSaida.safeParse(parsed);
  if (!validacao.success) {
    throw new ErroIa(
      'IA_SCHEMA_INVALIDO',
      422,
      'A resposta estruturada da IA não aderiu ao schema esperado.',
      validacao.error.issues.slice(0, 5)
    );
  }

  return validacao.data;
}

function criarAbortSignalCombinado(timeoutMs: number, signalExterno?: AbortSignal): AbortSignal {
  const signalTimeout = AbortSignal.timeout(timeoutMs);
  if (!signalExterno) {
    return signalTimeout;
  }
  return AbortSignal.any([signalTimeout, signalExterno]);
}

export async function registrarTelemetriaIa(payload: TelemetriaIaPayload): Promise<void> {
  const db = obterFirestoreAdmin();
  if (!db) {
    return;
  }

  try {
    await db.collection('logs_auditoria').add({
      id_usuario: payload.idUsuario ?? null,
      entidade: 'IA',
      acao: payload.acao,
      detalhes: {
        endpoint: payload.endpoint,
        modelo: payload.modelo,
        tokens_entrada: payload.usage?.tokens_entrada ?? 0,
        tokens_saida: payload.usage?.tokens_saida ?? 0,
        tokens_total: payload.usage?.tokens_total ?? 0,
        duracao_ms: payload.duracaoMs,
        sucesso: payload.sucesso,
        codigo_erro: payload.codigoErro ?? null,
      },
      criado_em: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('[AVISO] Falha best-effort ao registrar telemetria IA em logs_auditoria:', err);
  }
}

export interface ServicoGemini {
  gerarJsonEstruturado<T>(params: ParametrosGeracaoJson<T>): Promise<ResultadoGeracaoJson<T>>;
  gerarJsonEstruturadoStream<T>(
    params: ParametrosGeracaoJson<T>,
    onDelta: (textoDelta: string) => void
  ): Promise<ResultadoGeracaoJson<T>>;
}

export function criarServicoGemini(
  clienteAi?: ClienteGeminiInjetavel,
  opcoes?: OpcoesServicoGemini
): ServicoGemini {
  const atrasosRetryMs = opcoes?.atrasosRetryMs ?? [800, 2000];
  const timeoutMs = opcoes?.timeoutMs ?? config.iaTimeoutMs;
  let clienteInstanciado: ClienteGeminiInjetavel | null = clienteAi ?? null;

  function obterCliente(): ClienteGeminiInjetavel {
    if (clienteInstanciado) {
      return clienteInstanciado;
    }

    if (!config.geminiApiKey) {
      throw new ErroIa(
        'GEMINI_INDISPONIVEL',
        502,
        'Chave GEMINI_API_KEY não configurada no servidor.'
      );
    }

    clienteInstanciado = new GoogleGenAI({
      apiKey: config.geminiApiKey,
    }) as unknown as ClienteGeminiInjetavel;
    return clienteInstanciado;
  }

  async function executarComRetry<R>(operacao: () => Promise<R>): Promise<R> {
    let ultimoErro: unknown;

    for (let tentativa = 0; tentativa <= atrasosRetryMs.length; tentativa++) {
      try {
        return await operacao();
      } catch (err) {
        ultimoErro = err;
        const podeRetentar =
          tentativa < atrasosRetryMs.length &&
          !(err instanceof ErroIa) &&
          !ehErroTimeout(err) &&
          ehErroTransitorioRetentavel(err);

        if (!podeRetentar) {
          throw mapearErroGemini(err);
        }

        await aguardar(atrasosRetryMs[tentativa]);
      }
    }

    throw mapearErroGemini(ultimoErro);
  }

  function montarParametrosSdk<T>(params: ParametrosGeracaoJson<T>): Record<string, unknown> {
    const abortSignal = criarAbortSignalCombinado(timeoutMs, params.signal);

    return {
      model: params.modelo,
      contents: params.promptUsuario,
      config: {
        systemInstruction: params.systemInstruction,
        temperature: params.temperature,
        maxOutputTokens: params.maxOutputTokens,
        responseMimeType: 'application/json',
        responseJsonSchema: params.jsonSchema,
        thinkingConfig: {
          thinkingLevel: MAPA_THINKING_LEVEL[params.thinkingLevel],
        },
        abortSignal,
      },
    };
  }

  return {
    async gerarJsonEstruturado<T>(
      params: ParametrosGeracaoJson<T>
    ): Promise<ResultadoGeracaoJson<T>> {
      const inicio = Date.now();
      const cliente = obterCliente();

      const resposta = await executarComRetry(() =>
        cliente.models.generateContent(montarParametrosSdk(params))
      );

      verificarBloqueioResposta(resposta);
      const texto = extrairTextoResposta(resposta);
      const dados = parseJsonComValidacao(texto, params.schemaSaida);
      const usage = extrairUsoTokens(resposta);

      return {
        dados,
        usage,
        modelo: params.modelo,
        duracaoMs: Date.now() - inicio,
      };
    },

    async gerarJsonEstruturadoStream<T>(
      params: ParametrosGeracaoJson<T>,
      onDelta: (textoDelta: string) => void
    ): Promise<ResultadoGeracaoJson<T>> {
      const inicio = Date.now();
      const cliente = obterCliente();

      const stream = await executarComRetry(() =>
        cliente.models.generateContentStream(montarParametrosSdk(params))
      );

      let textoAcumulado = '';
      let ultimoUsage: UsoTokensIa = {
        tokens_entrada: 0,
        tokens_saida: 0,
        tokens_total: 0,
      };

      try {
        for await (const chunk of stream) {
          verificarBloqueioResposta(chunk);
          const textoChunk = extrairTextoResposta(chunk);
          if (textoChunk) {
            textoAcumulado += textoChunk;
            onDelta(textoChunk);
          }
          if (chunk.usageMetadata) {
            ultimoUsage = extrairUsoTokens(chunk);
          }
        }
      } catch (err) {
        throw mapearErroGemini(err);
      }

      const dados = parseJsonComValidacao(textoAcumulado, params.schemaSaida);

      return {
        dados,
        usage: ultimoUsage,
        modelo: params.modelo,
        duracaoMs: Date.now() - inicio,
      };
    },
  };
}

export const geminiServico = criarServicoGemini();
