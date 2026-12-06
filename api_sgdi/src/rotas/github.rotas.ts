import { Router } from 'express';
import { autenticarJwtFirebase } from '../middlewares/autenticacao.js';
import { criarControladorGithub } from '../controladores/github.controlador.js';
import { servicoGithubPadrao, type ServicoGithub } from '../servicos/github.servico.js';

export function criarGithubRotas(servico: ServicoGithub = servicoGithubPadrao): Router {
  const router = Router();
  const controlador = criarControladorGithub(servico);

  // 1. Status consolidado das integrações (JWT)
  router.get('/status', autenticarJwtFirebase, controlador.obterStatus);

  // 2-10. Endpoints GitHub protegidos por Firebase JWT
  router.post('/github/conectar', autenticarJwtFirebase, controlador.conectar);
  router.delete('/github/desconectar', autenticarJwtFirebase, controlador.desconectar);
  router.get('/github/repositorios', autenticarJwtFirebase, controlador.listarRepositorios);
  router.put(
    '/github/projetos/:projetoId/vincular',
    autenticarJwtFirebase,
    controlador.vincularProjeto
  );
  router.delete(
    '/github/projetos/:projetoId/vincular',
    autenticarJwtFirebase,
    controlador.desvincularProjeto
  );
  router.get(
    '/github/projetos/:projetoId/progresso',
    autenticarJwtFirebase,
    controlador.obterProgresso
  );
  router.post(
    '/github/projetos/:projetoId/sincronizar',
    autenticarJwtFirebase,
    controlador.sincronizarProjeto
  );
  router.post(
    '/github/projetos/:projetoId/cartoes/:cartaoId/publicar-issue',
    autenticarJwtFirebase,
    controlador.publicarIssue
  );
  router.post(
    '/github/projetos/:projetoId/publicar-lote',
    autenticarJwtFirebase,
    controlador.publicarLote
  );

  // 11. Webhook GitHub (autenticado via HMAC-SHA256 com X-Hub-Signature-256)
  router.post('/github/webhook/:projetoId', controlador.receberWebhook);

  return router;
}

export const githubRotas = criarGithubRotas();
