import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  IconAlertTriangle,
  IconBrandGithub,
  IconCheck,
  IconExternalLink,
  IconGitBranch,
  IconGitCommit,
  IconGitPullRequest,
  IconLink,
  IconLinkOff,
  IconLoader2,
  IconRefresh,
  IconSearch,
  IconSettings,
  IconSparkles,
  IconUpload,
} from '@tabler/icons-react';
import { toast } from 'sonner';
import { Button } from '@/componentes/base/botao';
import { Input } from '@/componentes/ui/campo-texto';
import { Label } from '@/componentes/ui/rotulo';
import { Checkbox } from '@/componentes/ui/caixa-selecao';
import { Badge } from '@/componentes/ui/emblema';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/componentes/ui/cartao';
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
import {
  useDesvincularRepositorioGithub,
  useProgressoGithub,
  usePublicarLoteGithub,
  useRepositoriosGithub,
  useSincronizarGithub,
  useStatusIntegracoes,
  useVincularRepositorioGithub,
} from '@/lib/integracoes/hooks/use-github';
import type {
  RepositorioGithub,
  RespostaSincronizarGithub,
} from '@/lib/integracoes/cliente-github';
import type { CartaoComResponsavel, Projeto } from '@/lib/provedor-dados/tipos';
import { cn } from '@/lib/utilitarios';

export interface PainelProgressoGithubProps {
  projeto: Projeto;
  cartoes: CartaoComResponsavel[];
}

function formatarDataCurta(iso?: string | null): string {
  if (!iso) return '';
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return iso;
  return data.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function normalizarRepo(repo: RepositorioGithub) {
  const nome = repo.nome || repo.name || '';
  const nomeCompleto = repo.nome_completo || repo.full_name || `${repo.owner}/${nome}`;
  const branch = repo.branch_padrao || repo.default_branch || 'main';
  const privado = repo.privado ?? repo.private ?? false;
  return {
    id: repo.id,
    owner: repo.owner || nomeCompleto.split('/')[0] || '',
    nome,
    nomeCompleto,
    branch,
    privado,
    url: repo.url || repo.html_url || '',
  };
}

export function PainelProgressoGithub({
  projeto,
  cartoes,
}: PainelProgressoGithubProps) {
  const {
    data: status,
    isLoading: carregandoStatus,
    isError: erroStatus,
    error: detalheErroStatus,
    refetch: recarregarStatus,
  } = useStatusIntegracoes();
  const githubConectado = Boolean(status?.github?.conectado);

  const [buscaRepo, setBuscaRepo] = useState('');
  const [repoSelecionadoKey, setRepoSelecionadoKey] = useState('');
  const [branchPadrao, setBranchPadrao] = useState(
    projeto.github_branch_padrao || 'main'
  );
  const [sincronizarReverso, setSincronizarReverso] = useState(false);
  const [criarWebhook, setCriarWebhook] = useState(false);

  const [milestoneFiltro, setMilestoneFiltro] = useState<string>('todos');
  const [ultimoSync, setUltimoSync] = useState<RespostaSincronizarGithub | null>(
    null
  );

  // Modal publicar lote
  const [modalPublicarAberto, setModalPublicarAberto] = useState(false);
  const [selecionadosIds, setSelecionadosIds] = useState<string[]>([]);

  const { data: progresso, isLoading: carregandoProgresso } =
    useProgressoGithub(projeto.id, githubConectado);

  const vinculado = Boolean(
    progresso?.vinculado ||
      (projeto.github_repo_owner && projeto.github_repo_nome)
  );
  const ownerAtual = progresso?.owner || projeto.github_repo_owner || '';
  const repoAtual = progresso?.repo || projeto.github_repo_nome || '';
  const branchAtual =
    progresso?.branch_padrao || projeto.github_branch_padrao || 'main';
  const repoUrlAtual =
    progresso?.repo_url ||
    projeto.github_repo_url ||
    (ownerAtual && repoAtual
      ? `https://github.com/${ownerAtual}/${repoAtual}`
      : '');

  const { data: dadosRepos, isLoading: carregandoRepos } =
    useRepositoriosGithub(
      { busca: buscaRepo, pagina: 1, limite: 30 },
      githubConectado && !vinculado
    );

  const repositorios = useMemo(
    () => (dadosRepos?.repositorios ?? []).map(normalizarRepo),
    [dadosRepos]
  );

  const { mutateAsync: vincular, isPending: vinculando } =
    useVincularRepositorioGithub(projeto.id);
  const { mutateAsync: desvincular, isPending: desvinculando } =
    useDesvincularRepositorioGithub(projeto.id);
  const { mutateAsync: sincronizar, isPending: sincronizando } =
    useSincronizarGithub(projeto.id);
  const { mutateAsync: publicarLote, isPending: publicandoLote } =
    usePublicarLoteGithub(projeto.id);

  // Tarefas ainda não publicadas no GitHub
  const tarefasSemIssue = useMemo(
    () => cartoes.filter((c) => !c.github_issue_number),
    [cartoes]
  );

  const abrirModalPublicar = () => {
    const idsIa = tarefasSemIssue
      .filter((c) => c.origem === 'ia')
      .map((c) => c.id);
    setSelecionadosIds(
      idsIa.length > 0 ? idsIa : tarefasSemIssue.map((c) => c.id)
    );
    setModalPublicarAberto(true);
  };

  const alternarSelecaoCartao = (id: string) => {
    setSelecionadosIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selecionarTodos = () => {
    if (selecionadosIds.length === tarefasSemIssue.length) {
      setSelecionadosIds([]);
    } else {
      setSelecionadosIds(tarefasSemIssue.map((c) => c.id));
    }
  };

  const lidarComSelecionarRepo = (nomeCompleto: string) => {
    setRepoSelecionadoKey(nomeCompleto);
    const encontrado = repositorios.find((r) => r.nomeCompleto === nomeCompleto);
    if (encontrado?.branch) {
      setBranchPadrao(encontrado.branch);
    }
  };

  const lidarComVincular = async () => {
    const repoEscolhido = repositorios.find(
      (r) => r.nomeCompleto === repoSelecionadoKey
    );
    if (!repoEscolhido) {
      toast.error('Selecione um repositório para vincular.');
      return;
    }

    try {
      await vincular({
        owner: repoEscolhido.owner,
        repo: repoEscolhido.nome,
        branch_padrao: branchPadrao.trim() || repoEscolhido.branch || 'main',
        criar_webhook: criarWebhook,
        sincronizar_status_reverso: sincronizarReverso,
      });
      toast.success(
        `Repositório ${repoEscolhido.nomeCompleto} vinculado ao projeto.`
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Erro ao vincular repositório GitHub.'
      );
    }
  };

  const lidarComDesvincular = async () => {
    try {
      await desvincular();
      setUltimoSync(null);
      toast.success('Repositório desvinculado. Os cartões locais foram mantidos.');
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Erro ao desvincular repositório.'
      );
    }
  };

  const lidarComSincronizar = async (
    estrategia?: 'remoto' | 'local'
  ) => {
    try {
      const resp = await sincronizar({
        estrategia_conflito: estrategia,
      });
      setUltimoSync(resp);
      if (resp.nao_modificado || resp.sem_alteracoes) {
        toast.info('Nenhuma alteração remota encontrada (304 Not Modified).');
      } else {
        toast.success(
          `Sync concluído: ${resp.criadas} criada(s), ${resp.atualizadas} atualizada(s), ${resp.movidas} movida(s).`
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Falha ao sincronizar com GitHub.'
      );
    }
  };

  const lidarComPublicarLote = async () => {
    if (selecionadosIds.length === 0) {
      toast.error('Selecione ao menos uma tarefa para publicar.');
      return;
    }
    try {
      const resp = await publicarLote({ cartao_ids: selecionadosIds });
      const qtd = resp.total_publicadas ?? resp.publicadas?.length ?? 0;
      toast.success(
        `${qtd} tarefa(s) publicada(s) como Issues no GitHub.`
      );
      setModalPublicarAberto(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Erro ao publicar tarefas no GitHub.'
      );
    }
  };

  // Cálculo de métricas (com filtro por milestone)
  const milestones = useMemo(
    () => progresso?.milestones ?? [],
    [progresso?.milestones]
  );
  const metricasExibidas = useMemo(() => {
    if (milestoneFiltro !== 'todos') {
      const ms = milestones.find((m) => m.titulo === milestoneFiltro);
      if (ms) {
        const total = ms.total ?? ms.abertas + ms.concluidas;
        const concluidas = ms.concluidas || 0;
        const abertas = ms.abertas || Math.max(0, total - concluidas);
        const pct =
          ms.percentual ?? (total > 0 ? Math.round((concluidas / total) * 100) : 0);
        return {
          total,
          concluidas,
          emAndamento: 0,
          faltaFinalizar: abertas,
          percentual: pct,
        };
      }
    }

    const total = progresso?.total_issues ?? 0;
    const concluidas = progresso?.concluidas ?? 0;
    const emAndamento = progresso?.em_andamento ?? 0;
    const faltaFinalizar = Math.max(
      0,
      (progresso?.abertas ?? total - concluidas) - emAndamento
    );
    const percentual =
      progresso?.percentual_concluido ??
      (total > 0 ? Math.round((concluidas / total) * 100) : 0);

    return {
      total,
      concluidas,
      emAndamento,
      faltaFinalizar,
      percentual,
    };
  }, [milestoneFiltro, milestones, progresso]);

  if (carregandoStatus) {
    return (
      <Card>
        <CardContent className="py-8 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <IconLoader2 className="size-4 animate-spin" />
          Verificando conexão com o GitHub...
        </CardContent>
      </Card>
    );
  }

  if (erroStatus) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base flex items-center gap-2">
              <IconBrandGithub className="size-5 text-foreground" />
              GitHub & Progresso
            </CardTitle>
            <Badge variant="outline">API indisponível</Badge>
          </div>
          <CardDescription>
            Não foi possível consultar o status da integração na API local (`api_sgdi`).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border border-dashed border-border bg-muted/20 p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                {detalheErroStatus instanceof Error
                  ? detalheErroStatus.message
                  : 'Verifique se a api_sgdi está rodando e com Firebase Admin configurado.'}
              </p>
              <p className="text-xs text-muted-foreground">
                Você também pode revisar suas credenciais em Configurações → Integrações.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => void recarregarStatus()}
                className="gap-1.5"
              >
                <IconRefresh className="size-4" />
                Tentar novamente
              </Button>
              <Link to="/settings?aba=integracoes">
                <Button size="sm" className="gap-1.5">
                  <IconSettings className="size-4" />
                  Configurações
                </Button>
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!githubConectado) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base flex items-center gap-2">
              <IconBrandGithub className="size-5 text-foreground" />
              GitHub & Progresso
            </CardTitle>
            <Badge variant="outline">Desconectado</Badge>
          </div>
          <CardDescription>
            Conecte sua conta GitHub via Fine-grained PAT para vincular um
            repositório a este projeto e acompanhar Issues, PRs e commits.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border border-dashed border-border bg-muted/20 p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                GitHub ainda não configurado na sua conta
              </p>
              <p className="text-xs text-muted-foreground">
                Cole seu Fine-grained PAT em Configurações → Integrações para
                habilitar a sincronização bidirecional.
              </p>
            </div>
            <Link to="/settings?aba=integracoes">
              <Button size="sm" className="gap-1.5">
                <IconSettings className="size-4" />
                Configurar GitHub
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1">
              <CardTitle className="text-base flex items-center gap-2">
                <IconBrandGithub className="size-5 text-foreground" />
                GitHub & Progresso
                {vinculado && (
                  <Badge variant="secondary" className="font-mono text-[11px]">
                    {ownerAtual}/{repoAtual}
                  </Badge>
                )}
              </CardTitle>
              <CardDescription>
                {vinculado
                  ? `Branch padrão: ${branchAtual}${
                      progresso?.atualizado_em
                        ? ` · Último sync: ${formatarDataCurta(progresso.atualizado_em)}`
                        : ''
                    }`
                  : 'Vincule um repositório GitHub para sincronizar Issues, PRs e commits.'}
              </CardDescription>
            </div>

            {vinculado && (
              <div className="flex flex-wrap items-center gap-2">
                {repoUrlAtual && (
                  <a
                    href={repoUrlAtual}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex"
                  >
                    <Button variant="ghost" size="sm" className="gap-1">
                      Abrir Repo
                      <IconExternalLink className="size-3.5" />
                    </Button>
                  </a>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={abrirModalPublicar}
                  disabled={tarefasSemIssue.length === 0}
                  className="gap-1.5"
                >
                  <IconUpload className="size-3.5" />
                  Publicar tarefas ({tarefasSemIssue.length})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => lidarComSincronizar()}
                  disabled={sincronizando}
                  className="gap-1.5"
                >
                  <IconRefresh
                    className={cn('size-3.5', sincronizando && 'animate-spin')}
                  />
                  {sincronizando ? 'Sincronizando...' : 'Sincronizar agora'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={lidarComDesvincular}
                  disabled={desvinculando}
                  className="gap-1.5 text-destructive hover:text-destructive"
                >
                  <IconLinkOff className="size-3.5" />
                  Desvincular
                </Button>
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {!vinculado ? (
            /* Formulário de vínculo de repositório */
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="busca-repo-github" className="text-xs">
                    Buscar repositório
                  </Label>
                  <div className="relative">
                    <IconSearch className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <Input
                      id="busca-repo-github"
                      value={buscaRepo}
                      onChange={(e) => setBuscaRepo(e.target.value)}
                      placeholder="Filtrar por nome..."
                      className="pl-8 h-9 text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="select-repo-github" className="text-xs">
                    Repositório *
                  </Label>
                  <Select
                    value={repoSelecionadoKey}
                    onValueChange={lidarComSelecionarRepo}
                  >
                    <SelectTrigger id="select-repo-github" className="h-9 text-xs">
                      <SelectValue
                        placeholder={
                          carregandoRepos
                            ? 'Carregando repositórios...'
                            : 'Selecione um repositório'
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {repositorios.length === 0 ? (
                        <div className="px-2 py-3 text-xs text-muted-foreground text-center">
                          Nenhum repositório encontrado.
                        </div>
                      ) : (
                        repositorios.map((repo) => (
                          <SelectItem
                            key={repo.id}
                            value={repo.nomeCompleto}
                          >
                            {repo.nomeCompleto}
                            {repo.privado ? ' (privado)' : ''}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="branch-padrao-github"
                    className="text-xs flex items-center gap-1"
                  >
                    <IconGitBranch className="size-3.5" />
                    Branch padrão
                  </Label>
                  <Input
                    id="branch-padrao-github"
                    value={branchPadrao}
                    onChange={(e) => setBranchPadrao(e.target.value)}
                    placeholder="main"
                    className="h-9 text-xs font-mono"
                  />
                </div>

                <div className="space-y-2 pb-1">
                  <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                    <Checkbox
                      checked={sincronizarReverso}
                      onCheckedChange={(v) => setSincronizarReverso(Boolean(v))}
                    />
                    <span>
                      Sincronizar status reverso (mover cartão fecha/atualiza Issue)
                    </span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                    <Checkbox
                      checked={criarWebhook}
                      onCheckedChange={(v) => setCriarWebhook(Boolean(v))}
                    />
                    <span>Criar webhook automático no repositório (opcional)</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  onClick={lidarComVincular}
                  disabled={vinculando || !repoSelecionadoKey}
                  className="gap-1.5"
                >
                  {vinculando ? (
                    <IconLoader2 className="size-3.5 animate-spin" />
                  ) : (
                    <IconLink className="size-3.5" />
                  )}
                  Vincular repositório
                </Button>
              </div>
            </div>
          ) : (
            /* Painel de Progresso + Feed */
            <div className="space-y-5">
              {/* Resumo do último sync + conflitos */}
              {ultimoSync && (
                <div className="rounded-md border border-border bg-muted/30 p-3 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-foreground flex items-center gap-1.5">
                      <IconCheck className="size-3.5 text-emerald-500" />
                      Última sincronização:{' '}
                      <strong>{ultimoSync.criadas}</strong> criada(s),{' '}
                      <strong>{ultimoSync.atualizadas}</strong> atualizada(s),{' '}
                      <strong>{ultimoSync.movidas}</strong> movida(s)
                    </span>
                    {ultimoSync.rate_limit?.restante !== undefined && (
                      <span className="text-muted-foreground">
                        Quota GitHub restante: {ultimoSync.rate_limit.restante}
                      </span>
                    )}
                  </div>

                  {ultimoSync.conflitos.length > 0 && (
                    <div className="rounded border border-amber-500/40 bg-amber-500/10 p-2.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                          <IconAlertTriangle className="size-3.5" />
                          {ultimoSync.conflitos.length} conflito(s) de edição
                          detectado(s)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px]"
                            onClick={() => lidarComSincronizar('remoto')}
                            disabled={sincronizando}
                          >
                            Usar GitHub (remoto)
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px]"
                            onClick={() => lidarComSincronizar('local')}
                            disabled={sincronizando}
                          >
                            Manter SGDI (local)
                          </Button>
                        </div>
                      </div>
                      <ul className="space-y-1 text-[11px] text-muted-foreground">
                        {ultimoSync.conflitos.slice(0, 5).map((c) => (
                          <li
                            key={`${c.cartao_id}-${c.github_issue_number}-${c.campo ?? ''}`}
                          >
                            Issue #{c.github_issue_number}
                            {c.campo ? ` (${c.campo})` : ''}:{' '}
                            {c.motivo || 'Alterado nos dois lados após o último sync.'}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Barra de Progresso + Filtro Milestone */}
              {carregandoProgresso ? (
                <div className="h-24 rounded-md bg-muted/40 animate-pulse" />
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl font-bold text-foreground">
                        {metricasExibidas.percentual}%
                      </span>
                      <span className="text-xs text-muted-foreground">
                        concluído ({metricasExibidas.concluidas} de{' '}
                        {metricasExibidas.total} issues)
                      </span>
                    </div>

                    {milestones.length > 0 && (
                      <div className="w-52">
                        <Select
                          value={milestoneFiltro}
                          onValueChange={setMilestoneFiltro}
                        >
                          <SelectTrigger size="sm" className="h-8 text-xs">
                            <SelectValue placeholder="Filtrar por Milestone" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="todos">
                              Todas as Milestones
                            </SelectItem>
                            {milestones.map((ms) => {
                              const totalMs =
                                ms.total ?? ms.abertas + ms.concluidas;
                              return (
                                <SelectItem key={ms.titulo} value={ms.titulo}>
                                  {ms.titulo} ({ms.concluidas}/{totalMs})
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>

                  {/* Barra visual */}
                  <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.max(0, metricasExibidas.percentual))}%`,
                      }}
                    />
                  </div>

                  {/* Contadores */}
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-md border border-border bg-background/60 p-2.5">
                      <div className="text-lg font-semibold text-emerald-600 dark:text-emerald-400">
                        {metricasExibidas.concluidas}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Feito
                      </div>
                    </div>
                    <div className="rounded-md border border-border bg-background/60 p-2.5">
                      <div className="text-lg font-semibold text-amber-600 dark:text-amber-400">
                        {metricasExibidas.emAndamento}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Em andamento
                      </div>
                    </div>
                    <div className="rounded-md border border-border bg-background/60 p-2.5">
                      <div className="text-lg font-semibold text-foreground">
                        {metricasExibidas.faltaFinalizar}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Falta finalizar
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Feed 2 colunas: Últimos Commits + PRs Recentes */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-border">
                {/* Últimos Commits */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <IconGitCommit className="size-4 text-primary" />
                    Últimos Commits ({progresso?.ultimos_commits?.length ?? 0})
                  </h4>
                  {!progresso?.ultimos_commits?.length ? (
                    <p className="text-xs text-muted-foreground py-3">
                      Nenhum commit sincronizado ainda.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {progresso.ultimos_commits.slice(0, 6).map((commit) => (
                        <li
                          key={commit.sha}
                          className="rounded-md border border-border/70 bg-background/50 px-2.5 py-2 text-xs flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <a
                              href={commit.url}
                              target="_blank"
                              rel="noreferrer"
                              className="font-medium text-foreground hover:text-primary line-clamp-1"
                            >
                              {commit.mensagem}
                            </a>
                            <p className="text-[11px] text-muted-foreground">
                              {commit.autor} · {formatarDataCurta(commit.data)}
                            </p>
                          </div>
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                            {commit.sha.slice(0, 7)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* PRs Recentes */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <IconGitPullRequest className="size-4 text-primary" />
                    PRs Recentes ({progresso?.prs_recentes?.length ?? 0})
                  </h4>
                  {!progresso?.prs_recentes?.length ? (
                    <p className="text-xs text-muted-foreground py-3">
                      Nenhum Pull Request sincronizado ainda.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {progresso.prs_recentes.slice(0, 6).map((pr) => {
                        const estado = pr.merged ? 'merged' : pr.estado;
                        return (
                          <li
                            key={pr.numero}
                            className="rounded-md border border-border/70 bg-background/50 px-2.5 py-2 text-xs flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <a
                                href={pr.url}
                                target="_blank"
                                rel="noreferrer"
                                className="font-medium text-foreground hover:text-primary line-clamp-1"
                              >
                                #{pr.numero} {pr.titulo}
                              </a>
                              <p className="text-[11px] text-muted-foreground">
                                {pr.autor}
                                {pr.atualizado_em
                                  ? ` · ${formatarDataCurta(pr.atualizado_em)}`
                                  : ''}
                              </p>
                            </div>
                            <span
                              className={cn(
                                'text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0',
                                estado === 'merged'
                                  ? 'bg-purple-500/15 text-purple-600 dark:text-purple-400'
                                  : estado === 'open'
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-muted text-muted-foreground'
                              )}
                            >
                              {estado === 'merged'
                                ? 'Merged'
                                : estado === 'open'
                                  ? 'Aberto'
                                  : 'Fechado'}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal Publicar tarefas no GitHub */}
      <Dialog open={modalPublicarAberto} onOpenChange={setModalPublicarAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <IconBrandGithub className="size-5" />
              Publicar tarefas no GitHub
            </DialogTitle>
            <DialogDescription>
              Selecione as tarefas deste projeto que ainda não possuem Issue no
              repositório <strong>{ownerAtual}/{repoAtual}</strong>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={selecionarTodos}
                className="text-primary hover:underline font-medium cursor-pointer"
              >
                {selecionadosIds.length === tarefasSemIssue.length
                  ? 'Desmarcar todas'
                  : 'Selecionar todas'}
              </button>
              <span className="text-muted-foreground">
                {selecionadosIds.length} de {tarefasSemIssue.length} selecionada(s)
              </span>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
              {tarefasSemIssue.map((cartao) => {
                const marcado = selecionadosIds.includes(cartao.id);
                return (
                  <label
                    key={cartao.id}
                    className={cn(
                      'flex items-start gap-2.5 rounded-md border p-2.5 text-xs cursor-pointer transition-colors',
                      marcado
                        ? 'border-primary/40 bg-primary/5'
                        : 'border-border hover:bg-muted/40'
                    )}
                  >
                    <Checkbox
                      checked={marcado}
                      onCheckedChange={() => alternarSelecaoCartao(cartao.id)}
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-foreground">
                          {cartao.titulo || cartao.title}
                        </span>
                        {cartao.origem === 'ia' && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/25 text-[10px] font-medium">
                            <IconSparkles className="size-2.5" />
                            ✨ IA
                          </span>
                        )}
                      </div>
                      {cartao.descricao && (
                        <p className="text-[11px] text-muted-foreground line-clamp-1">
                          {cartao.descricao}
                        </p>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setModalPublicarAberto(false)}
              disabled={publicandoLote}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={lidarComPublicarLote}
              disabled={publicandoLote || selecionadosIds.length === 0}
              className="gap-1.5"
            >
              {publicandoLote ? (
                <IconLoader2 className="size-3.5 animate-spin" />
              ) : (
                <IconUpload className="size-3.5" />
              )}
              Publicar ({selecionadosIds.length})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
