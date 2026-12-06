import type { Request, Response, NextFunction } from 'express';
import { config } from '../config/env.js';
import { obterAuthAdmin } from '../servicos/firebase.servico.js';

/**
 * Middleware para validar a chave de autenticação nas rotas protegidas legadas (/api/demandas e /api/usuarios).
 * Aceita a chave através dos cabeçalhos:
 *  - X-API-Key: <chave>
 *  - Authorization: Bearer <chave>
 *
 * Em caso de chave ausente ou inválida, retorna HTTP 401 Unauthorized em formato JSON.
 */
export function autenticarApiKey(req: Request, res: Response, next: NextFunction): void {
  const chaveApiKeyHeader = req.headers['x-api-key'] as string | undefined;
  const authHeader = req.headers['authorization'];

  let chaveFornecida: string | undefined = chaveApiKeyHeader;

  if (!chaveFornecida && authHeader && authHeader.startsWith('Bearer ')) {
    chaveFornecida = authHeader.substring(7).trim();
  }

  // Verifica se a chave foi fornecida
  if (!chaveFornecida) {
    res.status(401).json({
      sucesso: false,
      erro: 'Não autorizado',
      mensagem: "Chave de autenticação ausente. Forneça a chave no cabeçalho 'X-API-Key' ou 'Authorization: Bearer <chave>'.",
      codigo_status: 401,
    });
    return;
  }

  // Verifica se a chave corresponde à configurada no ambiente
  if (chaveFornecida !== config.chaveApi) {
    res.status(401).json({
      sucesso: false,
      erro: 'Não autorizado',
      mensagem: 'Chave de autenticação inválida. Acesso negado aos recursos do SGDI.',
      codigo_status: 401,
    });
    return;
  }

  next();
}

/**
 * Middleware para validar Firebase ID Tokens via Firebase Admin SDK (`verifyIdToken`).
 * Extrai `Authorization: Bearer <idToken>`, injeta `req.usuarioId` e `req.usuarioEmail`,
 * e responde HTTP 401 no envelope padrão caso o token esteja ausente, inválido, expirado
 * ou caso o Firebase Auth Admin não esteja configurado.
 */
export async function autenticarJwtFirebase(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers['authorization'];

  if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      sucesso: false,
      erro: 'Não autorizado',
      codigo_erro: 'NAO_AUTORIZADO',
      mensagem: "Token Firebase ausente. Forneça o cabeçalho 'Authorization: Bearer <idToken>'.",
      codigo_status: 401,
    });
    return;
  }

  const idToken = authHeader.substring(7).trim();
  if (!idToken) {
    res.status(401).json({
      sucesso: false,
      erro: 'Não autorizado',
      codigo_erro: 'NAO_AUTORIZADO',
      mensagem: 'Token Firebase vazio ou malformado.',
      codigo_status: 401,
    });
    return;
  }

  const authAdmin = obterAuthAdmin();
  if (!authAdmin) {
    res.status(401).json({
      sucesso: false,
      erro: 'Não autorizado',
      codigo_erro: 'NAO_AUTORIZADO',
      mensagem: 'Firebase Auth Admin não configurado no servidor para validação de token.',
      codigo_status: 401,
    });
    return;
  }

  try {
    const decoded = await authAdmin.verifyIdToken(idToken);
    req.usuarioId = decoded.uid;
    req.usuarioEmail = decoded.email;
    next();
  } catch {
    res.status(401).json({
      sucesso: false,
      erro: 'Não autorizado',
      codigo_erro: 'NAO_AUTORIZADO',
      mensagem: 'Token Firebase inválido ou expirado.',
      codigo_status: 401,
    });
  }
}
