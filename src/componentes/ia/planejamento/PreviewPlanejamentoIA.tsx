import {
  IconAlertCircle,
  IconArrowLeft,
  IconCheck,
  IconPlus,
  IconRefresh,
  IconSparkles,
} from '@tabler/icons-react';
import { Button } from '@/componentes/base/botao';
import { Checkbox } from '@/componentes/ui/caixa-selecao';
import type { ColunaConfigProjeto } from '@/integracoes/firebase/tipos';
import type { Projeto } from '@/lib/provedor-dados/tipos';
import {
  calcularHorasTotaisPlano,
  contarTarefasPlano,
} from '@/lib/ia/aplicar-planejamento-ia';
import type {
  FasePlanejadaIa,
  SaidaPlanejarProjeto,
  TarefaPlanejadaIa,
} from '@/lib/ia/tipos-ia';
import { EditorTarefaPreview } from './EditorTarefaPreview';
import { ResumoViabilidadeIA } from './ResumoViabilidadeIA';

export interface PreviewPlanejamentoIAProps {
  projeto: Projeto;
  plano: SaidaPlanejarProjeto;
  colunasProjeto: ColunaConfigProjeto[];
  atualizarHorasProjeto: boolean;
  aoMudarAtualizarHorasProjeto: (valor: boolean) => void;
  aplicando: boolean;
  erroMensagem?: string | null;
  aoAtualizarFases: (
    atualizador: (fasesAtuais: FasePlanejadaIa[]) => FasePlanejadaIa[]
  ) => void;
  aoVoltarContexto: () => void;
  aoRegerar: () => void;
  aoAplicar: () => void;
}

export function PreviewPlanejamentoIA({
  projeto,
  plano,
  colunasProjeto,
  atualizarHorasProjeto,
  aoMudarAtualizarHorasProjeto,
  aplicando,
  erroMensagem,
  aoAtualizarFases,
  aoVoltarContexto,
  aoRegerar,
  aoAplicar,
}: PreviewPlanejamentoIAProps) {
  const totalTarefas = contarTarefasPlano(plano);
  const horasTotais = calcularHorasTotaisPlano(plano.fases);
  const colunaPadrao = colunasProjeto[0]?.id ?? 'todo';

  const atualizarTarefa = (
    faseIdx: number,
    tarefaIdx: number,
    tarefaAtualizada: TarefaPlanejadaIa
  ) => {
    aoAtualizarFases((fases) =>
      fases.map((fase, fIdx) =>
        fIdx !== faseIdx
          ? fase
          : {
              ...fase,
              tarefas: fase.tarefas.map((t, tIdx) =>
                tIdx === tarefaIdx ? tarefaAtualizada : t
              ),
            }
      )
    );
  };

  const removerTarefa = (faseIdx: number, tarefaIdx: number) => {
    aoAtualizarFases((fases) =>
      fases.map((fase, fIdx) =>
        fIdx !== faseIdx
          ? fase
          : {
              ...fase,
              tarefas: fase.tarefas.filter((_, tIdx) => tIdx !== tarefaIdx),
            }
      )
    );
  };

  const adicionarTarefaNaFase = (faseIdx: number) => {
    aoAtualizarFases((fases) =>
      fases.map((fase, fIdx) =>
        fIdx !== faseIdx
          ? fase
          : {
              ...fase,
              tarefas: [
                ...fase.tarefas,
                {
                  titulo: 'Nova tarefa',
                  descricao: '',
                  prioridade: 'medium',
                  complexidade: 'medium',
                  horas_estimadas: 2,
                  data_vencimento: fase.data_marco_sugerida ?? null,
                  coluna_inicial: colunaPadrao,
                  checklist_titulo: 'Critérios de Entrega',
                  subtarefas: [],
                },
              ],
            }
      )
    );
  };

  return (
    <div className="space-y-4">
      {/* Resumo executivo */}
      {plano.resumo_executivo && (
        <div className="rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm text-foreground space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
            <IconSparkles className="size-3.5" />
            Resumo Executivo Sugerido
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {plano.resumo_executivo}
          </p>
        </div>
      )}

      {/* Viabilidade e Radar de Rentabilidade */}
      <ResumoViabilidadeIA
        projeto={projeto}
        horasTotaisPlanejadas={horasTotais}
        viabilidadePrazo={plano.viabilidade_prazo}
      />

      {/* Lista editável de fases e tarefas */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">
            Fases e Tarefas ({plano.fases.length} fases · {totalTarefas}{' '}
            tarefa(s))
          </h3>
          <span className="text-xs text-muted-foreground">
            Revise, edite ou remova antes de salvar no Kanban
          </span>
        </div>

        <div className="space-y-3">
          {plano.fases.map((fase, faseIdx) => (
            <section
              key={`${fase.ordem}-${faseIdx}`}
              className="rounded-lg border border-border bg-muted/30 p-3 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-foreground">
                    Fase {fase.ordem}: {fase.nome}
                  </h4>
                  {fase.objetivo && (
                    <p className="text-xs text-muted-foreground">
                      {fase.objetivo}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {fase.data_marco_sugerida && (
                    <span className="text-xs px-2 py-0.5 rounded bg-background border border-border text-muted-foreground">
                      Marco: {fase.data_marco_sugerida}
                    </span>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs gap-1"
                    onClick={() => adicionarTarefaNaFase(faseIdx)}
                  >
                    <IconPlus className="size-3.5" />
                    Tarefa
                  </Button>
                </div>
              </div>

              {fase.tarefas.length === 0 ? (
                <p className="text-xs text-muted-foreground italic py-2">
                  Nenhuma tarefa nesta fase.
                </p>
              ) : (
                <div className="space-y-2">
                  {fase.tarefas.map((tarefa, tarefaIdx) => (
                    <EditorTarefaPreview
                      key={tarefaIdx}
                      tarefa={tarefa}
                      indice={tarefaIdx}
                      colunasProjeto={colunasProjeto}
                      aoAtualizar={(tAtualizada) =>
                        atualizarTarefa(faseIdx, tarefaIdx, tAtualizada)
                      }
                      aoRemover={() => removerTarefa(faseIdx, tarefaIdx)}
                    />
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      </div>

      {/* Riscos e premissas */}
      {plano.riscos_e_premissas.length > 0 && (
        <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <IconAlertCircle className="size-3.5 text-amber-600" />
            Riscos e Premissas Identificados
          </div>
          <ul className="list-disc list-inside space-y-1 text-xs text-muted-foreground">
            {plano.riscos_e_premissas.map((risco, idx) => (
              <li key={idx}>{risco}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Opção de atualizar horas estimadas do projeto */}
      <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer rounded-md border border-border bg-muted/20 px-3 py-2">
        <Checkbox
          checked={atualizarHorasProjeto}
          onCheckedChange={(v) => aoMudarAtualizarHorasProjeto(Boolean(v))}
        />
        <span>
          Atualizar <strong>horas estimadas do projeto</strong> somando as{' '}
          <strong>{horasTotais}h</strong> planejadas pela IA
        </span>
      </label>

      {erroMensagem && (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {erroMensagem}
        </div>
      )}

      {/* Rodapé de ações */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={aoVoltarContexto}
            disabled={aplicando}
            className="gap-1.5"
          >
            <IconArrowLeft className="size-4" />
            Ajustar contexto
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={aoRegerar}
            disabled={aplicando}
            className="gap-1.5"
          >
            <IconRefresh className="size-4" />
            Regerar
          </Button>
        </div>

        <Button
          type="button"
          onClick={aoAplicar}
          disabled={aplicando || totalTarefas === 0}
          className="gap-1.5"
        >
          <IconCheck className="size-4" />
          {aplicando
            ? 'Aplicando no Kanban...'
            : `Aplicar no Projeto (${totalTarefas} tarefa${totalTarefas === 1 ? '' : 's'})`}
        </Button>
      </div>
    </div>
  );
}
