import type { Request, Response } from 'express';
import {
  ErroIntegracaoGmail,
  servicoGmailPadrao,
  type ServicoGmail,
} from '../servicos/gmail.servico.js';
import { ErroCriptografia } from '../servicos/criptografia.servico.js';
import type { AnexoParaEnvio } from '../servicos/mime.servico.js';

function responderErroGmail(res: Response, err: unknown): void {
  if (err instanceof ErroIntegracaoGmail) {
    res.status(err.statusCode).json({
      sucesso: false,
      erro: err.codigoErro,
      codigo_erro: err.codigoErro,
      mensagem: err.message,
      ...(err.detalhes ? err.detalhes : {}),
      codigo_status: err.statusCode,
    });
    return;
  }

  if (err instanceof ErroCriptografia) {
    res.status(err.statusCode).json({
      sucesso: false,
      erro: err.codigo,
      codigo_erro: err.codigo,
      mensagem: err.message,
      codigo_status: err.statusCode,
    });
    return;
  }

  res.status(500).json({
    sucesso: false,
    erro: 'ERRO_INTERNO',
    codigo_erro: 'ERRO_INTERNO',
    mensagem: err instanceof Error ? err.message : 'Erro interno ao processar integração Gmail.',
    codigo_status: 500,
  });
}

function extrairAnexosMulter(req: Request): AnexoParaEnvio[] {
  const arquivos = req.files;
  if (!Array.isArray(arquivos) || arquivos.length === 0) {
    return [];
  }
  return arquivos.map((file) => ({
    filename: file.originalname || 'anexo.bin',
    mimeType: file.mimetype || 'application/octet-stream',
    content: file.buffer,
  }));
}

function sanitizarNomeArquivoHeader(nome: string): string {
  return nome.replace(/["\\\r\n]/g, '_').trim() || 'anexo.bin';
}

export function criarControladorGmail(servico: ServicoGmail = servicoGmailPadrao) {
  return {
    async obterAuthUrl(req: Request, res: Response): Promise<void> {
      try {
        const resultado = await servico.gerarUrlAuthGmail(req.usuarioId!);
        res.status(200).json({ sucesso: true, dados: { url: resultado.url } });
      } catch (err) {
        responderErroGmail(res, err);
      }
    },

    async processarCallback(req: Request, res: Response): Promise<void> {
      try {
        const code = typeof req.query.code === 'string' ? req.query.code : '';
        const state = typeof req.query.state === 'string' ? req.query.state : '';
        const resultado = await servico.processarCallbackGmail(code, state);
        res.redirect(302, resultado.redirectUrl);
      } catch (err) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        responderErroGmail(res, err);
      }
    },

    async desconectar(req: Request, res: Response): Promise<void> {
      try {
        const resultado = await servico.desconectarGmail(req.usuarioId!);
        res.status(200).json({ sucesso: true, dados: resultado });
      } catch (err) {
        responderErroGmail(res, err);
      }
    },

    async listarThreads(req: Request, res: Response): Promise<void> {
      try {
        const limiteRaw = req.query.limite ? Number(req.query.limite) : 20;
        const resultado = await servico.listarThreadsGmail(req.usuarioId!, {
          cliente_id: typeof req.query.cliente_id === 'string' ? req.query.cliente_id : undefined,
          projeto_id: typeof req.query.projeto_id === 'string' ? req.query.projeto_id : undefined,
          email_cliente:
            typeof req.query.email_cliente === 'string' ? req.query.email_cliente : undefined,
          q: typeof req.query.q === 'string' ? req.query.q : undefined,
          apenas_nao_lidas: req.query.apenas_nao_lidas === 'true',
          limite: Number.isFinite(limiteRaw) ? limiteRaw : 20,
          page_token: typeof req.query.page_token === 'string' ? req.query.page_token : undefined,
        });
        res.status(200).json({ sucesso: true, dados: resultado });
      } catch (err) {
        responderErroGmail(res, err);
      }
    },

    async obterThread(req: Request, res: Response): Promise<void> {
      try {
        const threadId = String(req.params.threadId);
        const resultado = await servico.obterThreadGmail(req.usuarioId!, threadId);
        res.status(200).json({ sucesso: true, dados: resultado });
      } catch (err) {
        responderErroGmail(res, err);
      }
    },

    async baixarAnexo(req: Request, res: Response): Promise<void> {
      try {
        const messageId = String(req.params.messageId);
        const attachmentId = String(req.params.attachmentId);
        const filename = typeof req.query.filename === 'string' ? req.query.filename : undefined;
        const mimeType = typeof req.query.mime_type === 'string' ? req.query.mime_type : undefined;

        const anexo = await servico.baixarAnexoGmail(req.usuarioId!, messageId, attachmentId, {
          filename,
          mimeType,
        });

        const nomeSeguro = sanitizarNomeArquivoHeader(anexo.filename);
        res.setHeader('Content-Type', anexo.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${nomeSeguro}"`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.status(200).send(anexo.buffer);
      } catch (err) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        responderErroGmail(res, err);
      }
    },

    async enviarEmail(req: Request, res: Response): Promise<void> {
      try {
        const body = (req.body ?? {}) as {
          para?: string | string[];
          cc?: string | string[];
          bcc?: string | string[];
          assunto?: string;
          corpo_html?: string;
          projeto_id?: string;
          cliente_id?: string;
          contrato_id?: string;
        };

        const anexos = extrairAnexosMulter(req);
        const resultado = await servico.enviarEmailGmail(req.usuarioId!, {
          para: body.para ?? '',
          cc: body.cc,
          bcc: body.bcc,
          assunto: body.assunto ?? '',
          corpo_html: body.corpo_html ?? '',
          projeto_id: body.projeto_id,
          cliente_id: body.cliente_id,
          contrato_id: body.contrato_id,
          anexos,
        });

        res.status(201).json({ sucesso: true, dados: resultado });
      } catch (err) {
        responderErroGmail(res, err);
      }
    },

    async responderThread(req: Request, res: Response): Promise<void> {
      try {
        const threadId = String(req.params.threadId);
        const body = (req.body ?? {}) as {
          para?: string | string[];
          cc?: string | string[];
          bcc?: string | string[];
          corpo_html?: string;
          projeto_id?: string;
          cliente_id?: string;
          contrato_id?: string;
        };

        const anexos = extrairAnexosMulter(req);
        const resultado = await servico.responderThreadGmail(req.usuarioId!, threadId, {
          para: body.para,
          cc: body.cc,
          bcc: body.bcc,
          corpo_html: body.corpo_html ?? '',
          projeto_id: body.projeto_id,
          cliente_id: body.cliente_id,
          contrato_id: body.contrato_id,
          anexos,
        });

        res.status(201).json({ sucesso: true, dados: resultado });
      } catch (err) {
        responderErroGmail(res, err);
      }
    },

    async alterarLeitura(req: Request, res: Response): Promise<void> {
      try {
        const threadId = String(req.params.threadId);
        const body = (req.body ?? {}) as { lida?: unknown };
        if (typeof body.lida !== 'boolean') {
          throw new ErroIntegracaoGmail(
            400,
            'PAYLOAD_INVALIDO',
            'O campo booleano "lida" é obrigatório.'
          );
        }

        const resultado = await servico.alterarLeituraThreadGmail(
          req.usuarioId!,
          threadId,
          body.lida
        );
        res.status(200).json({ sucesso: true, dados: resultado });
      } catch (err) {
        responderErroGmail(res, err);
      }
    },
  };
}
