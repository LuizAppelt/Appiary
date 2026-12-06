import type { Request, Response } from 'express';
import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';
import { config } from '../config/env.js';

export interface OpcoesRateLimitIa {
  janelaMs: number;
  maximo: number;
  tipo: 'iteracao' | 'geracao';
}

export function criarRateLimiterIa(opcoes: OpcoesRateLimitIa): RateLimitRequestHandler {
  const retryAfterSegundos = Math.max(1, Math.ceil(opcoes.janelaMs / 1000));
  const descricaoTipo =
    opcoes.tipo === 'geracao'
      ? 'geração de conteúdo com IA'
      : 'interações com o assistente de IA';

  return rateLimit({
    windowMs: opcoes.janelaMs,
    limit: opcoes.maximo,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    validate: {
      keyGeneratorIpFallback: false,
    },
    keyGenerator: (req: Request): string => {
      return req.usuarioId || req.ip || 'anonimo';
    },
    handler: (_req: Request, res: Response): void => {
      const resetHeader = res.getHeader('RateLimit-Reset');
      const segundosRestantes =
        typeof resetHeader === 'number' || typeof resetHeader === 'string'
          ? Math.max(1, Number(resetHeader) || retryAfterSegundos)
          : retryAfterSegundos;

      res.setHeader('Retry-After', String(segundosRestantes));
      res.status(429).json({
        sucesso: false,
        erro: 'Limite de requisições excedido',
        codigo_erro: 'LIMITE_REQUISICOES_EXCEDIDO',
        mensagem: `Limite de requisições para ${descricaoTipo} excedido. Aguarde ${segundosRestantes}s antes de tentar novamente.`,
        codigo_status: 429,
      });
    },
  });
}

/**
 * Rate limiter para iterações leves com IA (entrevista, explicar-clausula, refinar).
 * Padrão: 25 requisições por janela de 15 minutos por usuário autenticado.
 */
export const rateLimitIaIteracao = criarRateLimiterIa({
  janelaMs: config.iaRateLimitJanelaMs,
  maximo: config.iaRateLimitMaxIteracao,
  tipo: 'iteracao',
});

/**
 * Rate limiter para gerações pesadas com IA (planejar-projeto, contrato/gerar).
 * Padrão: 8 requisições por janela de 15 minutos por usuário autenticado.
 */
export const rateLimitIaGeracao = criarRateLimiterIa({
  janelaMs: config.iaRateLimitJanelaMs,
  maximo: config.iaRateLimitMaxGeracao,
  tipo: 'geracao',
});
