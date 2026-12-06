import type { Request, Response } from 'express';
import {
  ErroIntegracaoGithub,
  servicoGithubPadrao,
  type ServicoGithub,
} from '../servicos/github.servico.js';
import { ErroCriptografia } from '../servicos/criptografia.servico.js';

function responderErroGithub(res: Response, err: unknown): void {
  if (err instanceof ErroIntegracaoGithub) {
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
    mensagem: err instanceof Error ? err.message : 'Erro interno ao processar integração GitHub.',
    codigo_status: 500,
  });
}

export function criarControladorGithub(servico: ServicoGithub = servicoGithubPadrao) {
  return {
    async obterStatus(req: Request, res: Response): Promise<void> {
      try {
        const status = await servico.obterStatusIntegracoes(req.usuarioId!);
        res.status(200).json({ sucesso: true, dados: status });
      } catch (err) {
        responderErroGithub(res, err);
      }
    },

    async conectar(req: Request, res: Response): Promise<void> {
      try {
        const { token, tipo } = (req.body ?? {}) as { token?: string; tipo?: 'pat' | 'oauth' };
        const resultado = await servico.conectarGithub(req.usuarioId!, token ?? '', tipo ?? 'pat');
        res.status(200).json({ sucesso: true, dados: resultado });
      } catch (err) {
        responderErroGithub(res, err);
      }
    },

    async desconectar(req: Request, res: Response): Promise<void> {
      try {
        const resultado = await servico.desconectarGithub(req.usuarioId!);
        res.status(200).json({ sucesso: true, dados: resultado });
      } catch (err) {
        responderErroGithub(res, err);
      }
    },

    async listarRepositorios(req: Request, res: Response): Promise<void> {
      try {
        const busca = typeof req.query.busca === 'string' ? req.query.busca : undefined;
        const pagina = req.query.pagina ? Number(req.query.pagina) : 1;
        const limite = req.query.limite ? Number(req.query.limite) : 30;
        const repos = await servico.listarRepositoriosGithub(req.usuarioId!, {
          busca,
          pagina: Number.isFinite(pagina) ? pagina : 1,
          limite: Number.isFinite(limite) ? limite : 30,
        });
        res.status(200).json({ sucesso: true, dados: repos });
      } catch (err) {
        responderErroGithub(res, err);
      }
    },

    async vincularProjeto(req: Request, res: Response): Promise<void> {
      try {
        const projetoId = String(req.params.projetoId);
        const body = (req.body ?? {}) as {
          owner?: string;
          repo?: string;
          branch_padrao?: string;
          criar_webhook?: boolean;
          sincronizar_status_reverso?: boolean;
        };
        const resultado = await servico.vincularRepositorioProjeto(req.usuarioId!, projetoId, {
          owner: body.owner ?? '',
          repo: body.repo ?? '',
          branch_padrao: body.branch_padrao,
          criar_webhook: body.criar_webhook,
          sincronizar_status_reverso: body.sincronizar_status_reverso,
        });
        res.status(200).json({ sucesso: true, dados: resultado });
      } catch (err) {
        responderErroGithub(res, err);
      }
    },

    async desvincularProjeto(req: Request, res: Response): Promise<void> {
      try {
        const projetoId = String(req.params.projetoId);
        const resultado = await servico.desvincularRepositorioProjeto(req.usuarioId!, projetoId);
        res.status(200).json({ sucesso: true, dados: resultado });
      } catch (err) {
        responderErroGithub(res, err);
      }
    },

    async obterProgresso(req: Request, res: Response): Promise<void> {
      try {
        const projetoId = String(req.params.projetoId);
        const progresso = await servico.obterProgressoGithub(req.usuarioId!, projetoId);
        res.status(200).json({ sucesso: true, dados: progresso });
      } catch (err) {
        responderErroGithub(res, err);
      }
    },

    async sincronizarProjeto(req: Request, res: Response): Promise<void> {
      try {
        const projetoId = String(req.params.projetoId);
        const body = (req.body ?? {}) as {
          estrategia_conflito?: 'remoto' | 'local';
          forcar?: boolean;
        };
        const resultado = await servico.sincronizarProjetoGithub(req.usuarioId!, projetoId, {
          estrategia_conflito: body.estrategia_conflito,
          forcar: Boolean(body.forcar),
        });
        res.status(200).json({ sucesso: true, dados: resultado });
      } catch (err) {
        responderErroGithub(res, err);
      }
    },

    async publicarIssue(req: Request, res: Response): Promise<void> {
      try {
        const projetoId = String(req.params.projetoId);
        const cartaoId = String(req.params.cartaoId);
        const resultado = await servico.publicarCartaoComoIssue(
          req.usuarioId!,
          projetoId,
          cartaoId
        );
        res.status(201).json({ sucesso: true, dados: resultado });
      } catch (err) {
        responderErroGithub(res, err);
      }
    },

    async publicarLote(req: Request, res: Response): Promise<void> {
      try {
        const projetoId = String(req.params.projetoId);
        const body = (req.body ?? {}) as {
          cartao_ids?: Array<string | number>;
          intervalo_ms?: number;
        };
        const resultado = await servico.publicarLoteNoGithub(
          req.usuarioId!,
          projetoId,
          body.cartao_ids ?? [],
          typeof body.intervalo_ms === 'number' ? body.intervalo_ms : 300
        );
        res.status(200).json({ sucesso: true, dados: resultado });
      } catch (err) {
        responderErroGithub(res, err);
      }
    },

    async receberWebhook(req: Request, res: Response): Promise<void> {
      try {
        const projetoId = String(req.params.projetoId);
        const signature256 = req.headers['x-hub-signature-256'] as string | undefined;
        const event = req.headers['x-github-event'] as string | undefined;
        const deliveryId = req.headers['x-github-delivery'] as string | undefined;

        const resultado = await servico.processarWebhookGithub(projetoId, {
          rawBody: req.rawBody,
          signature256,
          event,
          deliveryId,
          payload: (req.body ?? {}) as Record<string, unknown>,
        });
        res.status(200).json(resultado);
      } catch (err) {
        responderErroGithub(res, err);
      }
    },
  };
}
