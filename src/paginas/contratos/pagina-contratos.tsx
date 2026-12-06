import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  FileCheck2,
  FilePlus2,
  FileText,
  Pencil,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { StatusContrato } from "@/integracoes/firebase/tipos";
import { useProvedorDados, type Contrato } from "@/lib/provedor-dados";
import { formatarDataBR } from "@/lib/interpolador-template";
import { formatarMoedaBRL } from "@/lib/rentabilidade";
import { cn } from "@/lib/utilitarios";
import { Button } from "@/componentes/ui/botao-ui";
import { Badge } from "@/componentes/ui/emblema";
import { Input } from "@/componentes/ui/campo-texto";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/componentes/ui/cartao";
import { Skeleton } from "@/componentes/ui/esquema-carregamento";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/componentes/ui/dialogo-alerta";

const STATUS_CONTRATO_META: Record<
  StatusContrato,
  { rotulo: string; classe: string }
> = {
  rascunho: {
    rotulo: "Rascunho",
    classe:
      "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200",
  },
  enviado: {
    rotulo: "Enviado",
    classe:
      "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
  },
  visualizado: {
    rotulo: "Visualizado",
    classe:
      "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  },
  assinado: {
    rotulo: "Assinado",
    classe:
      "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
  recusado: {
    rotulo: "Recusado",
    classe:
      "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
  },
  cancelado: {
    rotulo: "Cancelado",
    classe:
      "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-400",
  },
};

const OPCOES_FILTRO_STATUS: Array<{
  valor: StatusContrato | "todos";
  rotulo: string;
}> = [
  { valor: "todos", rotulo: "Todos" },
  { valor: "rascunho", rotulo: "Rascunho" },
  { valor: "enviado", rotulo: "Enviado" },
  { valor: "visualizado", rotulo: "Visualizado" },
  { valor: "assinado", rotulo: "Assinado" },
  { valor: "recusado", rotulo: "Recusado" },
  { valor: "cancelado", rotulo: "Cancelado" },
];

export default function PaginaContratos() {
  const navigate = useNavigate();
  const dp = useProvedorDados();

  const [statusFiltro, setStatusFiltro] = useState<StatusContrato | "todos">(
    "todos"
  );
  const [busca, setBusca] = useState("");
  const [contratoParaExcluir, setContratoParaExcluir] =
    useState<Contrato | null>(null);

  const { data: contratos, isLoading: carregandoContratos } = dp.useContratos();
  const { data: clientes } = dp.useClientes();
  const { data: projetos } = dp.useProjetos();
  const excluirContrato = dp.useExcluirContrato();

  const mapaClientes = useMemo(
    () => new Map(clientes.map((c) => [c.id, c])),
    [clientes]
  );

  const mapaProjetos = useMemo(
    () => new Map(projetos.map((p) => [p.id, p])),
    [projetos]
  );

  const contadoresPorStatus = useMemo(() => {
    const mapa: Record<string, number> = { todos: contratos.length };
    for (const c of contratos) {
      mapa[c.status] = (mapa[c.status] ?? 0) + 1;
    }
    return mapa;
  }, [contratos]);

  const contratosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return contratos.filter((contrato) => {
      if (statusFiltro !== "todos" && contrato.status !== statusFiltro) {
        return false;
      }
      if (!termo) return true;

      const cliente = mapaClientes.get(contrato.id_cliente);
      const projeto = contrato.id_projeto
        ? mapaProjetos.get(contrato.id_projeto)
        : null;

      return (
        contrato.titulo.toLowerCase().includes(termo) ||
        (cliente?.nome ?? "").toLowerCase().includes(termo) ||
        (cliente?.empresa ?? "").toLowerCase().includes(termo) ||
        (projeto?.titulo ?? "").toLowerCase().includes(termo)
      );
    });
  }, [contratos, statusFiltro, busca, mapaClientes, mapaProjetos]);

  const metricas = useMemo(() => {
    const assinados = contratos.filter((c) => c.status === "assinado");
    const valorAssinado = assinados.reduce(
      (acc, c) => acc + Number(c.valor || 0),
      0
    );
    const valorEmNegociacao = contratos
      .filter((c) =>
        ["rascunho", "enviado", "visualizado"].includes(c.status)
      )
      .reduce((acc, c) => acc + Number(c.valor || 0), 0);
    const comPdf = contratos.filter((c) => Boolean(c.arquivo_pdf_path)).length;

    return {
      total: contratos.length,
      assinados: assinados.length,
      valorAssinado,
      valorEmNegociacao,
      comPdf,
    };
  }, [contratos]);

  const confirmarExclusao = async () => {
    if (!contratoParaExcluir) return;
    try {
      await excluirContrato.mutateAsync(contratoParaExcluir.id);
      setContratoParaExcluir(null);
    } catch {
      // Erro já notificado pelo hook via toast
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 md:p-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Contratos
          </h1>
          <p className="text-sm text-muted-foreground">
            Crie minutas com variáveis automáticas, acompanhe assinaturas e
            exporte PDFs vetoriais prontos para envio.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" asChild>
            <Link to="/templates">Biblioteca de Templates</Link>
          </Button>
          <Button asChild>
            <Link to="/contratos/novo">
              <FilePlus2 className="h-4 w-4" />
              Novo Contrato
            </Link>
          </Button>
        </div>
      </div>

      {/* Cards de resumo */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total de Contratos</CardDescription>
            <CardTitle className="text-2xl">{metricas.total}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {metricas.assinados} assinado(s)
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Valor Assinado</CardDescription>
            <CardTitle className="text-2xl text-emerald-600 dark:text-emerald-400">
              {formatarMoedaBRL(metricas.valorAssinado)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Contratos formalizados
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Em Negociação</CardDescription>
            <CardTitle className="text-2xl">
              {formatarMoedaBRL(metricas.valorEmNegociacao)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Rascunhos, enviados e visualizados
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>PDFs Salvos</CardDescription>
            <CardTitle className="text-2xl">{metricas.comPdf}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Prontos para anexo rápido
          </CardContent>
        </Card>
      </div>

      {/* Filtros e busca */}
      <Card>
        <CardContent className="flex flex-col gap-4 pt-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full md:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar por título, cliente ou projeto..."
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {OPCOES_FILTRO_STATUS.map((opcao) => {
                const ativo = statusFiltro === opcao.valor;
                const qtd = contadoresPorStatus[opcao.valor] ?? 0;
                return (
                  <Button
                    key={opcao.valor}
                    type="button"
                    size="sm"
                    variant={ativo ? "default" : "outline"}
                    onClick={() => setStatusFiltro(opcao.valor)}
                    className="h-8 gap-1.5 text-xs"
                  >
                    <span>{opcao.rotulo}</span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.2 text-[10px] font-semibold",
                        ativo
                          ? "bg-primary-foreground/20 text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {qtd}
                    </span>
                  </Button>
                );
              })}
            </div>
          </div>

          {/* Tabela / Lista */}
          {carregandoContratos ? (
            <div className="space-y-3 py-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : contratosFiltrados.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-14 text-center">
              <FileText className="mb-3 h-10 w-10 text-muted-foreground/60" />
              <h3 className="text-base font-semibold text-foreground">
                {contratos.length === 0
                  ? "Nenhum contrato cadastrado ainda"
                  : "Nenhum contrato encontrado com esses filtros"}
              </h3>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                {contratos.length === 0
                  ? "Crie seu primeiro contrato a partir de um preset FMS com variáveis automáticas de cliente, projeto e prestador."
                  : "Tente ajustar o termo de busca ou selecionar outro status."}
              </p>
              {contratos.length === 0 && (
                <Button className="mt-4" asChild>
                  <Link to="/contratos/novo">
                    <FilePlus2 className="h-4 w-4" />
                    Criar primeiro contrato
                  </Link>
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    <th className="px-4 py-3">Contrato</th>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3">Projeto</th>
                    <th className="px-4 py-3">Valor</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">PDF</th>
                    <th className="px-4 py-3">Atualizado</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {contratosFiltrados.map((contrato) => {
                    const cliente = mapaClientes.get(contrato.id_cliente);
                    const projeto = contrato.id_projeto
                      ? mapaProjetos.get(contrato.id_projeto)
                      : null;
                    const metaStatus =
                      STATUS_CONTRATO_META[contrato.status] ??
                      STATUS_CONTRATO_META.rascunho;

                    return (
                      <tr
                        key={contrato.id}
                        className="transition-colors hover:bg-muted/30"
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/contratos/${contrato.id}`)
                            }
                            className="group flex flex-col items-start text-left"
                          >
                            <span className="font-medium text-foreground group-hover:text-primary group-hover:underline">
                              {contrato.titulo}
                            </span>
                            {contrato.gerado_por_ia && (
                              <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                                <Sparkles className="h-3 w-3 text-amber-500" />
                                Gerado com IA
                              </span>
                            )}
                          </button>
                        </td>

                        <td className="px-4 py-3">
                          {cliente ? (
                            <div className="flex flex-col">
                              <span className="font-medium text-foreground">
                                {cliente.nome}
                              </span>
                              {cliente.empresa && (
                                <span className="text-xs text-muted-foreground">
                                  {cliente.empresa}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Cliente removido
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          {projeto ? (
                            <Link
                              to={`/projetos/${projeto.id}`}
                              className="text-foreground hover:text-primary hover:underline"
                            >
                              {projeto.titulo}
                            </Link>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Sem projeto
                            </span>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3 font-medium text-foreground">
                          {formatarMoedaBRL(contrato.valor)}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3">
                          <Badge
                            variant="outline"
                            className={cn("font-medium", metaStatus.classe)}
                          >
                            {metaStatus.rotulo}
                          </Badge>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3">
                          {contrato.arquivo_pdf_path ? (
                            <Badge
                              variant="outline"
                              className="gap-1 border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                            >
                              <FileCheck2 className="h-3 w-3" />
                              PDF salvo
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Não salvo
                            </span>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                          {formatarDataBR(contrato.atualizado_em) ?? "—"}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                navigate(`/contratos/${contrato.id}`)
                              }
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Editar
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Excluir contrato ${contrato.titulo}`}
                              className="text-muted-foreground hover:text-destructive"
                              onClick={() => setContratoParaExcluir(contrato)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Diálogo de confirmação de exclusão */}
      <AlertDialog
        open={Boolean(contratoParaExcluir)}
        onOpenChange={(aberto) => {
          if (!aberto) setContratoParaExcluir(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir contrato?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação removerá permanentemente o contrato{" "}
              <strong>{contratoParaExcluir?.titulo}</strong>. Essa operação não
              pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={excluirContrato.isPending}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void confirmarExclusao();
              }}
              disabled={excluirContrato.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {excluirContrato.isPending ? "Excluindo..." : "Excluir contrato"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
