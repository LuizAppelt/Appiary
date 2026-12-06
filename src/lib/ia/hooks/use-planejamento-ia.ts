import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/lib/autenticacao/provedor-autenticacao';
import { extrairUsuarioAuditoria } from '@/lib/provedor-dados/auxiliares';
import type { ColunaConfigProjeto } from '@/integracoes/firebase/tipos';
import {
  aplicarPlanejamentoIa,
  calcularHorasTotaisPlano,
  type ResultadoAplicarPlanejamentoIa,
} from '../aplicar-planejamento-ia';
import { chamarApiIa, ErroApiIa } from '../cliente-ia';
import {
  ROTAS_API_IA,
  type EntradaPlanejarProjeto,
  type FasePlanejadaIa,
  type SaidaPlanejarProjeto,
} from '../tipos-ia';

export interface OpcoesAplicarPlanejamentoHook {
  idProjeto: string;
  tituloProjeto: string;
  colunasProjeto?: ColunaConfigProjeto[];
  posicaoInicialPorColuna?: Record<string, number>;
  atualizarHorasProjeto?: boolean;
  horasExistentesProjeto?: number;
}

export function usePlanejamentoIa() {
  const { user, obterIdToken } = useAuth();
  const queryClient = useQueryClient();

  const [plano, setPlano] = useState<SaidaPlanejarProjeto | null>(null);
  const [gerando, setGerando] = useState(false);
  const [aplicando, setAplicando] = useState(false);
  const [erro, setErro] = useState<ErroApiIa | null>(null);

  const controladorRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      controladorRef.current?.abort();
    };
  }, []);

  const cancelarGeracao = useCallback(() => {
    if (controladorRef.current) {
      controladorRef.current.abort();
      controladorRef.current = null;
    }
    setGerando(false);
  }, []);

  const gerarPlanejamento = useCallback(
    async (
      entrada: EntradaPlanejarProjeto
    ): Promise<SaidaPlanejarProjeto | null> => {
      controladorRef.current?.abort();
      const controller = new AbortController();
      controladorRef.current = controller;

      setGerando(true);
      setErro(null);

      try {
        const resultado = await chamarApiIa<
          EntradaPlanejarProjeto,
          SaidaPlanejarProjeto
        >(ROTAS_API_IA.PLANEJAR_PROJETO, entrada, {
          signal: controller.signal,
          obterToken: () => obterIdToken(),
        });

        const horasRecalculadas = calcularHorasTotaisPlano(resultado.fases);
        const normalizado: SaidaPlanejarProjeto = {
          ...resultado,
          horas_totais_estimadas: horasRecalculadas,
        };

        setPlano(normalizado);
        return normalizado;
      } catch (err) {
        const erroNormalizado =
          err instanceof ErroApiIa
            ? err
            : new ErroApiIa({
                mensagem:
                  err instanceof Error
                    ? err.message
                    : 'Falha ao gerar planejamento com IA.',
              });

        if (!erroNormalizado.cancelado) {
          setErro(erroNormalizado);
          toast.error(erroNormalizado.message);
        }
        return null;
      } finally {
        if (controladorRef.current === controller) {
          controladorRef.current = null;
        }
        setGerando(false);
      }
    },
    [obterIdToken]
  );

  const atualizarFases = useCallback(
    (atualizador: (fasesAtuais: FasePlanejadaIa[]) => FasePlanejadaIa[]) => {
      setPlano((anterior) => {
        if (!anterior) return anterior;
        const novasFases = atualizador(anterior.fases);
        return {
          ...anterior,
          fases: novasFases,
          horas_totais_estimadas: calcularHorasTotaisPlano(novasFases),
        };
      });
    },
    []
  );

  const aplicarPlanejamento = useCallback(
    async (
      opcoes: OpcoesAplicarPlanejamentoHook
    ): Promise<ResultadoAplicarPlanejamentoIa | null> => {
      if (!plano) return null;
      if (!user?.uid) {
        const erroAuth = new ErroApiIa({
          mensagem: 'Usuário não autenticado para salvar o planejamento.',
          status: 401,
          codigoErro: 'NAO_AUTORIZADO',
        });
        setErro(erroAuth);
        toast.error(erroAuth.message);
        return null;
      }

      setAplicando(true);
      setErro(null);

      try {
        const ator = extrairUsuarioAuditoria(user);
        const resultado = await aplicarPlanejamentoIa({
          idProjeto: opcoes.idProjeto,
          tituloProjeto: opcoes.tituloProjeto,
          fases: plano.fases,
          colunasProjeto: opcoes.colunasProjeto,
          posicaoInicialPorColuna: opcoes.posicaoInicialPorColuna,
          atualizarHorasProjeto: opcoes.atualizarHorasProjeto,
          horasExistentesProjeto: opcoes.horasExistentesProjeto,
          resumoExecutivo: plano.resumo_executivo,
          modeloIa: plano.usage?.modelo,
          tokensTotal:
            plano.usage?.tokens_total ??
            plano.usage?.total_tokens ??
            plano.usage?.totalTokenCount,
          usuario: {
            uid: user.uid,
            nome: ator?.nome ?? user.displayName ?? null,
            email: ator?.email ?? user.email ?? null,
          },
        });

        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['cards'] }),
          queryClient.invalidateQueries({ queryKey: ['projetos'] }),
          queryClient.invalidateQueries({
            queryKey: ['projeto', opcoes.idProjeto],
          }),
          queryClient.invalidateQueries({ queryKey: ['dashboard-kpis'] }),
          queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
        ]);

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('sgdi-novo-log-auditoria'));
        }

        toast.success(
          `Planejamento aplicado: ${resultado.cartoesCriados} tarefa(s) e ${resultado.itensCriados} subitem(ns) criados.`
        );
        return resultado;
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Falha ao aplicar planejamento no Firestore.';
        const erroAplicacao = new ErroApiIa({
          mensagem: msg,
          status: 500,
          codigoErro: 'ERRO_DESCONHECIDO',
        });
        setErro(erroAplicacao);
        toast.error(msg);
        return null;
      } finally {
        setAplicando(false);
      }
    },
    [plano, queryClient, user]
  );

  const resetar = useCallback(() => {
    controladorRef.current?.abort();
    controladorRef.current = null;
    setPlano(null);
    setErro(null);
    setGerando(false);
    setAplicando(false);
  }, []);

  return {
    plano,
    setPlano,
    gerando,
    aplicando,
    erro,
    gerarPlanejamento,
    cancelarGeracao,
    atualizarFases,
    aplicarPlanejamento,
    resetar,
  };
}
