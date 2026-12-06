import { useEffect, useMemo, useRef, useState } from 'react';
import { IconSparkles } from '@tabler/icons-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/componentes/ui/dialogo';
import type { ColunaConfigProjeto } from '@/integracoes/firebase/tipos';
import type {
  CartaoComResponsavel,
  Cliente,
  Projeto,
} from '@/lib/provedor-dados/tipos';
import type { ResultadoAplicarPlanejamentoIa } from '@/lib/ia/aplicar-planejamento-ia';
import { usePlanejamentoIa } from '@/lib/ia/hooks/use-planejamento-ia';
import type { EntradaPlanejarProjeto } from '@/lib/ia/tipos-ia';
import { EstadoGeracaoIA } from './EstadoGeracaoIA';
import { FormularioContextoIA } from './FormularioContextoIA';
import { PreviewPlanejamentoIA } from './PreviewPlanejamentoIA';

const COLUNAS_PADRAO: ColunaConfigProjeto[] = [
  { id: 'todo', label: 'A Fazer', icon: 'circle-dashed' },
  { id: 'in_progress', label: 'Em Andamento', icon: 'loader' },
  { id: 'review', label: 'Em Revisão', icon: 'eye' },
  { id: 'completed', label: 'Concluído', icon: 'circle-check' },
];

export interface ModalPlanejamentoIAProps {
  aberto: boolean;
  aoMudarAberto: (aberto: boolean) => void;
  projeto: Projeto;
  cliente?: Cliente | null;
  cartoesExistentes?: CartaoComResponsavel[];
  aoAplicar?: (resultado: ResultadoAplicarPlanejamentoIa) => void;
}

export function ModalPlanejamentoIA({
  aberto,
  aoMudarAberto,
  projeto,
  cliente = null,
  cartoesExistentes = [],
  aoAplicar,
}: ModalPlanejamentoIAProps) {
  const {
    plano,
    gerando,
    aplicando,
    erro,
    gerarPlanejamento,
    cancelarGeracao,
    atualizarFases,
    aplicarPlanejamento,
    resetar,
  } = usePlanejamentoIa();

  const [atualizarHorasProjeto, setAtualizarHorasProjeto] = useState(true);
  const ultimaEntradaRef = useRef<EntradaPlanejarProjeto | null>(null);

  const colunasProjeto = useMemo<ColunaConfigProjeto[]>(
    () =>
      projeto.colunas_config && projeto.colunas_config.length > 0
        ? projeto.colunas_config
        : COLUNAS_PADRAO,
    [projeto.colunas_config]
  );

  const posicaoInicialPorColuna = useMemo(() => {
    const mapa: Record<string, number> = {};
    for (const c of cartoesExistentes) {
      const colId = String(c.coluna ?? c.column ?? colunasProjeto[0]?.id ?? 'todo');
      mapa[colId] = (mapa[colId] ?? 0) + 1;
    }
    return mapa;
  }, [cartoesExistentes, colunasProjeto]);

  useEffect(() => {
    if (!aberto) {
      resetar();
      ultimaEntradaRef.current = null;
      setAtualizarHorasProjeto(true);
    }
  }, [aberto, resetar]);

  const lidarComGerar = async (entrada: EntradaPlanejarProjeto) => {
    ultimaEntradaRef.current = entrada;
    await gerarPlanejamento(entrada);
  };

  const lidarComRegerar = async () => {
    if (!ultimaEntradaRef.current) return;
    await gerarPlanejamento(ultimaEntradaRef.current);
  };

  const lidarComAplicar = async () => {
    const resultado = await aplicarPlanejamento({
      idProjeto: projeto.id,
      tituloProjeto: projeto.titulo,
      colunasProjeto,
      posicaoInicialPorColuna,
      atualizarHorasProjeto,
      horasExistentesProjeto: Number(projeto.horas_estimadas ?? 0),
    });

    if (resultado) {
      aoAplicar?.(resultado);
      aoMudarAberto(false);
    }
  };

  const lidarComFechar = (proximoEstado: boolean) => {
    if (!proximoEstado && gerando) {
      cancelarGeracao();
    }
    aoMudarAberto(proximoEstado);
  };

  return (
    <Dialog open={aberto} onOpenChange={lidarComFechar}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <IconSparkles className="size-5 text-primary" />
            Planejar Projeto com IA
          </DialogTitle>
          <DialogDescription>
            Quebre o escopo em fases, tarefas estimadas e checklists prontas
            para o Kanban — tudo 100% editável antes de salvar.
          </DialogDescription>
        </DialogHeader>

        {gerando ? (
          <EstadoGeracaoIA
            tituloProjeto={projeto.titulo}
            aoCancelar={cancelarGeracao}
          />
        ) : plano ? (
          <PreviewPlanejamentoIA
            projeto={projeto}
            plano={plano}
            colunasProjeto={colunasProjeto}
            atualizarHorasProjeto={atualizarHorasProjeto}
            aoMudarAtualizarHorasProjeto={setAtualizarHorasProjeto}
            aplicando={aplicando}
            erroMensagem={erro?.message ?? null}
            aoAtualizarFases={atualizarFases}
            aoVoltarContexto={resetar}
            aoRegerar={lidarComRegerar}
            aoAplicar={lidarComAplicar}
          />
        ) : (
          <FormularioContextoIA
            projeto={projeto}
            nomeCliente={cliente?.nome ?? 'Cliente'}
            empresaCliente={cliente?.empresa ?? null}
            colunasProjeto={colunasProjeto}
            erroMensagem={erro?.message ?? null}
            desabilitado={gerando}
            aoGerar={lidarComGerar}
            aoCancelar={() => aoMudarAberto(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
