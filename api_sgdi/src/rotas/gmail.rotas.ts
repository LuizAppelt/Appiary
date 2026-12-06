import { Router } from 'express';
import multer from 'multer';
import { autenticarJwtFirebase } from '../middlewares/autenticacao.js';
import { criarControladorGmail } from '../controladores/gmail.controlador.js';
import { servicoGmailPadrao, type ServicoGmail } from '../servicos/gmail.servico.js';

const LIMITE_ANEXO_BYTES = 15 * 1024 * 1024; // 15MB

const uploadAnexos = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: LIMITE_ANEXO_BYTES,
    files: 10,
  },
});

export function criarGmailRotas(servico: ServicoGmail = servicoGmailPadrao): Router {
  const router = Router();
  const controlador = criarControladorGmail(servico);

  // 1. OAuth 2.0: gerar URL de autorização (JWT)
  router.get('/auth-url', autenticarJwtFirebase, controlador.obterAuthUrl);

  // 2. OAuth 2.0: callback do Google (validado via state HMAC, sem JWT)
  router.get('/callback', controlador.processarCallback);

  // 3. Desconectar integração Gmail (JWT)
  router.delete('/desconectar', autenticarJwtFirebase, controlador.desconectar);

  // 4. Listar threads filtradas (JWT)
  router.get('/threads', autenticarJwtFirebase, controlador.listarThreads);

  // 5. Obter thread completa com MIME decodificado e HTML sanitizado (JWT)
  router.get('/threads/:threadId', autenticarJwtFirebase, controlador.obterThread);

  // 6. Download binário de anexo (JWT)
  router.get(
    '/mensagens/:messageId/anexos/:attachmentId',
    autenticarJwtFirebase,
    controlador.baixarAnexo
  );

  // 7. Enviar novo e-mail (JSON ou multipart/form-data com anexos até 15MB) (JWT)
  router.post(
    '/enviar',
    autenticarJwtFirebase,
    uploadAnexos.array('anexos', 10),
    controlador.enviarEmail
  );

  // 8. Responder na mesma thread (JWT)
  router.post(
    '/threads/:threadId/responder',
    autenticarJwtFirebase,
    uploadAnexos.array('anexos', 10),
    controlador.responderThread
  );

  // 9. Alterar status de leitura (UNREAD) da thread (JWT)
  router.patch(
    '/threads/:threadId/leitura',
    autenticarJwtFirebase,
    controlador.alterarLeitura
  );

  return router;
}

export const gmailRotas = criarGmailRotas();
