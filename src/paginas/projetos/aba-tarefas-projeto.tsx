import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  IconAlertTriangle,
  IconBrandGithub,
  IconClock,
  IconColumns,
  IconExternalLink,
  IconLayoutKanban,
  IconList,
  IconLoader2,
  IconPlus,
  IconSparkles,
  IconTrash,
} from '@tabler/icons-react';
import { toast } from 'sonner';
import { Button } from '@/componentes/base/botao';
import { Input } from '@/componentes/ui/campo-texto';
import { Label } from '@/componentes/ui/rotulo';
import { Checkbox } from '@/componentes/ui/caixa-selecao';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/componentes/ui/dialogo';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/componentes/ui/menu-selecao';
import { useDataProvider } from '@/lib/provedor-dados';
import type {
  CartaoComResponsavel,
  Projeto,
} from '@/lib/provedor-dados/tipos';
import type { ColunaConfigProjeto } from '@/integracoes/firebase/tipos';
import type { Prioridade } from '@/tipos/quadro';
import { ModalPlanejamentoIA } from '@/componentes/ia/planejamento/ModalPlanejamentoIA';
import { usePublicarCartaoGithub } from '@/lib/integracoes/hooks/use-github';
import { cn } from '@/lib/utilitarios';

const COLUNAS_PADRAO: ColunaConfigProjeto[] = [
  { id: 'todo', label: 'A Fazer', icon: 'circle-dashed' },
  { id: 'in_progress', label: 'Em Andamento', icon: 'loader' },
  { id: 'review', label: 'Em Revisão', icon: 'eye' },
  { id: 'completed', label: 'Concluído', icon: 'circle-check' },
];

const LABEL_PRIORIDADE: Record<string, string> = {
  high: 'Alta',
  medium: 'Média',
  low: 'Baixa',
};

function slugifyColuna(texto: string): string {
  const base = texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return base || `coluna_${Date.now().toString(36)}`;
}

export interface AbaTarefasProjetoProps {
  projeto: Projeto;
  cartoes: CartaoComResponsavel[];
}

export function AbaTarefasProjeto({
  projeto,
  cartoes,
}: AbaTarefasProjetoProps) {
  const { useClientes, useCreateCard, useUpdateCard, useAtualizarProjeto } =
    useDataProvider();
  const { data: clientes = [] } = useClientes();
  const { mutate: criarCartao, isPending: criandoCartao } = useCreateCard();
  const { mutate: atualizarCartao } = useUpdateCard();
  const { mutateAsync: atualizarProjeto, isPending: salvandoColunas } =
    useAtualizarProjeto();
  const { mutateAsync: publicarCartaoGithub } = usePublicarCartaoGithub(
    projeto.id
  );
  const [publicandoCartaoId, setPublicandoCartaoId] = useState<string | null>(
    null
  );

  const projetoTemRepoGithub = Boolean(
    projeto.github_repo_owner && projeto.github_repo_nome
  );

  const lidarComPublicarCartao = async (cartao: CartaoComResponsavel) => {
    setPublicandoCartaoId(cartao.id);
    try {
      const resp = await publicarCartaoGithub(cartao.id);
      toast.success(
        `Issue #${resp.github_issue_number} criada no GitHub para "${cartao.titulo || cartao.title}".`
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Erro ao publicar tarefa no GitHub.'
      );
    } finally {
      setPublicandoCartaoId(null);
    }
  };

  const [visao, setVisao] = useState<'kanban' | 'lista'>('kanban');
  const [novaTarefaAberta, setNovaTarefaAberta] = useState(false);
  const [editorColunasAberto, setEditorColunasAberto] = useState(false);
  const [planejamentoIaAberto, setPlanejamentoIaAberto] = useState(false);

  const clienteDoProjeto = useMemo(
    () => clientes.find((c) => c.id === projeto.id_cliente) ?? null,
    [clientes, projeto.id_cliente]
  );

  // Form nova tarefa
  const [tituloTarefa, setTituloTarefa] = useState('');
  const [descricaoTarefa, setDescricaoTarefa] = useState('');
  const [colunaTarefa, setColunaTarefa] = useState('');
  const [prioridadeTarefa, setPrioridadeTarefa] =
    useState<Prioridade>('medium');
  const [horasTarefa, setHorasTarefa] = useState('2');
  const [foraEscopoTarefa, setForaEscopoTarefa] = useState(false);

  // Editor de colunas
  const colunasProjeto = useMemo<ColunaConfigProjeto[]>(
    () =>
      projeto.colunas_config && projeto.colunas_config.length > 0
        ? projeto.colunas_config
        : COLUNAS_PADRAO,
    [projeto.colunas_config]
  );

  const [colunasRascunho, setColunasRascunho] = useState<ColunaConfigProjeto[]>(
    []
  );
  const [novoNomeColuna, setNovoNomeColuna] = useState('');

  const abrirNovaTarefa = (colunaId?: string) => {
    setTituloTarefa('');
    setDescricaoTarefa('');
    setColunaTarefa(colunaId || colunasProjeto[0]?.id || 'todo');
    setPrioridadeTarefa('medium');
    setHorasTarefa('2');
    setForaEscopoTarefa(false);
    setNovaTarefaAberta(true);
  };

  const abrirEditorColunas = () => {
    setColunasRascunho(colunasProjeto.map((c) => ({ ...c })));
    setNovoNomeColuna('');
    setEditorColunasAberto(true);
  };

  const criarTarefaProjeto = (e: FormEvent) => {
    e.preventDefault();
    if (!tituloTarefa.trim()) return;

    const colunaDestino = colunaTarefa || colunasProjeto[0]?.id || 'todo';
    const qtdNaColuna = cartoes.filter(
      (c) => (c.coluna ?? c.column) === colunaDestino
    ).length;

    criarCartao({
      titulo: tituloTarefa.trim(),
      descricao: descricaoTarefa.trim(),
      id_projeto: projeto.id,
      coluna: colunaDestino,
      prioridade: prioridadeTarefa,
      horas_estimadas: Math.max(0, Number(horasTarefa) || 0),
      fora_escopo: foraEscopoTarefa,
      origem: 'manual',
      posicao: qtdNaColuna,
    });
    setNovaTarefaAberta(false);
  };

  const moverCartaoColuna = (cartaoId: string, novaColuna: string) => {
    atualizarCartao(cartaoId, { coluna: novaColuna, column: novaColuna });
  };

  const alternarForaEscopo = (cartao: CartaoComResponsavel) => {
    atualizarCartao(cartao.id, { fora_escopo: !cartao.fora_escopo });
  };

  const adicionarColunaRascunho = () => {
    const label = novoNomeColuna.trim();
    if (!label) return;
    let id = slugifyColuna(label);
    if (colunasRascunho.some((c) => c.id === id)) {
      id = `${id}_${colunasRascunho.length + 1}`;
    }
    setColunasRascunho((prev) => [
      ...prev,
      { id, label, icon: 'circle-dashed' },
    ]);
    setNovoNomeColuna('');
  };

  const renomearColunaRascunho = (index: number, novoLabel: string) => {
    setColunasRascunho((prev) =>
      prev.map((c, idx) => (idx === index ? { ...c, label: novoLabel } : c))
    );
  };

  const removerColunaRascunho = (index: number) => {
    if (colunasRascunho.length <= 1) return;
    setColunasRascunho((prev) => prev.filter((_, idx) => idx !== index));
  };

  const salvarColunas = async () => {
    const limpas = colunasRascunho
      .map((c) => ({ ...c, label: c.label.trim() }))
      .filter((c) => c.label.length > 0);
    if (limpas.length === 0) return;

    await atualizarProjeto({
      id: projeto.id,
      dados: { colunas_config: limpas },
    });
    setEditorColunasAberto(false);
  };

  const cartoesPorColuna = useMemo(() => {
    const mapa = new Map<string, CartaoComResponsavel[]>();
    for (const col of colunasProjeto) {
      mapa.set(col.id, []);
    }
    const primeiraId = colunasProjeto[0]?.id ?? 'todo';
    for (const cartao of cartoes) {
      const colId = String(cartao.coluna ?? cartao.column ?? primeiraId);
      const lista = mapa.get(colId) ?? mapa.get(primeiraId);
      if (lista) {
        lista.push(cartao);
      }
    }
    return mapa;
  }, [cartoes, colunasProjeto]);

  const mapaLabelColuna = useMemo(() => {
    const mapa: Record<string, string> = {};
    for (const col of colunasProjeto) {
      mapa[col.id] = col.label;
    }
    return mapa;
  }, [colunasProjeto]);

  return (
    <div className="space-y-4">
      {/* Barra de ações */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant={visao === 'kanban' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setVisao('kanban')}
            className="gap-1.5"
          >
            <IconLayoutKanban className="size-4" />
            Kanban
          </Button>
          <Button
            type="button"
            variant={visao === 'lista' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setVisao('lista')}
            className="gap-1.5"
          >
            <IconList className="size-4" />
            Lista
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPlanejamentoIaAberto(true)}
            className="gap-1.5"
          >
            <IconSparkles className="size-4 text-primary" />
            Planejar com IA
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={abrirEditorColunas}
            className="gap-1.5"
          >
            <IconColumns className="size-4" />
            Colunas ({colunasProjeto.length})
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => abrirNovaTarefa()}
            className="gap-1.5"
          >
            <IconPlus className="size-4" />
            Nova Tarefa
          </Button>
        </div>
      </div>

      {/* Empty-state com atalho para Planejar com IA */}
      {cartoes.length === 0 && (
        <div className="rounded-lg border border-dashed border-primary/35 bg-primary/5 px-4 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-foreground flex items-center gap-1.5">
              <IconSparkles className="size-4 text-primary" />
              Comece o backlog em segundos com IA
            </p>
            <p className="text-xs text-muted-foreground">
              Gere fases, tarefas estimadas e checklists a partir da descrição
              do projeto e revise tudo antes de aplicar.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => setPlanejamentoIaAberto(true)}
            className="gap-1.5"
          >
            <IconSparkles className="size-4" />
            Planejar com IA
          </Button>
        </div>
      )}

      {/* Visão Kanban */}
      {visao === 'kanban' ? (
        <div className="fms-kanban-board">
          {colunasProjeto.map((col) => {
            const lista = cartoesPorColuna.get(col.id) ?? [];
            return (
              <section key={col.id} className="fms-kanban-col">
                <div className="fms-kanban-col-header">
                  <div className="flex items-center gap-2 min-w-0">
                    <h3 className="text-sm font-semibold truncate">
                      {col.label}
                    </h3>
                    <span className="text-xs px-1.5 py-0.5 rounded-full bg-background border border-border text-muted-foreground">
                      {lista.length}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => abrirNovaTarefa(col.id)}
                    title={`Adicionar tarefa em ${col.label}`}
                    aria-label={`Adicionar tarefa em ${col.label}`}
                  >
                    <IconPlus className="size-3.5" />
                  </Button>
                </div>

                {lista.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6 px-2">
                    Nenhuma tarefa nesta coluna.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {lista.map((cartao) => (
                      <article
                        key={cartao.id}
                        className={cn(
                          'fms-kanban-card',
                          cartao.fora_escopo && 'fora-escopo'
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={`/board/${cartao.id}`}
                            className="text-sm font-medium text-foreground hover:text-primary transition-colors leading-snug"
                          >
                            {cartao.titulo || cartao.title}
                          </Link>
                          <Link
                            to={`/board/${cartao.id}`}
                            title="Abrir detalhes da tarefa"
                            className="text-muted-foreground hover:text-foreground shrink-0"
                          >
                            <IconExternalLink className="size-3.5" />
                          </Link>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="px-1.5 py-0.5 rounded bg-secondary text-secondary-foreground font-medium">
                            {LABEL_PRIORIDADE[
                              cartao.prioridade ?? cartao.priority ?? 'medium'
                            ] ?? 'Média'}
                          </span>
                          {Number(cartao.horas_estimadas ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-1 text-muted-foreground">
                              <IconClock className="size-3" />
                              {cartao.horas_estimadas}h
                            </span>
                          )}
                          {cartao.origem === 'ia' && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/25 font-medium"
                              title="Tarefa criada com auxílio da IA"
                            >
                              ✨ IA
                            </span>
                          )}
                          {cartao.github_issue_number ? (
                            <a
                              href={cartao.github_issue_url || '#'}
                              target="_blank"
                              rel="noreferrer"
                              title={`GitHub Issue #${cartao.github_issue_number} (${cartao.github_issue_state === 'closed' ? 'Fechada' : 'Aberta'})`}
                              className={cn(
                                'inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono font-medium border transition-colors hover:opacity-80',
                                cartao.github_issue_state === 'closed'
                                  ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30'
                                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                              )}
                            >
                              <IconBrandGithub className="size-3" />#
                              {cartao.github_issue_number}
                            </a>
                          ) : projetoTemRepoGithub ? (
                            <button
                              type="button"
                              onClick={() => lidarComPublicarCartao(cartao)}
                              disabled={publicandoCartaoId === cartao.id}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-border text-muted-foreground hover:text-foreground hover:border-foreground/40 transition-colors cursor-pointer disabled:opacity-50"
                              title="Publicar esta tarefa como Issue no GitHub"
                            >
                              {publicandoCartaoId === cartao.id ? (
                                <IconLoader2 className="size-3 animate-spin" />
                              ) : (
                                <IconBrandGithub className="size-3" />
                              )}
                              Publicar no GitHub
                            </button>
                          ) : null}
                          {cartao.fora_escopo && (
                            <span className="fms-scope-badge">
                              <IconAlertTriangle className="size-3" />
                              Fora do escopo
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
                          <Select
                            value={String(cartao.coluna ?? cartao.column ?? col.id)}
                            onValueChange={(novaCol) =>
                              moverCartaoColuna(cartao.id, novaCol)
                            }
                          >
                            <SelectTrigger size="sm" className="w-32">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {colunasProjeto.map((cOp) => (
                                <SelectItem key={cOp.id} value={cOp.id}>
                                  {cOp.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>

                          <button
                            type="button"
                            onClick={() => alternarForaEscopo(cartao)}
                            className={cn(
                              'text-xs px-2 py-1 rounded border transition-colors cursor-pointer',
                              cartao.fora_escopo
                                ? 'border-destructive/40 bg-destructive/10 text-destructive font-medium'
                                : 'border-border text-muted-foreground hover:text-foreground'
                            )}
                            title="Marcar ou desmarcar como fora do escopo contratado"
                          >
                            {cartao.fora_escopo ? 'No escopo' : 'Fora escopo'}
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        /* Visão Lista */
        <div className="fms-table-wrap">
          {cartoes.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              Nenhuma tarefa vinculada a este projeto ainda.
            </div>
          ) : (
            <table className="fms-table">
              <thead>
                <tr>
                  <th>Tarefa</th>
                  <th>Coluna</th>
                  <th>Prioridade</th>
                  <th>Estimativa</th>
                  <th>Escopo</th>
                  <th className="text-right">Detalhes</th>
                </tr>
              </thead>
              <tbody>
                {cartoes.map((cartao) => {
                  const colAtual = String(
                    cartao.coluna ?? cartao.column ?? colunasProjeto[0]?.id ?? 'todo'
                  );
                  return (
                    <tr key={cartao.id}>
                      <td className="font-medium">
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/board/${cartao.id}`}
                            className="hover:text-primary transition-colors"
                          >
                            {cartao.titulo || cartao.title}
                          </Link>
                          {cartao.origem === 'ia' && (
                            <span
                              className="inline-flex items-center gap-0.5 text-[11px] px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/25 font-medium"
                              title="Tarefa criada com auxílio da IA"
                            >
                              ✨ IA
                            </span>
                          )}
                          {cartao.github_issue_number ? (
                            <a
                              href={cartao.github_issue_url || '#'}
                              target="_blank"
                              rel="noreferrer"
                              title={`GitHub Issue #${cartao.github_issue_number} (${cartao.github_issue_state === 'closed' ? 'Fechada' : 'Aberta'})`}
                              className={cn(
                                'inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded font-mono font-medium border transition-colors hover:opacity-80',
                                cartao.github_issue_state === 'closed'
                                  ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30'
                                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                              )}
                            >
                              <IconBrandGithub className="size-3" />#
                              {cartao.github_issue_number}
                            </a>
                          ) : projetoTemRepoGithub ? (
                            <button
                              type="button"
                              onClick={() => lidarComPublicarCartao(cartao)}
                              disabled={publicandoCartaoId === cartao.id}
                              className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded border border-border text-muted-foreground hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {publicandoCartaoId === cartao.id ? (
                                <IconLoader2 className="size-3 animate-spin" />
                              ) : (
                                <IconBrandGithub className="size-3" />
                              )}
                              Publicar no GitHub
                            </button>
                          ) : null}
                        </div>
                      </td>
                      <td>
                        <Select
                          value={colAtual}
                          onValueChange={(novaCol) =>
                            moverCartaoColuna(cartao.id, novaCol)
                          }
                        >
                          <SelectTrigger size="sm" className="w-36">
                            <SelectValue>
                              {mapaLabelColuna[colAtual] ?? colAtual}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            {colunasProjeto.map((cOp) => (
                              <SelectItem key={cOp.id} value={cOp.id}>
                                {cOp.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                      <td>
                        {LABEL_PRIORIDADE[
                          cartao.prioridade ?? cartao.priority ?? 'medium'
                        ] ?? 'Média'}
                      </td>
                      <td>
                        {Number(cartao.horas_estimadas ?? 0) > 0
                          ? `${cartao.horas_estimadas}h`
                          : '—'}
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => alternarForaEscopo(cartao)}
                          className={cn(
                            'text-xs px-2.5 py-1 rounded-full border transition-colors cursor-pointer',
                            cartao.fora_escopo
                              ? 'border-destructive/40 bg-destructive/10 text-destructive font-semibold'
                              : 'border-border text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {cartao.fora_escopo ? 'Fora do escopo' : 'Dentro do escopo'}
                        </button>
                      </td>
                      <td className="text-right">
                        <Link to={`/board/${cartao.id}`}>
                          <Button variant="ghost" size="sm" className="gap-1">
                            Abrir
                            <IconExternalLink className="size-3.5" />
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Modal Nova Tarefa vinculada ao Projeto */}
      <Dialog open={novaTarefaAberta} onOpenChange={setNovaTarefaAberta}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Nova Tarefa no Projeto</DialogTitle>
            <DialogDescription>
              A tarefa será criada já vinculada a <strong>{projeto.titulo}</strong>.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={criarTarefaProjeto} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="tarefa-titulo">Título *</Label>
              <Input
                id="tarefa-titulo"
                value={tituloTarefa}
                onChange={(e) => setTituloTarefa(e.target.value)}
                placeholder="Ex.: Implementar página de checkout"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tarefa-desc">Descrição</Label>
              <Input
                id="tarefa-desc"
                value={descricaoTarefa}
                onChange={(e) => setDescricaoTarefa(e.target.value)}
                placeholder="Detalhes opcionais..."
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="tarefa-coluna">Coluna</Label>
                <Select value={colunaTarefa} onValueChange={setColunaTarefa}>
                  <SelectTrigger id="tarefa-coluna">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {colunasProjeto.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tarefa-prioridade">Prioridade</Label>
                <Select
                  value={prioridadeTarefa}
                  onValueChange={(v) => setPrioridadeTarefa(v as Prioridade)}
                >
                  <SelectTrigger id="tarefa-prioridade">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="high">Alta</SelectItem>
                    <SelectItem value="medium">Média</SelectItem>
                    <SelectItem value="low">Baixa</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tarefa-horas">Horas est.</Label>
                <Input
                  id="tarefa-horas"
                  type="number"
                  min="0"
                  step="0.5"
                  value={horasTarefa}
                  onChange={(e) => setHorasTarefa(e.target.value)}
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm cursor-pointer pt-1">
              <Checkbox
                checked={foraEscopoTarefa}
                onCheckedChange={(v) => setForaEscopoTarefa(Boolean(v))}
              />
              <span>Marcar como Fora do escopo (alerta no Radar de Rentabilidade)</span>
            </label>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setNovaTarefaAberta(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={criandoCartao}>
                {criandoCartao ? 'Criando...' : 'Criar tarefa'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Editor de Colunas Customizáveis */}
      <Dialog open={editorColunasAberto} onOpenChange={setEditorColunasAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Personalizar Colunas do Projeto</DialogTitle>
            <DialogDescription>
              Adicione, renomeie ou remova colunas do fluxo Kanban deste projeto.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {colunasRascunho.map((col, idx) => (
              <div key={col.id} className="flex items-center gap-2">
                <Input
                  value={col.label}
                  onChange={(e) => renomearColunaRascunho(idx, e.target.value)}
                  aria-label={`Nome da coluna ${idx + 1}`}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="shrink-0 text-destructive hover:text-destructive"
                  onClick={() => removerColunaRascunho(idx)}
                  disabled={colunasRascunho.length <= 1}
                  title="Remover coluna"
                  aria-label={`Remover coluna ${col.label}`}
                >
                  <IconTrash className="size-4" />
                </Button>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-2 pt-2 border-t border-border">
            <Input
              value={novoNomeColuna}
              onChange={(e) => setNovoNomeColuna(e.target.value)}
              placeholder="Nome da nova coluna (ex.: QA / Homologação)"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  adicionarColunaRascunho();
                }
              }}
            />
            <Button
              type="button"
              variant="outline"
              onClick={adicionarColunaRascunho}
              className="shrink-0 gap-1"
            >
              <IconPlus className="size-4" />
              Adicionar
            </Button>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditorColunasAberto(false)}
              disabled={salvandoColunas}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={salvarColunas}
              disabled={salvandoColunas}
            >
              {salvandoColunas ? 'Salvando...' : 'Salvar colunas'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Planejamento de Projeto com IA */}
      <ModalPlanejamentoIA
        aberto={planejamentoIaAberto}
        aoMudarAberto={setPlanejamentoIaAberto}
        projeto={projeto}
        cliente={clienteDoProjeto}
        cartoesExistentes={cartoes}
      />
    </div>
  );
}
