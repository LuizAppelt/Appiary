import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  IconUsers,
  IconPlus,
  IconSearch,
  IconMail,
  IconPhone,
  IconBuilding,
  IconBriefcase,
  IconPencil,
  IconTrash,
  IconArrowRight,
} from '@tabler/icons-react';
import { Button } from '@/componentes/base/botao';
import { Input } from '@/componentes/ui/campo-texto';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/componentes/ui/dialogo-alerta';
import { useDataProvider } from '@/lib/provedor-dados';
import type { Cliente } from '@/lib/provedor-dados/tipos';
import type { StatusCliente } from '@/integracoes/firebase/tipos';
import { cn } from '@/lib/utilitarios';
import { DialogoCliente } from './dialogo-cliente';
import './clientes.css';

type FiltroStatus = StatusCliente | 'todos';

const FILTROS_STATUS: ReadonlyArray<{ valor: FiltroStatus; label: string }> = [
  { valor: 'todos', label: 'Todos' },
  { valor: 'lead', label: 'Leads' },
  { valor: 'ativo', label: 'Ativos' },
  { valor: 'pausado', label: 'Pausados' },
  { valor: 'arquivado', label: 'Arquivados' },
];

const LABEL_STATUS: Record<StatusCliente, string> = {
  lead: 'Lead',
  ativo: 'Ativo',
  pausado: 'Pausado',
  arquivado: 'Arquivado',
};

export default function PaginaClientes() {
  const { useClientes, useProjetos, useExcluirCliente } = useDataProvider();
  const [statusFiltro, setStatusFiltro] = useState<FiltroStatus>('todos');
  const [busca, setBusca] = useState('');

  const { data: todosClientes = [], isLoading } = useClientes();
  const { data: projetos = [] } = useProjetos();
  const { mutateAsync: excluirCliente, isPending: excluindo } =
    useExcluirCliente();

  const [dialogoAberto, setDialogoAberto] = useState(false);
  const [clienteEdicao, setClienteEdicao] = useState<Cliente | null>(null);
  const [clienteExclusao, setClienteExclusao] = useState<Cliente | null>(null);

  const projetosPorCliente = useMemo(() => {
    const mapa: Record<string, number> = {};
    for (const p of projetos) {
      mapa[p.id_cliente] = (mapa[p.id_cliente] ?? 0) + 1;
    }
    return mapa;
  }, [projetos]);

  const contagemPorStatus = useMemo(() => {
    const mapa: Record<FiltroStatus, number> = {
      todos: todosClientes.length,
      lead: 0,
      ativo: 0,
      pausado: 0,
      arquivado: 0,
    };
    for (const c of todosClientes) {
      if (c.status in mapa) {
        mapa[c.status] += 1;
      }
    }
    return mapa;
  }, [todosClientes]);

  const clientesFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return todosClientes.filter((c) => {
      if (statusFiltro !== 'todos' && c.status !== statusFiltro) return false;
      if (!termo) return true;
      return (
        c.nome.toLowerCase().includes(termo) ||
        c.email.toLowerCase().includes(termo) ||
        (c.empresa ?? '').toLowerCase().includes(termo) ||
        (c.documento ?? '').toLowerCase().includes(termo)
      );
    });
  }, [todosClientes, statusFiltro, busca]);

  const abrirCriar = () => {
    setClienteEdicao(null);
    setDialogoAberto(true);
  };

  const abrirEditar = (cliente: Cliente) => {
    setClienteEdicao(cliente);
    setDialogoAberto(true);
  };

  const confirmarExclusao = async () => {
    if (!clienteExclusao) return;
    try {
      await excluirCliente(clienteExclusao.id);
    } finally {
      setClienteExclusao(null);
    }
  };

  return (
    <div className="fms-page-container">
      {/* Cabeçalho */}
      <div className="fms-page-header">
        <div>
          <h1 className="fms-page-title flex items-center gap-2">
            <IconUsers className="size-6 text-primary" />
            Clientes
          </h1>
          <p className="fms-page-subtitle">
            Gerencie sua carteira de clientes, leads, projetos vinculados e histórico comercial.
          </p>
        </div>

        <Button onClick={abrirCriar} className="gap-1.5 self-start md:self-auto">
          <IconPlus className="size-4" />
          Novo Cliente
        </Button>
      </div>

      {/* Filtros e Busca */}
      <div className="fms-toolbar">
        <div className="fms-filter-pills" role="tablist" aria-label="Filtrar por status">
          {FILTROS_STATUS.map((f) => (
            <button
              key={f.valor}
              type="button"
              onClick={() => setStatusFiltro(f.valor)}
              className={cn(
                'fms-filter-pill',
                statusFiltro === f.valor && 'ativo'
              )}
            >
              <span>{f.label}</span>
              <span className="text-xs opacity-75">
                ({contagemPorStatus[f.valor]})
              </span>
            </button>
          ))}
        </div>

        <div className="fms-search-wrapper">
          <IconSearch className="size-4 fms-search-icon" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome, empresa ou e-mail..."
            className="pl-9"
          />
        </div>
      </div>

      {/* Listagem */}
      {isLoading ? (
        <div className="fms-cards-grid">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="fms-cliente-card animate-pulse"
              style={{ minHeight: '11rem' }}
            />
          ))}
        </div>
      ) : clientesFiltrados.length === 0 ? (
        <div className="fms-empty-state">
          <IconUsers className="size-10 text-muted-foreground opacity-60" />
          <div>
            <h2 className="text-base font-semibold text-foreground">
              {todosClientes.length === 0
                ? 'Nenhum cliente cadastrado ainda'
                : 'Nenhum cliente encontrado com os filtros atuais'}
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {todosClientes.length === 0
                ? 'Cadastre seu primeiro cliente para começar a organizar projetos e contratos.'
                : 'Tente limpar a busca ou selecionar outro status.'}
            </p>
          </div>
          {todosClientes.length === 0 && (
            <Button onClick={abrirCriar} className="gap-1.5 mt-1">
              <IconPlus className="size-4" />
              Cadastrar primeiro cliente
            </Button>
          )}
        </div>
      ) : (
        <div className="fms-cards-grid">
          {clientesFiltrados.map((cliente) => {
            const qtdProjetos = projetosPorCliente[cliente.id] ?? 0;
            return (
              <article key={cliente.id} className="fms-cliente-card">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to={`/clientes/${cliente.id}`}
                        className="text-base font-semibold text-foreground hover:text-primary transition-colors block truncate"
                      >
                        {cliente.nome}
                      </Link>
                      {cliente.empresa && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5 truncate">
                          <IconBuilding className="size-3.5 shrink-0" />
                          <span className="truncate">{cliente.empresa}</span>
                        </p>
                      )}
                    </div>
                    <span
                      className={cn(
                        'fms-status-badge',
                        `fms-status-${cliente.status}`
                      )}
                    >
                      {LABEL_STATUS[cliente.status] ?? cliente.status}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-muted-foreground">
                    <p className="flex items-center gap-1.5 truncate">
                      <IconMail className="size-3.5 shrink-0" />
                      <span className="truncate">{cliente.email}</span>
                    </p>
                    {cliente.telefone && (
                      <p className="flex items-center gap-1.5 truncate">
                        <IconPhone className="size-3.5 shrink-0" />
                        <span className="truncate">{cliente.telefone}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-border gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <IconBriefcase className="size-3.5 text-primary" />
                    {qtdProjetos}{' '}
                    {qtdProjetos === 1 ? 'projeto' : 'projetos'}
                  </span>

                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => abrirEditar(cliente)}
                      title="Editar cliente"
                      aria-label={`Editar ${cliente.nome}`}
                    >
                      <IconPencil className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => setClienteExclusao(cliente)}
                      title="Excluir cliente"
                      aria-label={`Excluir ${cliente.nome}`}
                    >
                      <IconTrash className="size-4" />
                    </Button>
                    <Link to={`/clientes/${cliente.id}`}>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1 text-xs"
                      >
                        Abrir
                        <IconArrowRight className="size-3.5" />
                      </Button>
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Criar/Editar */}
      <DialogoCliente
        aberto={dialogoAberto}
        aoMudarAberto={setDialogoAberto}
        clienteEdicao={clienteEdicao}
      />

      {/* Confirmação de Exclusão */}
      <AlertDialog
        open={Boolean(clienteExclusao)}
        onOpenChange={(open) => {
          if (!open) setClienteExclusao(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir cliente?</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir{' '}
              <strong>{clienteExclusao?.nome}</strong>? Esta ação não pode ser
              desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={excluindo}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmarExclusao}
              disabled={excluindo}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {excluindo ? 'Excluindo...' : 'Excluir cliente'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
