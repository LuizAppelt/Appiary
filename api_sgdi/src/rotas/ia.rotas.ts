import { Router, type RequestHandler } from 'express';
import { autenticarJwtFirebase } from '../middlewares/autenticacao.js';
import {
  rateLimitIaGeracao,
  rateLimitIaIteracao,
} from '../middlewares/rate-limit-ia.js';
import {
  iaControlador,
  type DependenciasIaControlador,
  criarIaControlador,
} from '../controladores/ia.controlador.js';

export interface OpcoesIaRotas extends DependenciasIaControlador {
  middlewareAuth?: RequestHandler;
  rateLimitIteracao?: RequestHandler;
  rateLimitGeracao?: RequestHandler;
}

export function criarIaRotas(opcoes?: OpcoesIaRotas): Router {
  const router = Router();
  const controlador =
    opcoes?.planejamentoServico || opcoes?.contratoServico
      ? criarIaControlador({
          planejamentoServico: opcoes.planejamentoServico,
          contratoServico: opcoes.contratoServico,
        })
      : iaControlador;

  const middlewareAuth = opcoes?.middlewareAuth ?? autenticarJwtFirebase;
  const limitIteracao = opcoes?.rateLimitIteracao ?? rateLimitIaIteracao;
  const limitGeracao = opcoes?.rateLimitGeracao ?? rateLimitIaGeracao;

  // Todas as rotas de IA exigem autenticação Firebase JWT
  router.use(middlewareAuth);

  // Planejamento automático de projeto (geração pesada)
  router.post('/planejar-projeto', limitGeracao, controlador.planejarProjeto);

  // Assistente de contratos por entrevista guiada
  router.post('/contrato/entrevista', limitIteracao, controlador.entrevistaContrato);
  router.post('/contrato/explicar-clausula', limitIteracao, controlador.explicarClausula);
  router.post('/contrato/gerar', limitGeracao, controlador.gerarContrato);
  router.post('/contrato/refinar', limitIteracao, controlador.refinarContrato);

  return router;
}

export const iaRotas = criarIaRotas();
