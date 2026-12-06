import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  IconArrowLeft,
  IconCalendar,
  IconChartBar,
  IconCoin,
  IconFileDescription,
  IconFolder,
  IconLayoutKanban,
  IconPencil,
  IconPlug,
  IconTrash,
  IconUser,
} from '@tabler/icons-react';
import { Button } from '@/componentes/base/botao';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/componentes/ui/abas';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/componentes/ui/menu-selecao';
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
import {
  calcularRentabilidadeProjeto,
  formatarMoedaBRL,
} from '@/lib/rentabilidade';
import { formatarDataBR } from '@/lib/interpolador-template';
import type { StatusProjeto } from '@/integracoes/firebase/tipos';
import { DialogoNovoProjeto } from './dialogo-novo-projeto';
import { SeloRentabilidade } from './selo-rentabilidade';
import {
  LABEL_TIPO_COBRANCA,
  STATUS_PROJETO_OPCOES,
} from './constantes-projetos';
import { AbaTarefasProjeto } from './aba-tarefas-projeto';
import { AbaRentabilidadeTempo } from './aba-rentabilidade-tempo';
import { AbaContratosProjeto } from './aba-contratos-projeto';
import { AbaArquivosProjeto } from './aba-arquivos-projeto';
import { AbaIntegracoesProjeto } from './aba-integracoes-projeto';
import '../clientes/clientes.css';
import './projetos.css';

export default function PaginaHubProjeto() {
  const { projetoId = '' } = useParams<{ projetoId: string }>();
  const navegar = useNavigate();
  const {
    useProjeto,
    useCliente,
    useCards,
    useRegistrosTempo,
    useAtualizarProjeto,
    useExcluirProjeto,
  } = useDataProvider();

  const { data: projeto, isLoading } = useProjeto(projetoId);
  const { data: cliente } = useCliente(projeto?.id_cliente ?? '');
  const { data: todosCartoes = [] } = useCards();
  const { data: registrosProjeto = [] } = useRegistrosTempo({
    idProjeto: projetoId,
  });
  const { mutate: atualizarProjeto } = useAtualizarProjeto();
  const { mutateAsync: excluirProjeto, isPending: excluindo } =
    useExcluirProjeto();

  const [editarAberto, setEditarAberto] = useState(false);
  const [excluirAberto, setExcluirAberto] = useState(false);

  const cartoesProjeto = useMemo(
    () => todosCartoes.filter((c) => c.id_projeto === projetoId),
    [todosCartoes, projetoId]
  );

  const rentabilidade = useMemo(() => {
    if (!projeto) return null;
    return calcularRentabilidadeProjeto(
      projeto,
      cartoesProjeto,
      registrosProjeto
    );
  }, [projeto, cartoesProjeto, registrosProjeto]);

  if (isLoading) {
    return (
      <div className="fms-page-container">
        <div className="h-28 rounded-lg border bg-card animate-pulse" />
        <div className="h-80 rounded-lg border bg-card animate-pulse" />
      </div>
    );
  }

  if (!projeto || !rentabilidade) {
    return (
      <div className="fms-page-container">
        <div className="fms-empty-state">
          <h2 className="text-base font-semibold">Projeto não encontrado</h2>
          <p className="text-sm text-muted-foreground">
            O projeto solicitado pode ter sido excluído ou não pertence à sua conta.
          </p>
          <Link to="/projetos">
            <Button variant="outline" className="gap-1.5">
              <IconArrowLeft className="size-4" />
              Voltar para Projetos
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const lidarComMudancaStatus = (novoStatus: StatusProjeto) => {
    atualizarProjeto({
      id: projeto.id,
      dados: { status: novoStatus },
    });
  };

  const confirmarExclusao = async () => {
    await excluirProjeto(projeto.id);
    navegar('/projetos');
  };

  return (
    <div className="fms-page-container">
      {/* Voltar */}
      <div>
        <Link
          to="/projetos"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <IconArrowLeft className="size-4" />
          Voltar para Projetos
        </Link>
      </div>

      {/* Cabeçalho Executivo */}
      <header className="rounded-lg border border-border bg-card p-5 space-y-4">
        <div className="fms-page-header">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="fms-page-title">{projeto.titulo}</h1>
              <SeloRentabilidade
                status={rentabilidade.status_saude}
                motivo={rentabilidade.motivos_alerta.join(' | ')}
              />
            </div>

            {projeto.descricao && (
              <p className="text-sm text-muted-foreground max-w-2xl">
                {projeto.descricao}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="w-40">
              <Select
                value={projeto.status}
                onValueChange={(v) => lidarComMudancaStatus(v as StatusProjeto)}
              >
                <SelectTrigger size="sm" className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_PROJETO_OPCOES.map((op) => (
                    <SelectItem key={op.valor} value={op.valor}>
                      {op.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEditarAberto(true)}
              className="gap-1.5 h-9"
            >
              <IconPencil className="size-4" />
              Editar
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9 text-destructive hover:text-destructive"
              onClick={() => setExcluirAberto(true)}
              title="Excluir projeto"
              aria-label="Excluir projeto"
            >
              <IconTrash className="size-4" />
            </Button>
          </div>
        </div>

        {/* Meta strip */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 border-t border-border text-sm">
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <IconUser className="size-4 text-primary" />
            <span>Cliente:</span>
            {cliente ? (
              <Link
                to={`/clientes/${cliente.id}`}
                className="font-semibold text-foreground hover:text-primary transition-colors"
              >
                {cliente.nome}
              </Link>
            ) : (
              <span className="font-medium text-foreground">—</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-muted-foreground">
            <IconCoin className="size-4 text-primary" />
            <span>{LABEL_TIPO_COBRANCA[projeto.tipo_cobranca]}:</span>
            <span className="font-semibold text-foreground">
              {formatarMoedaBRL(projeto.valor_total)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-muted-foreground">
            <IconCalendar className="size-4 text-primary" />
            <span>Prazo:</span>
            <span className="font-semibold text-foreground">
              {projeto.data_entrega
                ? formatarDataBR(projeto.data_entrega) ?? projeto.data_entrega
                : 'Sem prazo definido'}
            </span>
          </div>
        </div>
      </header>

      {/* 5 Abas do Hub do Projeto */}
      <Tabs defaultValue="tarefas" className="w-full">
        <TabsList className="flex flex-wrap h-auto gap-1 justify-start">
          <TabsTrigger value="tarefas" className="gap-1.5">
            <IconLayoutKanban className="size-4" />
            Tarefas ({cartoesProjeto.length})
          </TabsTrigger>
          <TabsTrigger value="rentabilidade" className="gap-1.5">
            <IconChartBar className="size-4" />
            Rentabilidade & Tempo
          </TabsTrigger>
          <TabsTrigger value="contratos" className="gap-1.5">
            <IconFileDescription className="size-4" />
            Contratos
          </TabsTrigger>
          <TabsTrigger value="arquivos" className="gap-1.5">
            <IconFolder className="size-4" />
            Arquivos
          </TabsTrigger>
          <TabsTrigger value="integracoes" className="gap-1.5">
            <IconPlug className="size-4" />
            Integrações
          </TabsTrigger>
        </TabsList>

        <TabsContent value="tarefas" className="pt-4">
          <AbaTarefasProjeto projeto={projeto} cartoes={cartoesProjeto} />
        </TabsContent>

        <TabsContent value="rentabilidade" className="pt-4">
          <AbaRentabilidadeTempo
            projeto={projeto}
            cartoes={cartoesProjeto}
            registros={registrosProjeto}
            rentabilidade={rentabilidade}
          />
        </TabsContent>

        <TabsContent value="contratos" className="pt-4">
          <AbaContratosProjeto projeto={projeto} />
        </TabsContent>

        <TabsContent value="arquivos" className="pt-4">
          <AbaArquivosProjeto projeto={projeto} />
        </TabsContent>

        <TabsContent value="integracoes" className="pt-4">
          <AbaIntegracoesProjeto projeto={projeto} cartoes={cartoesProjeto} />
        </TabsContent>
      </Tabs>

      {/* Modais */}
      <DialogoNovoProjeto
        aberto={editarAberto}
        aoMudarAberto={setEditarAberto}
        projetoEdicao={projeto}
      />

      <AlertDialog open={excluirAberto} onOpenChange={setExcluirAberto}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir projeto?</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir o projeto{' '}
              <strong>{projeto.titulo}</strong>? Esta ação não pode ser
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
              {excluindo ? 'Excluindo...' : 'Excluir projeto'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
