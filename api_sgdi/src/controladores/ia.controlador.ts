import type { Request, Response } from 'express';
import type { z } from 'zod';
import {
  entrevistaContratoEntradaSchema,
  explicarClausulaEntradaSchema,
  gerarContratoEntradaSchema,
  planejarProjetoEntradaSchema,
  refinarContratoEntradaSchema,
} from '../esquemas/ia.esquemas.js';
import { ErroIa } from '../servicos/gemini.servico.js';
import {
  iaPlanejamentoServico,
  type ServicoIaPlanejamento,
} from '../servicos/ia-planejamento.servico.js';
import {
  iaContratoServico,
  type ServicoIaContrato,
} from '../servicos/ia-contrato.servico.js';

export interface DependenciasIaControlador {
  planejamentoServico?: ServicoIaPlanejamento;
  contratoServico?: ServicoIaContrato;
}

const TITULO_ERRO_POR_CODIGO: Record<string, string> = {
  PAYLOAD_INVALIDO: 'Payload inválido',
  IA_RESPOSTA_BLOQUEADA: 'Resposta bloqueada pela IA',
  IA_SCHEMA_INVALIDO: 'Resposta estruturada inválida',
  GEMINI_QUOTA_EXCEDIDA: 'Cota da IA excedida',
  GEMINI_INDISPONIVEL: 'Serviço de IA indisponível',
  GEMINI_TIMEOUT: 'Tempo limite da IA excedido',
};

function enviarErroPayloadInvalido(res: Response, erroZod: z.ZodError): void {
  const detalhes = erroZod.issues.map((issue) => ({
    campo: issue.path.join('.') || 'body',
    mensagem: issue.message,
  }));

  res.status(400).json({
    sucesso: false,
    erro: 'Payload inválido',
    codigo_erro: 'PAYLOAD_INVALIDO',
    mensagem: detalhes[0]?.mensagem || 'Os dados enviados são inválidos.',
    detalhes,
    codigo_status: 400,
  });
}

function construirEnvelopeErroIa(err: unknown): {
  statusHttp: number;
  corpo: Record<string, unknown>;
} {
  if (err instanceof ErroIa) {
    return {
      statusHttp: err.statusHttp,
      corpo: {
        sucesso: false,
        erro: TITULO_ERRO_POR_CODIGO[err.codigoErro] || 'Erro no serviço de IA',
        codigo_erro: err.codigoErro,
        mensagem: err.message,
        ...(err.detalhes ? { detalhes: err.detalhes } : {}),
        codigo_status: err.statusHttp,
      },
    };
  }

  return {
    statusHttp: 502,
    corpo: {
      sucesso: false,
      erro: 'Serviço de IA indisponível',
      codigo_erro: 'GEMINI_INDISPONIVEL',
      mensagem:
        err instanceof Error
          ? err.message
          : 'Erro inesperado ao processar requisição de inteligência artificial.',
      codigo_status: 502,
    },
  };
}

function enviarEventoSse(res: Response, evento: string, dados: unknown): void {
  if (res.writableEnded) return;
  res.write(`event: ${evento}\n`);
  res.write(`data: ${JSON.stringify(dados)}\n\n`);
}

export function criarIaControlador(deps?: DependenciasIaControlador) {
  const planejamentoServico = deps?.planejamentoServico ?? iaPlanejamentoServico;
  const contratoServico = deps?.contratoServico ?? iaContratoServico;

  return {
    async planejarProjeto(req: Request, res: Response): Promise<void> {
      const validacao = planejarProjetoEntradaSchema.safeParse(req.body);
      if (!validacao.success) {
        enviarErroPayloadInvalido(res, validacao.error);
        return;
      }

      try {
        const resultado = await planejamentoServico.planejarProjeto(validacao.data, {
          idUsuario: req.usuarioId,
        });

        res.status(200).json({
          sucesso: true,
          dados: resultado.planejamento,
          metadados_ia: resultado.metadados_ia,
          codigo_status: 200,
        });
      } catch (err) {
        const { statusHttp, corpo } = construirEnvelopeErroIa(err);
        res.status(statusHttp).json(corpo);
      }
    },

    async entrevistaContrato(req: Request, res: Response): Promise<void> {
      const validacao = entrevistaContratoEntradaSchema.safeParse(req.body);
      if (!validacao.success) {
        enviarErroPayloadInvalido(res, validacao.error);
        return;
      }

      try {
        const resultado = await contratoServico.conduzirEntrevista(validacao.data, {
          idUsuario: req.usuarioId,
        });

        res.status(200).json({
          sucesso: true,
          dados: resultado.entrevista,
          metadados_ia: resultado.metadados_ia,
          codigo_status: 200,
        });
      } catch (err) {
        const { statusHttp, corpo } = construirEnvelopeErroIa(err);
        res.status(statusHttp).json(corpo);
      }
    },

    async explicarClausula(req: Request, res: Response): Promise<void> {
      const validacao = explicarClausulaEntradaSchema.safeParse(req.body);
      if (!validacao.success) {
        enviarErroPayloadInvalido(res, validacao.error);
        return;
      }

      try {
        const resultado = await contratoServico.explicarClausula(validacao.data, {
          idUsuario: req.usuarioId,
        });

        res.status(200).json({
          sucesso: true,
          dados: resultado.explicacao,
          metadados_ia: resultado.metadados_ia,
          codigo_status: 200,
        });
      } catch (err) {
        const { statusHttp, corpo } = construirEnvelopeErroIa(err);
        res.status(statusHttp).json(corpo);
      }
    },

    async gerarContrato(req: Request, res: Response): Promise<void> {
      const validacao = gerarContratoEntradaSchema.safeParse(req.body);
      if (!validacao.success) {
        if (req.query.stream === 'true') {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
        }
        enviarErroPayloadInvalido(res, validacao.error);
        return;
      }

      const modoStream = req.query.stream === 'true';

      if (!modoStream) {
        try {
          const resultado = await contratoServico.gerarContrato(validacao.data, {
            idUsuario: req.usuarioId,
          });

          res.status(200).json({
            sucesso: true,
            dados: resultado.contrato,
            metadados_ia: resultado.metadados_ia,
            codigo_status: 200,
          });
        } catch (err) {
          const { statusHttp, corpo } = construirEnvelopeErroIa(err);
          res.status(statusHttp).json(corpo);
        }
        return;
      }

      // Modo SSE (?stream=true)
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      if (typeof res.flushHeaders === 'function') {
        res.flushHeaders();
      }

      const abortController = new AbortController();
      const aoFechar = () => {
        if (!res.writableEnded) {
          abortController.abort();
        }
      };
      req.on('close', aoFechar);

      try {
        enviarEventoSse(res, 'status', {
          etapa: 'gerando',
          mensagem: 'Gerando minuta contratual com IA...',
        });

        const resultado = await contratoServico.gerarContratoStream(
          validacao.data,
          (textoDelta) => {
            enviarEventoSse(res, 'delta', { texto: textoDelta });
          },
          {
            idUsuario: req.usuarioId,
            signal: abortController.signal,
          }
        );

        enviarEventoSse(res, 'concluido', {
          sucesso: true,
          dados: resultado.contrato,
          metadados_ia: resultado.metadados_ia,
          usage: resultado.metadados_ia.usage,
        });
      } catch (err) {
        const { corpo } = construirEnvelopeErroIa(err);
        enviarEventoSse(res, 'erro', corpo);
      } finally {
        req.off('close', aoFechar);
        if (!res.writableEnded) {
          res.end();
        }
      }
    },

    async refinarContrato(req: Request, res: Response): Promise<void> {
      const validacao = refinarContratoEntradaSchema.safeParse(req.body);
      if (!validacao.success) {
        enviarErroPayloadInvalido(res, validacao.error);
        return;
      }

      try {
        const resultado = await contratoServico.refinarContrato(validacao.data, {
          idUsuario: req.usuarioId,
        });

        res.status(200).json({
          sucesso: true,
          dados: resultado.refinamento,
          metadados_ia: resultado.metadados_ia,
          codigo_status: 200,
        });
      } catch (err) {
        const { statusHttp, corpo } = construirEnvelopeErroIa(err);
        res.status(statusHttp).json(corpo);
      }
    },
  };
}

export const iaControlador = criarIaControlador();
