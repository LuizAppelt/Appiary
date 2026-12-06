import { useState } from 'react';
import {
  IconChevronDown,
  IconChevronUp,
  IconListCheck,
  IconPlus,
  IconTrash,
  IconX,
} from '@tabler/icons-react';
import { Button } from '@/componentes/base/botao';
import { Input } from '@/componentes/ui/campo-texto';
import { Textarea } from '@/componentes/ui/area-texto';
import { Label } from '@/componentes/ui/rotulo';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/componentes/ui/menu-selecao';
import type { ColunaConfigProjeto } from '@/integracoes/firebase/tipos';
import type {
  ComplexidadeTarefaIa,
  PrioridadeTarefaIa,
  TarefaPlanejadaIa,
} from '@/lib/ia/tipos-ia';

export interface EditorTarefaPreviewProps {
  tarefa: TarefaPlanejadaIa;
  indice: number;
  colunasProjeto: ColunaConfigProjeto[];
  aoAtualizar: (tarefaAtualizada: TarefaPlanejadaIa) => void;
  aoRemover: () => void;
}

const LABELS_PRIORIDADE: Record<PrioridadeTarefaIa, string> = {
  high: 'Alta',
  medium: 'Média',
  low: 'Baixa',
};

const LABELS_COMPLEXIDADE: Record<ComplexidadeTarefaIa, string> = {
  low: 'Baixa (2h)',
  medium: 'Média (4h)',
  high: 'Alta (8h)',
  'very-high': 'Muito Alta (16h)',
};

export function EditorTarefaPreview({
  tarefa,
  indice,
  colunasProjeto,
  aoAtualizar,
  aoRemover,
}: EditorTarefaPreviewProps) {
  const [expandida, setExpandida] = useState(false);
  const [novaSubtarefa, setNovaSubtarefa] = useState('');

  const atualizarCampo = <K extends keyof TarefaPlanejadaIa>(
    campo: K,
    valor: TarefaPlanejadaIa[K]
  ) => {
    aoAtualizar({ ...tarefa, [campo]: valor });
  };

  const atualizarSubtarefa = (subIdx: number, valor: string) => {
    const novas = tarefa.subtarefas.map((item, i) =>
      i === subIdx ? valor : item
    );
    atualizarCampo('subtarefas', novas);
  };

  const removerSubtarefa = (subIdx: number) => {
    atualizarCampo(
      'subtarefas',
      tarefa.subtarefas.filter((_, i) => i !== subIdx)
    );
  };

  const adicionarSubtarefa = () => {
    const texto = novaSubtarefa.trim();
    if (!texto) return;
    atualizarCampo('subtarefas', [...tarefa.subtarefas, texto]);
    setNovaSubtarefa('');
  };

  return (
    <div className="rounded-md border border-border bg-background p-3 space-y-2.5">
      {/* Linha compacta principal */}
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-center gap-2">
            <Input
              value={tarefa.titulo}
              onChange={(e) => atualizarCampo('titulo', e.target.value)}
              aria-label={`Título da tarefa ${indice + 1}`}
              placeholder="Título da tarefa"
              className="h-8 text-sm font-medium"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Select
              value={tarefa.prioridade}
              onValueChange={(v) =>
                atualizarCampo('prioridade', v as PrioridadeTarefaIa)
              }
            >
              <SelectTrigger
                size="sm"
                className="w-28 h-7 text-xs"
                aria-label={`Prioridade da tarefa ${indice + 1}`}
              >
                <SelectValue>{LABELS_PRIORIDADE[tarefa.prioridade]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="high">Alta</SelectItem>
                <SelectItem value="medium">Média</SelectItem>
                <SelectItem value="low">Baixa</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={tarefa.complexidade}
              onValueChange={(v) =>
                atualizarCampo('complexidade', v as ComplexidadeTarefaIa)
              }
            >
              <SelectTrigger
                size="sm"
                className="w-36 h-7 text-xs"
                aria-label={`Complexidade da tarefa ${indice + 1}`}
              >
                <SelectValue>
                  {LABELS_COMPLEXIDADE[tarefa.complexidade]}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Baixa (2h)</SelectItem>
                <SelectItem value="medium">Média (4h)</SelectItem>
                <SelectItem value="high">Alta (8h)</SelectItem>
                <SelectItem value="very-high">Muito Alta (16h)</SelectItem>
              </SelectContent>
            </Select>

            <div className="inline-flex items-center gap-1">
              <Input
                type="number"
                min="0"
                max="1000"
                step="0.5"
                value={String(tarefa.horas_estimadas)}
                onChange={(e) =>
                  atualizarCampo(
                    'horas_estimadas',
                    Math.max(0, Number(e.target.value) || 0)
                  )
                }
                aria-label={`Horas estimadas da tarefa ${indice + 1}`}
                className="w-20 h-7 text-xs"
              />
              <span className="text-muted-foreground">h</span>
            </div>

            <Input
              type="date"
              value={tarefa.data_vencimento ?? ''}
              onChange={(e) =>
                atualizarCampo('data_vencimento', e.target.value || null)
              }
              aria-label={`Prazo da tarefa ${indice + 1}`}
              className="w-36 h-7 text-xs"
            />

            <span className="inline-flex items-center gap-1 text-muted-foreground ml-auto">
              <IconListCheck className="size-3.5" />
              {tarefa.subtarefas.length} subitem(ns)
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => setExpandida((v) => !v)}
            aria-label={
              expandida
                ? `Recolher detalhes da tarefa ${indice + 1}`
                : `Expandir detalhes da tarefa ${indice + 1}`
            }
            title={expandida ? 'Recolher detalhes' : 'Editar descrição e checklist'}
          >
            {expandida ? (
              <IconChevronUp className="size-4" />
            ) : (
              <IconChevronDown className="size-4" />
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive hover:text-destructive"
            onClick={aoRemover}
            aria-label={`Remover tarefa ${tarefa.titulo || indice + 1}`}
            title="Remover tarefa do plano"
          >
            <IconTrash className="size-4" />
          </Button>
        </div>
      </div>

      {/* Área expandida: descrição, coluna e checklist */}
      {expandida && (
        <div className="pt-2 border-t border-border space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <Label className="text-xs">Coluna inicial no Kanban</Label>
              <Select
                value={tarefa.coluna_inicial}
                onValueChange={(v) => atualizarCampo('coluna_inicial', v)}
              >
                <SelectTrigger size="sm" className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {colunasProjeto.map((col) => (
                    <SelectItem key={col.id} value={col.id}>
                      {col.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Título da checklist</Label>
              <Input
                value={tarefa.checklist_titulo}
                onChange={(e) =>
                  atualizarCampo('checklist_titulo', e.target.value)
                }
                placeholder="Critérios de Entrega"
                className="h-8 text-xs"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Descrição da tarefa</Label>
            <Textarea
              value={tarefa.descricao}
              onChange={(e) => atualizarCampo('descricao', e.target.value)}
              rows={2}
              className="text-xs"
              placeholder="Detalhes técnicos e critérios de aceite..."
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Subtarefas (Checklist)</Label>
            <div className="space-y-1.5">
              {tarefa.subtarefas.map((sub, subIdx) => (
                <div key={subIdx} className="flex items-center gap-1.5">
                  <Input
                    value={sub}
                    onChange={(e) => atualizarSubtarefa(subIdx, e.target.value)}
                    aria-label={`Subtarefa ${subIdx + 1} da tarefa ${indice + 1}`}
                    className="h-7 text-xs"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => removerSubtarefa(subIdx)}
                    aria-label={`Remover subtarefa ${subIdx + 1}`}
                  >
                    <IconX className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-1.5 pt-1">
              <Input
                value={novaSubtarefa}
                onChange={(e) => setNovaSubtarefa(e.target.value)}
                placeholder="Adicionar novo item à checklist..."
                className="h-7 text-xs"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    adicionarSubtarefa();
                  }
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs gap-1 shrink-0"
                onClick={adicionarSubtarefa}
              >
                <IconPlus className="size-3.5" />
                Item
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
