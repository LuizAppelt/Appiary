import express from 'express';
import cors from 'cors';
import { config } from './config/env.js';
import { formatadorJson } from './middlewares/formatador-json.js';
import { rotaNaoEncontrada, manipuladorErros } from './middlewares/manipulador-erros.js';
import { rotasApi } from './rotas/index.js';

export function criarApp() {
  const app = express();

  // CORS allowlist baseada em config.corsOrigensPermitidas (permite chamadas sem Origin: Supertest, curl, webhooks)
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }

        if (
          config.corsOrigensPermitidas.includes('*') ||
          config.corsOrigensPermitidas.includes(origin)
        ) {
          callback(null, true);
          return;
        }

        callback(null, false);
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
    })
  );

  // Parser de JSON com suporte a até 5MB e preservação de req.rawBody (ex.: validação HMAC de webhooks)
  app.use(
    express.json({
      limit: '5mb',
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    })
  );

  // Middleware para garantir Content-Type JSON padrão
  app.use('/api', formatadorJson);

  // Raiz do servidor: retorna metadados da API em JSON (padrão REST limpo)
  app.get('/', (req, res) => {
    res.status(200).json({
      sucesso: true,
      servico: 'API REST SGDI',
      versao: '1.0.0',
      status: 'operacional',
      documentacao: '/api/docs',
      especificacao: '/api/docs/openapi.json',
      healthcheck: '/api/status',
    });
  });

  // Todas as rotas da API começam com /api
  app.use('/api', rotasApi);

  // Captura rotas não encontradas (404)
  app.use(rotaNaoEncontrada);

  // Tratamento de erros não capturados (500)
  app.use(manipuladorErros);

  return app;
}

export const app = criarApp();
