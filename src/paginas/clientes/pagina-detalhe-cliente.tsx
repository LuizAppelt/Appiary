import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  IconArrowLeft,
  IconBriefcase,
  IconBuilding,
  IconCalendar,
  IconFileDescription,
  IconId,
  IconMail,
  IconMapPin,
  IconPencil,
  IconPhone,
  IconPlus,
  IconSparkles,
  IconTrash,
} from '@tabler/icons-react';
import { Button } from '@/componentes/base/botao';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/componentes/ui/cartao';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/componentes/ui/abas';
import { Textarea } from '@/componentes/ui/area-texto';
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
import { formatarMoedaBRL } from '@/lib/rentabilidade';
import { formatarDataBR } from '@/lib/interpolador-template';
import type { StatusCliente, StatusContrato } from '@/integracoes/firebase/tipos';
import { cn } from '@/lib/utilitarios';
import { DialogoCliente } from './dialogo-cliente';
import { DialogoNovoProjeto } from '@/paginas/projetos/dialogo-novo-projeto';
import { LABEL_STATUS_PROJETO } from '@/paginas/projetos/constantes-projetos';
import './clientes.css';
import '../projetos/projetos.css';

const LABEL_STATUS_CLIENTE: Record<StatusCliente, string> = {
  lead: 'Lead',
  ativo: 'Ativo',
  pausado: 'Pausado',
  arquivado: 'Arquivado',
};

const LABEL_STATUS_CONTRATO: Record<StatusContrato, string> = {
  rascunho: 'Rascunho',
  enviado: 'Enviado',
  visualizado: 'Visualizado',
  assinado: 'Assinado',
  recusado: 'Recusado',
  cancelado: 'Cancelado',
};

export default function PaginaDetalheCliente() {
  const { clienteId = '' } = useParams<{ clienteId: string }>();
  const navegar = useNavigate();
  const {
    useCliente,
    useAtualizarCliente,
    useExcluirCliente,
    useProjetos,
    useContratos,
  } = useDataProvider();

  const { data: cliente, isLoading } = useCliente(clienteId);
  const { data: projetos = [] } = useProjetos({ idCliente: clienteId });
  const { data: contratos = [] } = useContratos({ idCliente: clienteId });
  const { mutateAsync: atualizarCliente, isPending: salvandoNotas } =
    useAtualizarCliente();
  const { mutateAsync: excluirCliente, isPending: excluindo } =
    useExcluirCliente();

  const [editarAberto, setEditarAberto] = useState(false);
  const [novoProjetoAberto, setNovoProjetoAberto] = useState(false);
  const [excluirAberto, setExcluirAberto] = useState(false);
  const [editandoNotas, setEditandoNotas] = useState(false);
  const [notasRascunho, setNotasRascunho] = useState('');

  if (isLoading) {
    return (
      <div className="fms-page-container">
        <div className="h-24 rounded-lg border bg-card animate-pulse" />
        <div className="h-64 rounded-lg border bg-card animate-pulse" />
      </div>
    );
  }

  if (!cliente) {
    return (
      <div className="fms-page-container">
        <div className="fms-empty-state">
          <h2 className="text-base font-semibold">Cliente não encontrado</h2>
          <p className="text-sm text-muted-foreground">
            O cliente solicitado pode ter sido removido ou você não tem permissão para visualizá-lo.
          </p>
          <Link to="/clientes">
            <Button variant="outline" className="gap-1.5">
              <IconArrowLeft className="size-4" />
              Voltar para Clientes
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const iniciarEdicaoNotas = () => {
    setNotasRascunho(cliente.notas ?? '');
    setEditandoNotas(true);
  };

  const salvarNotas = async () => {
    await atualizarCliente({
      id: cliente.id,
      dados: { notas: notasRascunho.trim() },
    });
    setEditandoNotas(false);
  };

  const confirmarExclusao = async () => {
    await excluirCliente(cliente.id);
    navegar('/clientes');
  };

  return (
    <div className="fms-page-container">
      {/* Breadcrumb / Voltar */}
      <div>
        <Link
          to="/clientes"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <IconArrowLeft className="size-4" />
          Voltar para Clientes
        </Link>
      </div>

      {/* Cabeçalho da Ficha */}
      <div className="fms-page-header">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="fms-page-title">{cliente.nome}</h1>
            <span
              className={cn(
                'fms-status-badge',
                `fms-status-${cliente.status}`
              )}
            >
              {LABEL_STATUS_CLIENTE[cliente.status] ?? cliente.status}
            </span>
          </div>
          {cliente.empresa && (
            <p className="text-sm text-muted-foreground flex items-center gap-1.5">
              <IconBuilding className="size-4" />
              {cliente.empresa}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setEditarAberto(true)}
            className="gap-1.5"
          >
            <IconPencil className="size-4" />
            Editar dados
          </Button>
          <Button
            size="sm"
            onClick={() => setNovoProjetoAberto(true)}
            className="gap-1.5"
          >
            <IconPlus className="size-4" />
            Novo Projeto
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 text-destructive hover:text-destructive"
            onClick={() => setExcluirAberto(true)}
            title="Excluir cliente"
            aria-label="Excluir cliente"
          >
            <IconTrash className="size-4" />
          </Button>
        </div>
      </div>

      {/* Dados Cadastrais + Notas */}
      <div className="fms-detail-info-grid">
        <Card className="md:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Dados Cadastrais</CardTitle>
            <CardDescription>
              Informações utilizadas na geração de contratos e comunicação.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="flex items-start gap-2">
              <IconMail className="size-4 text-muted-foreground mt-0.5 shrink-0" />
              <div className="min-w-0">
                <span className="text-xs text-muted-foreground block">E-mail</span>
                <span className="font-medium break-all">{cliente.email}</span>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <IconPhone className="size-4 text-muted-foreground mt-0.5 shrink-0" />
              <div>
                <span className="text-xs text-muted-foreground block">Telefone</span>
                <span className="font-medium">
                  {cliente.telefone || 'Não informado'}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <IconId className="size-4 text-muted-foreground mt-0.5 shrink-0" />
              <div>
                <span className="text-xs text-muted-foreground block">CPF / CNPJ</span>
                <span className="font-medium">
                  {cliente.documento || 'Não informado'}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <IconMapPin className="size-4 text-muted-foreground mt-0.5 shrink-0" />
              <div>
                <span className="text-xs text-muted-foreground block">Endereço</span>
                <span className="font-medium">
                  {cliente.endereco || 'Não informado'}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Notas</CardTitle>
            {!editandoNotas && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={iniciarEdicaoNotas}
                className="h-7 px-2 text-xs gap-1"
              >
                <IconPencil className="size-3.5" />
                Editar
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-2">
            {editandoNotas ? (
              <>
                <Textarea
                  value={notasRascunho}
                  onChange={(e) => setNotasRascunho(e.target.value)}
                  rows={4}
                  placeholder="Anote detalhes importantes sobre este cliente..."
                />
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditandoNotas(false)}
                    disabled={salvandoNotas}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={salvarNotas}
                    disabled={salvandoNotas}
                  >
                    {salvandoNotas ? 'Salvando...' : 'Salvar'}
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                {cliente.notas?.trim()
                  ? cliente.notas
                  : 'Nenhuma nota registrada para este cliente.'}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Abas: Projetos, Contratos e E-mails */}
      <Tabs defaultValue="projetos" className="w-full">
        <TabsList>
          <TabsTrigger value="projetos" className="gap-1.5">
            <IconBriefcase className="size-4" />
            Projetos ({projetos.length})
          </TabsTrigger>
          <TabsTrigger value="contratos" className="gap-1.5">
            <IconFileDescription className="size-4" />
            Contratos ({contratos.length})
          </TabsTrigger>
          <TabsTrigger value="emails" className="gap-1.5">
            <IconMail className="size-4" />
            E-mails
          </TabsTrigger>
        </TabsList>

        {/* Aba Projetos */}
        <TabsContent value="projetos" className="pt-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
              Projetos vinculados
            </h2>
            <Button
              size="sm"
              onClick={() => setNovoProjetoAberto(true)}
              className="gap-1.5"
            >
              <IconPlus className="size-4" />
              Criar projeto para este cliente
            </Button>
          </div>

          {projetos.length === 0 ? (
            <div className="fms-empty-state">
              <IconBriefcase className="size-9 text-muted-foreground opacity-60" />
              <div>
                <p className="text-sm font-semibold">Nenhum projeto vinculado</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Crie o primeiro projeto já associado a {cliente.nome}.
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => setNovoProjetoAberto(true)}
                className="gap-1.5"
              >
                <IconPlus className="size-4" />
                Novo Projeto
              </Button>
            </div>
          ) : (
            <div className="fms-cards-grid">
              {projetos.map((proj) => (
                <Link
                  key={proj.id}
                  to={`/projetos/${proj.id}`}
                  className="fms-projeto-card no-underline"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-base text-foreground line-clamp-1">
                      {proj.titulo}
                    </h3>
                    <span
                      className={cn(
                        'fms-proj-status-badge',
                        `fms-proj-status-${proj.status}`
                      )}
                    >
                      {LABEL_STATUS_PROJETO[proj.status] ?? proj.status}
                    </span>
                  </div>
                  {proj.descricao && (
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {proj.descricao}
                    </p>
                  )}
                  <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border">
                    <span className="font-semibold text-foreground">
                      {formatarMoedaBRL(proj.valor_total)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <IconCalendar className="size-3.5" />
                      {proj.data_entrega
                        ? formatarDataBR(proj.data_entrega) ?? proj.data_entrega
                        : 'Sem prazo'}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Aba Contratos */}
        <TabsContent value="contratos" className="pt-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
              Contratos do cliente
            </h2>
            <Link to={`/contratos/novo?clienteId=${cliente.id}`}>
              <Button size="sm" className="gap-1.5">
                <IconPlus className="size-4" />
                Novo Contrato
              </Button>
            </Link>
          </div>

          {contratos.length === 0 ? (
            <div className="fms-empty-state">
              <IconFileDescription className="size-9 text-muted-foreground opacity-60" />
              <div>
                <p className="text-sm font-semibold">Nenhum contrato gerado</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Gere uma minuta contratual preenchida automaticamente com os dados de {cliente.nome}.
                </p>
              </div>
              <Link to={`/contratos/novo?clienteId=${cliente.id}`}>
                <Button size="sm" className="gap-1.5">
                  <IconPlus className="size-4" />
                  Criar contrato
                </Button>
              </Link>
            </div>
          ) : (
            <div className="fms-table-wrap">
              <table className="fms-table">
                <thead>
                  <tr>
                    <th>Título</th>
                    <th>Status</th>
                    <th>Valor</th>
                    <th>Criado em</th>
                    <th className="text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {contratos.map((contrato) => (
                    <tr key={contrato.id}>
                      <td className="font-medium">{contrato.titulo}</td>
                      <td>
                        <span className="fms-proj-status-badge">
                          {LABEL_STATUS_CONTRATO[contrato.status] ??
                            contrato.status}
                        </span>
                      </td>
                      <td>{formatarMoedaBRL(contrato.valor)}</td>
                      <td className="text-muted-foreground">
                        {formatarDataBR(contrato.criado_em) ?? '—'}
                      </td>
                      <td className="text-right">
                        <Link to={`/contratos/${contrato.id}`}>
                          <Button variant="outline" size="sm">
                            Abrir
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </TabsContent>

        {/* Aba E-mails (Slot Etapa 4) */}
        <TabsContent value="emails" className="pt-4">
          <div className="fms-slot-futuro">
            <IconSparkles className="size-9 text-primary opacity-80" />
            <div>
              <h3 className="text-base font-semibold text-foreground">
                Central de E-mails Gmail — Em breve (Etapa 4)
              </h3>
              <p className="text-sm text-muted-foreground max-w-md mt-1">
                Na Etapa 4, todas as threads trocadas com{' '}
                <strong>{cliente.email}</strong> serão vinculadas automaticamente
                aqui, permitindo responder e enviar contratos em PDF com 1 clique.
              </p>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Modais */}
      <DialogoCliente
        aberto={editarAberto}
        aoMudarAberto={setEditarAberto}
        clienteEdicao={cliente}
      />

      <DialogoNovoProjeto
        aberto={novoProjetoAberto}
        aoMudarAberto={setNovoProjetoAberto}
        clienteIdInicial={cliente.id}
        aoSalvar={(novoId) => navegar(`/projetos/${novoId}`)}
      />

      <AlertDialog open={excluirAberto} onOpenChange={setExcluirAberto}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir cliente?</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir <strong>{cliente.nome}</strong>?
              Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={excluindo}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmarExclusao}
              disabled={excluindo}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {excluindo ? 'Excluindo...' : 'Excluir'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
