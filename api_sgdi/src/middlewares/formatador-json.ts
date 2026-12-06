import type { Request, Response, NextFunction } from 'express';

/**
 * Middleware para garantir que as rotas da API respondam com o cabeçalho JSON,
 * exceto as páginas da documentação interativa (HTML, CSS, JS) e respostas SSE (`?stream=true`).
 */
export function formatadorJson(req: Request, res: Response, next: NextFunction): void {
  // Não aplica Content-Type JSON para a interface gráfica da documentação
  if (req.path.startsWith('/docs') && !req.path.endsWith('.json')) {
    return next();
  }

  // Isenta rotas de streaming Server-Sent Events (SSE)
  if (req.query.stream === 'true') {
    return next();
  }

  // Isenta callback OAuth 2.0 do Gmail (redirect 302) e downloads binários de anexos
  if (req.path === '/integracoes/gmail/callback' || req.path.includes('/anexos/')) {
    return next();
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  next();
}
