import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  IconBriefcase,
  IconCalendar,
  IconClock,
  IconPlus,
  IconSearch,
  IconUser,
  IconArrowRight,
} from '@tabler/icons-react';
import { Button } from '@/componentes/base/botao';
import { Input } from '@/componentes/ui/campo-texto';
import { Progress } from '@/componentes/ui/barra-progresso';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/componentes/ui/menu-selecao';
import { useDataProvider } from '@/lib/provedor-dados';
import {
  calcularRentabilidadeProjeto,
  formatarHoras,
  formatarMoedaBRL,
} from '@/lib/rentabilidade';
import { formatarDataBR } from '@/lib/interpolador-template';
import type { StatusProjeto } from '@/integracoes/firebase/tipos';
import { cn } from '@/lib/utilitarios';
import { DialogoNovoProjeto } from './dialogo-novo-projeto';
import { SeloRentabilidade } from './selo-rentabilidade';
import {
  LABEL_STATUS_PROJETO,
  LABEL_TIPO_COBRANCA,
  STATUS_PROJETO_OPCOES,
} from './constantes-projetos';
import '../clientes/clientes.css';
import './projetos.css';

type FiltroStatusProjeto = StatusProjeto | 'todos';

export default function PaginaProjetos() {
  const navegar = useNavigate();
  const { useProjetos, useClientes, useCards, useRegistrosTempo } =
    useDataProvider();

  const { data: projetos = [], isLoading } = useProjetos();
  const { data: clientes = [] } = useClientes();
  const { data: cartoes = [] } = useCards();
  const { data: registrosTempo = [] } = useRegistrosTempo();

  const [statusFiltro, setStatusFiltro] =
    useState<FiltroStatusProjeto>('todos');
  const [clienteFiltro, setClienteFiltro] = useState<string>('todos');
  const [busca, setBusca] = useState('');
  const [modalNovoAberto, setModalNovoAberto] = useState(false);

  const mapaClientes = useMemo(() => {
    const mapa = new Map<string, { nome: string; empresa?: string | null }>();
    for (const c of clientes) {
      mapa.set(c.id, { nome: c.nome, empresa: c.empresa });
    }
    return mapa;
  }, [clientes]);

  const projetosEnriquecidos = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    return projetos
      .filter((p) => {
        if (statusFiltro !== 'todos' && p.status !== statusFiltro) return false;
        if (clienteFiltro !== 'todos' && p.id_cliente !== clienteFiltro)
          return false;
        if (!termo) return true;
        const nomeCliente =
          mapaClientes.get(p.id_cliente)?.nome.toLowerCase() ?? '';
        return (
          p.titulo.toLowerCase().includes(termo) ||
          p.descricao.toLowerCase().includes(termo) ||
          nomeCliente.includes(termo)
        );
      })
      .map((projeto) => {
        const cartoesProjeto = cartoes.filter(
          (c) => c.id_projeto === projeto.id
        );
        const idsCartoes = new Set(cartoesProjeto.map((c) => c.id));
        const registrosProjeto = registrosTempo.filter(
          (r) => r.id_projeto === projeto.id || idsCartoes.has(r.id_cartao)
        );

        const totalTarefas = cartoesProjeto.length;
        const concluidas = cartoesProjeto.filter(
          (c) =>
            c.coluna === 'completed' ||
            c.coluna === 'done' ||
            c.column === 'completed'
        ).length;
        const progressoPct =
          totalTarefas > 0 ? Math.round((concluidas / totalTarefas) * 100) : 0;

        const rentabilidade = calcularRentabilidadeProjeto(
          projeto,
          cartoesProjeto,
          registrosProjeto
        );

        return {
          projeto,
          cliente: mapaClientes.get(projeto.id_cliente) ?? null,
          totalTarefas,
          concluidas,
          progressoPct,
          rentabilidade,
        };
      });
  }, [
    projetos,
    cartoes,
    registrosTempo,
    mapaClientes,
    statusFiltro,
    clienteFiltro,
    busca,
  ]);

  return (
    <div className="fms-page-container">
      {/* Cabeçalho */}
      <div className="fms-page-header">
        <div>
          <h1 className="fms-page-title flex items-center gap-2">
            <IconBriefcase className="size-6 text-primary" />
            Projetos
          </h1>
          <p className="fms-page-subtitle">
            Acompanhe progresso de tarefas, prazos e o Radar de Rentabilidade de cada projeto.
          </p>
        </div>

        <Button
          onClick={() => setModalNovoAberto(true)}
          className="gap-1.5 self-start md:self-auto"
        >
          <IconPlus className="size-4" />
          Novo Projeto
        </Button>
      </div>

      {/* Filtros */}
      <div className="fms-toolbar">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-44">
            <Select
              value={statusFiltro}
              onValueChange={(v) => setStatusFiltro(v as FiltroStatusProjeto)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os status</SelectItem>
                {STATUS_PROJETO_OPCOES.map((op) => (
                  <SelectItem key={op.valor} value={op.valor}>
                    {op.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="w-52">
            <Select value={clienteFiltro} onValueChange={setClienteFiltro}>
              <SelectTrigger>
                <SelectValue placeholder="Cliente" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os clientes</SelectItem>
                {clientes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="fms-search-wrapper">
          <IconSearch className="size-4 fms-search-icon" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar projeto ou cliente..."
            className="pl-9"
          />
        </div>
      </div>

      {/* Grid de Projetos */}
      {isLoading ? (
        <div className="fms-cards-grid">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="fms-projeto-card animate-pulse"
              style={{ minHeight: '14rem' }}
            />
          ))}
        </div>
      ) : projetosEnriquecidos.length === 0 ? (
        <div className="fms-empty-state">
          <IconBriefcase className="size-10 text-muted-foreground opacity-60" />
          <div>
            <h2 className="text-base font-semibold text-foreground">
              {projetos.length === 0
                ? 'Nenhum projeto criado ainda'
                : 'Nenhum projeto encontrado para estes filtros'}
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {projetos.length === 0
                ? 'Crie um projeto do zero ou use um template pronto com colunas e tarefas.'
                : 'Tente alterar os filtros de status, cliente ou busca.'}
            </p>
          </div>
          {projetos.length === 0 && (
            <Button
              onClick={() => setModalNovoAberto(true)}
              className="gap-1.5 mt-1"
            >
              <IconPlus className="size-4" />
              Criar primeiro projeto
            </Button>
          )}
        </div>
      ) : (
        <div className="fms-cards-grid">
          {projetosEnriquecidos.map(
            ({
              projeto,
              cliente,
              totalTarefas,
              concluidas,
              progressoPct,
              rentabilidade,
            }) => (
              <article key={projeto.id} className="fms-projeto-card">
                <div className="space-y-3">
                  {/* Topo: Título + Selo Rentabilidade */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to={`/projetos/${projeto.id}`}
                        className="text-base font-semibold text-foreground hover:text-primary transition-colors block truncate"
                      >
                        {projeto.titulo}
                      </Link>
                      <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5 truncate">
                        <IconUser className="size-3.5 shrink-0" />
                        <span className="truncate">
                          {cliente
                            ? cliente.empresa
                              ? `${cliente.nome} · ${cliente.empresa}`
                              : cliente.nome
                            : 'Cliente não vinculado'}
                        </span>
                      </p>
                    </div>

                    <SeloRentabilidade
                      status={rentabilidade.status_saude}
                      motivo={rentabilidade.motivos_alerta.join(' | ')}
                    />
                  </div>

                  {/* Badges de status e cobrança */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        'fms-proj-status-badge',
                        `fms-proj-status-${projeto.status}`
                      )}
                    >
                      {LABEL_STATUS_PROJETO[projeto.status] ?? projeto.status}
                    </span>
                    <span className="text-xs text-muted-foreground px-2 py-0.5 rounded-full border border-border">
                      {LABEL_TIPO_COBRANCA[projeto.tipo_cobranca]}
                    </span>
                  </div>

                  {/* Barra de Progresso de Tarefas */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        Tarefas ({concluidas}/{totalTarefas})
                      </span>
                      <span className="font-semibold text-foreground">
                        {progressoPct}%
                      </span>
                    </div>
                    <Progress value={progressoPct} />
                  </div>

                  {/* Métricas Financeiras & Prazo */}
                  <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                    <div>
                      <span className="text-muted-foreground block">
                        Valor contratado
                      </span>
                      <span className="font-semibold text-foreground">
                        {formatarMoedaBRL(projeto.valor_total)}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">
                        Valor/hora real
                      </span>
                      <span className="font-semibold text-foreground">
                        {formatarMoedaBRL(rentabilidade.valor_hora_real)}/h
                      </span>
                    </div>
                  </div>
                </div>

                {/* Rodapé */}
                <div className="flex items-center justify-between pt-3 border-t border-border text-xs text-muted-foreground gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="inline-flex items-center gap-1 truncate">
                      <IconCalendar className="size-3.5 shrink-0" />
                      {projeto.data_entrega
                        ? formatarDataBR(projeto.data_entrega) ??
                          projeto.data_entrega
                        : 'Sem prazo'}
                    </span>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      <IconClock className="size-3.5" />
                      {formatarHoras(rentabilidade.horas_realizadas)}
                      {projeto.horas_estimadas > 0 &&
                        ` / ${formatarHoras(projeto.horas_estimadas)}`}
                    </span>
                  </div>

                  <Link to={`/projetos/${projeto.id}`}>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2.5 text-xs gap-1"
                    >
                      Hub
                      <IconArrowRight className="size-3.5" />
                    </Button>
                  </Link>
                </div>
              </article>
            )
          )}
        </div>
      )}

      {/* Modal Novo Projeto (Do Zero ou Template) */}
      <DialogoNovoProjeto
        aberto={modalNovoAberto}
        aoMudarAberto={setModalNovoAberto}
        aoSalvar={(novoId) => navegar(`/projetos/${novoId}`)}
      />
    </div>
  );
}
