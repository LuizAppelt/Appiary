import { useMemo, useRef, useState } from "react";
import {
  CheckSquare,
  Code2,
  Copy,
  FileSignature,
  FileText,
  FolderKanban,
  Layers,
  Loader2,
  Mail,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type {
  ColunaConfigProjeto,
  TipoTemplate,
} from "@/integracoes/firebase/tipos";
import { useProvedorDados, type TemplateFms } from "@/lib/provedor-dados";
import {
  PRESETS_TEMPLATES_FMS,
  VARIAVEIS_CANONICAS_TEMPLATE,
  extrairVariaveisTemplate,
  formatarDataBR,
  type GrupoVariavelTemplate,
  type TarefaTemplateProjeto,
} from "@/lib/interpolador-template";
import { cn } from "@/lib/utilitarios";
import { Button } from "@/componentes/ui/botao-ui";
import { Badge } from "@/componentes/ui/emblema";
import { Input } from "@/componentes/ui/campo-texto";
import { Label } from "@/componentes/ui/rotulo";
import { Textarea } from "@/componentes/ui/area-texto";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/componentes/ui/cartao";
import { Tabs, TabsList, TabsTrigger } from "@/componentes/ui/abas";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/componentes/ui/dialogo";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/componentes/ui/menu-selecao";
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

const META_TIPO_TEMPLATE: Record<
  TipoTemplate,
  {
    rotulo: string;
    classe: string;
    Icone: typeof FileText;
  }
> = {
  projeto: {
    rotulo: "Projeto",
    classe:
      "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300",
    Icone: FolderKanban,
  },
  checklist: {
    rotulo: "Checklist",
    classe:
      "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
    Icone: CheckSquare,
  },
  contrato: {
    rotulo: "Contrato",
    classe:
      "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    Icone: FileSignature,
  },
  proposta: {
    rotulo: "Proposta",
    classe:
      "border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
    Icone: FileText,
  },
  email: {
    rotulo: "E-mail",
    classe:
      "border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-300",
    Icone: Mail,
  },
};

const ABAS_TIPO: Array<{ valor: TipoTemplate | "todos"; rotulo: string }> = [
  { valor: "todos", rotulo: "Todos" },
  { valor: "projeto", rotulo: "Projetos" },
  { valor: "checklist", rotulo: "Checklists" },
  { valor: "contrato", rotulo: "Contratos" },
  { valor: "proposta", rotulo: "Propostas" },
  { valor: "email", rotulo: "E-mails" },
];

const GRUPOS_VARIAVEIS: Array<{
  grupo: GrupoVariavelTemplate;
  rotulo: string;
}> = [
  { grupo: "cliente", rotulo: "Cliente" },
  { grupo: "projeto", rotulo: "Projeto" },
  { grupo: "prestador", rotulo: "Prestador" },
  { grupo: "contrato", rotulo: "Contrato" },
];

const COLUNAS_PADRAO_PROJETO: ColunaConfigProjeto[] = [
  { id: "backlog", label: "Backlog", icon: "inbox" },
  { id: "todo", label: "A Fazer", icon: "list-todo" },
  { id: "in-progress", label: "Em Andamento", icon: "play" },
  { id: "done", label: "Concluído", icon: "check-circle" },
];

function ehTipoEstruturado(tipo: TipoTemplate): boolean {
  return tipo === "projeto" || tipo === "checklist";
}

function extrairItensChecklist(estrutura: Record<string, unknown>): string[] {
  const itens = estrutura?.itens;
  if (!Array.isArray(itens)) return [];
  return itens.map((i) => String(i ?? "")).filter((s) => s.trim().length > 0);
}

function extrairResumoProjeto(estrutura: Record<string, unknown>): {
  colunas: ColunaConfigProjeto[];
  tarefas: TarefaTemplateProjeto[];
} {
  const colunasBrutas = estrutura?.colunas_config;
  const colunas: ColunaConfigProjeto[] = Array.isArray(colunasBrutas)
    ? colunasBrutas
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === "object"))
        .map((c) => ({
          id: String(c.id ?? "todo"),
          label: String(c.label ?? "Coluna"),
          icon: String(c.icon ?? "list-todo"),
        }))
    : COLUNAS_PADRAO_PROJETO;

  const tarefasBrutas = Array.isArray(estrutura?.tarefas)
    ? estrutura.tarefas
    : Array.isArray(estrutura?.cartoes)
      ? estrutura.cartoes
      : [];

  const tarefas: TarefaTemplateProjeto[] = tarefasBrutas
    .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === "object"))
    .map((t) => ({
      titulo: String(t.titulo ?? ""),
      descricao: String(t.descricao ?? ""),
      coluna: String(t.coluna ?? colunas[0]?.id ?? "todo"),
      prioridade:
        t.prioridade === "high" || t.prioridade === "low"
          ? t.prioridade
          : "medium",
      complexidade:
        t.complexidade === "low" ||
        t.complexidade === "high" ||
        t.complexidade === "very-high"
          ? t.complexidade
          : "medium",
      horas_estimadas: Number(t.horas_estimadas ?? 2),
      ...(Array.isArray(t.checklists)
        ? {
            checklists: t.checklists as Array<{
              titulo: string;
              itens: string[];
            }>,
          }
        : {}),
    }));

  return { colunas, tarefas };
}

export default function PaginaTemplates() {
  const dp = useProvedorDados();

  const [tipoFiltro, setTipoFiltro] = useState<TipoTemplate | "todos">("todos");
  const [busca, setBusca] = useState("");
  const [carregandoPresets, setCarregandoPresets] = useState(false);

  // Estado do Modal Criar/Editar
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [formTipo, setFormTipo] = useState<TipoTemplate>("contrato");
  const [formTitulo, setFormTitulo] = useState("");
  const [formDescricao, setFormDescricao] = useState("");
  const [formConteudoTexto, setFormConteudoTexto] = useState("");
  const [formEstruturaJsonTexto, setFormEstruturaJsonTexto] = useState("{}");
  const [modoEditorEstruturado, setModoEditorEstruturado] = useState<
    "visual" | "json"
  >("visual");
  const [itensChecklist, setItensChecklist] = useState<string[]>([""]);
  const [colunasProjeto, setColunasProjeto] = useState<ColunaConfigProjeto[]>(
    COLUNAS_PADRAO_PROJETO
  );
  const [tarefasProjeto, setTarefasProjeto] = useState<TarefaTemplateProjeto[]>(
    []
  );
  const [grupoVariavelAtivo, setGrupoVariavelAtivo] =
    useState<GrupoVariavelTemplate>("cliente");
  const [erroJson, setErroJson] = useState<string | null>(null);

  const [templateParaExcluir, setTemplateParaExcluir] =
    useState<TemplateFms | null>(null);

  const textareaConteudoRef = useRef<HTMLTextAreaElement | null>(null);

  const { data: todosTemplates, isLoading } = dp.useTemplates();
  const criarTemplate = dp.useCriarTemplate();
  const atualizarTemplate = dp.useAtualizarTemplate();
  const excluirTemplate = dp.useExcluirTemplate();

  const contadoresPorTipo = useMemo(() => {
    const mapa: Record<string, number> = { todos: todosTemplates.length };
    for (const tpl of todosTemplates) {
      mapa[tpl.tipo] = (mapa[tpl.tipo] ?? 0) + 1;
    }
    return mapa;
  }, [todosTemplates]);

  const templatesFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return todosTemplates.filter((tpl) => {
      if (tipoFiltro !== "todos" && tpl.tipo !== tipoFiltro) return false;
      if (!termo) return true;
      return (
        tpl.titulo.toLowerCase().includes(termo) ||
        tpl.descricao.toLowerCase().includes(termo)
      );
    });
  }, [todosTemplates, tipoFiltro, busca]);

  const variaveisDetectadasNoForm = useMemo(
    () =>
      ehTipoEstruturado(formTipo)
        ? []
        : extrairVariaveisTemplate(formConteudoTexto),
    [formTipo, formConteudoTexto]
  );

  const variaveisDoGrupoAtivo = useMemo(
    () =>
      VARIAVEIS_CANONICAS_TEMPLATE.filter(
        (v) => v.grupo === grupoVariavelAtivo
      ),
    [grupoVariavelAtivo]
  );

  const sincronizarJsonDoVisual = (
    tipo: TipoTemplate,
    itens: string[],
    colunas: ColunaConfigProjeto[],
    tarefas: TarefaTemplateProjeto[]
  ): Record<string, unknown> => {
    if (tipo === "checklist") {
      return {
        itens: itens.map((i) => i.trim()).filter(Boolean),
      };
    }
    if (tipo === "projeto") {
      return {
        colunas_config: colunas,
        tarefas: tarefas.filter((t) => t.titulo.trim().length > 0),
      };
    }
    return {};
  };

  const abrirModalNovo = () => {
    const tipoInicial: TipoTemplate =
      tipoFiltro === "todos" ? "contrato" : tipoFiltro;
    setEditandoId(null);
    setFormTipo(tipoInicial);
    setFormTitulo("");
    setFormDescricao("");
    setFormConteudoTexto("");
    setItensChecklist([""]);
    setColunasProjeto(COLUNAS_PADRAO_PROJETO);
    setTarefasProjeto([]);
    setFormEstruturaJsonTexto(
      tipoInicial === "checklist"
        ? JSON.stringify({ itens: [] }, null, 2)
        : tipoInicial === "projeto"
          ? JSON.stringify(
              { colunas_config: COLUNAS_PADRAO_PROJETO, tarefas: [] },
              null,
              2
            )
          : "{}"
    );
    setModoEditorEstruturado("visual");
    setErroJson(null);
    setModalAberto(true);
  };

  const abrirModalEdicao = (tpl: TemplateFms) => {
    setEditandoId(tpl.id);
    setFormTipo(tpl.tipo);
    setFormTitulo(tpl.titulo);
    setFormDescricao(tpl.descricao);
    setFormConteudoTexto(tpl.conteudo_texto);
    setFormEstruturaJsonTexto(JSON.stringify(tpl.estrutura_json ?? {}, null, 2));

    if (tpl.tipo === "checklist") {
      const itens = extrairItensChecklist(tpl.estrutura_json ?? {});
      setItensChecklist(itens.length > 0 ? itens : [""]);
    } else if (tpl.tipo === "projeto") {
      const { colunas, tarefas } = extrairResumoProjeto(
        tpl.estrutura_json ?? {}
      );
      setColunasProjeto(
        colunas.length > 0 ? colunas : COLUNAS_PADRAO_PROJETO
      );
      setTarefasProjeto(tarefas);
    }

    setModoEditorEstruturado("visual");
    setErroJson(null);
    setModalAberto(true);
  };

  const handleAlterarTipoNoForm = (novoTipo: TipoTemplate) => {
    setFormTipo(novoTipo);
    setErroJson(null);
    if (novoTipo === "checklist") {
      const obj = { itens: itensChecklist.map((i) => i.trim()).filter(Boolean) };
      setFormEstruturaJsonTexto(JSON.stringify(obj, null, 2));
    } else if (novoTipo === "projeto") {
      const obj = {
        colunas_config: colunasProjeto,
        tarefas: tarefasProjeto,
      };
      setFormEstruturaJsonTexto(JSON.stringify(obj, null, 2));
    }
  };

  const alternarModoEstruturado = (novoModo: "visual" | "json") => {
    if (novoModo === modoEditorEstruturado) return;

    if (novoModo === "json") {
      const obj = sincronizarJsonDoVisual(
        formTipo,
        itensChecklist,
        colunasProjeto,
        tarefasProjeto
      );
      setFormEstruturaJsonTexto(JSON.stringify(obj, null, 2));
      setErroJson(null);
      setModoEditorEstruturado("json");
      return;
    }

    // Indo de JSON -> Visual
    try {
      const parsed = JSON.parse(formEstruturaJsonTexto) as Record<
        string,
        unknown
      >;
      if (formTipo === "checklist") {
        const itens = extrairItensChecklist(parsed);
        setItensChecklist(itens.length > 0 ? itens : [""]);
      } else if (formTipo === "projeto") {
        const { colunas, tarefas } = extrairResumoProjeto(parsed);
        setColunasProjeto(
          colunas.length > 0 ? colunas : COLUNAS_PADRAO_PROJETO
        );
        setTarefasProjeto(tarefas);
      }
      setErroJson(null);
      setModoEditorEstruturado("visual");
    } catch {
      setErroJson(
        "JSON inválido. Corrija a sintaxe antes de voltar ao modo visual."
      );
    }
  };

  const inserirVariavelNoTexto = (placeholder: string) => {
    const textarea = textareaConteudoRef.current;
    if (!textarea) {
      setFormConteudoTexto((prev) => `${prev}${prev ? " " : ""}${placeholder}`);
      return;
    }

    const inicio = textarea.selectionStart ?? formConteudoTexto.length;
    const fim = textarea.selectionEnd ?? formConteudoTexto.length;
    const atualizado =
      formConteudoTexto.slice(0, inicio) +
      placeholder +
      formConteudoTexto.slice(fim);

    setFormConteudoTexto(atualizado);

    requestAnimationFrame(() => {
      textarea.focus();
      const novaPos = inicio + placeholder.length;
      textarea.setSelectionRange(novaPos, novaPos);
    });
  };

  const handleCarregarPresetsFms = async () => {
    setCarregandoPresets(true);
    try {
      const titulosExistentes = new Set(
        todosTemplates.map((t) => t.titulo.trim().toLowerCase())
      );

      const pendentes = PRESETS_TEMPLATES_FMS.filter(
        (preset) => !titulosExistentes.has(preset.titulo.trim().toLowerCase())
      );

      if (pendentes.length === 0) {
        toast.info("Todos os presets FMS padrão já estão cadastrados.");
        return;
      }

      let criados = 0;
      for (const preset of pendentes) {
        await criarTemplate.mutateAsync({
          tipo: preset.tipo,
          titulo: preset.titulo,
          descricao: preset.descricao,
          conteudo_texto: preset.conteudo_texto,
          estrutura_json: preset.estrutura_json,
          variaveis: preset.variaveis,
        });
        criados += 1;
      }

      toast.success(
        `${criados} preset(s) FMS adicionado(s) à sua biblioteca de templates.`
      );
    } catch {
      // Erros já notificados pelo hook
    } finally {
      setCarregandoPresets(false);
    }
  };

  const handleDuplicarTemplate = async (tpl: TemplateFms) => {
    try {
      await criarTemplate.mutateAsync({
        tipo: tpl.tipo,
        titulo: `${tpl.titulo} (Cópia)`,
        descricao: tpl.descricao,
        conteudo_texto: tpl.conteudo_texto,
        estrutura_json: tpl.estrutura_json,
        variaveis: tpl.variaveis,
      });
    } catch {
      // Erro já tratado pelo hook
    }
  };

  const handleSalvarTemplate = async () => {
    const tituloLimpo = formTitulo.trim();
    if (!tituloLimpo) {
      toast.error("Informe um título para o template.");
      return;
    }

    let estruturaJsonFinal: Record<string, unknown> = {};
    let conteudoTextoFinal = formConteudoTexto;
    let variaveisFinal: string[] = [];

    if (ehTipoEstruturado(formTipo)) {
      if (modoEditorEstruturado === "json") {
        try {
          const parsed = JSON.parse(formEstruturaJsonTexto);
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            setErroJson("A estrutura JSON deve ser um objeto válido.");
            return;
          }
          estruturaJsonFinal = parsed as Record<string, unknown>;
        } catch {
          setErroJson("JSON inválido. Verifique chaves, vírgulas e aspas.");
          return;
        }
      } else {
        estruturaJsonFinal = sincronizarJsonDoVisual(
          formTipo,
          itensChecklist,
          colunasProjeto,
          tarefasProjeto
        );
      }

      if (formTipo === "checklist") {
        const itens = extrairItensChecklist(estruturaJsonFinal);
        conteudoTextoFinal = itens.map((item) => `- [ ] ${item}`).join("\n");
      } else if (formTipo === "projeto" && !conteudoTextoFinal.trim()) {
        const { colunas, tarefas } = extrairResumoProjeto(estruturaJsonFinal);
        conteudoTextoFinal = `Template de projeto com ${colunas.length} colunas e ${tarefas.length} tarefas iniciais.`;
      }
    } else {
      variaveisFinal = extrairVariaveisTemplate(conteudoTextoFinal);
    }

    try {
      if (editandoId) {
        await atualizarTemplate.mutateAsync({
          id: editandoId,
          dados: {
            tipo: formTipo,
            titulo: tituloLimpo,
            descricao: formDescricao.trim(),
            conteudo_texto: conteudoTextoFinal,
            estrutura_json: estruturaJsonFinal,
            variaveis: variaveisFinal,
          },
        });
      } else {
        await criarTemplate.mutateAsync({
          tipo: formTipo,
          titulo: tituloLimpo,
          descricao: formDescricao.trim(),
          conteudo_texto: conteudoTextoFinal,
          estrutura_json: estruturaJsonFinal,
          variaveis: variaveisFinal,
        });
      }
      setModalAberto(false);
    } catch {
      // Erro já tratado pelo hook
    }
  };

  const confirmarExclusao = async () => {
    if (!templateParaExcluir) return;
    try {
      await excluirTemplate.mutateAsync(templateParaExcluir.id);
      setTemplateParaExcluir(null);
    } catch {
      // Erro já tratado pelo hook
    }
  };

  const salvandoModal = criarTemplate.isPending || atualizarTemplate.isPending;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 md:p-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Biblioteca de Templates
          </h1>
          <p className="text-sm text-muted-foreground">
            Reutilize estruturas de projetos, checklists de entrega, minutas de
            contratos, propostas e e-mails com variáveis automáticas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleCarregarPresetsFms()}
            disabled={carregandoPresets || criarTemplate.isPending}
          >
            {carregandoPresets ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4 text-amber-500" />
            )}
            Carregar Presets FMS
          </Button>
          <Button type="button" onClick={abrirModalNovo}>
            <Plus className="h-4 w-4" />
            Novo Template
          </Button>
        </div>
      </div>

      {/* Abas de tipo + busca */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          value={tipoFiltro}
          onValueChange={(v) => setTipoFiltro(v as TipoTemplate | "todos")}
          className="w-full lg:w-auto"
        >
          <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
            {ABAS_TIPO.map((aba) => (
              <TabsTrigger
                key={aba.valor}
                value={aba.valor}
                className="gap-1.5 text-xs"
              >
                <span>{aba.rotulo}</span>
                <span className="rounded-full bg-muted px-1.5 py-0.2 text-[10px] font-semibold text-muted-foreground">
                  {contadoresPorTipo[aba.valor] ?? 0}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="relative w-full lg:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar templates..."
            className="pl-9"
          />
        </div>
      </div>

      {/* Grid de templates */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-52 w-full" />
          ))}
        </div>
      ) : templatesFiltrados.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <Layers className="mb-3 h-10 w-10 text-muted-foreground/60" />
            <h3 className="text-base font-semibold text-foreground">
              {todosTemplates.length === 0
                ? "Sua biblioteca de templates está vazia"
                : "Nenhum template encontrado para este filtro"}
            </h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {todosTemplates.length === 0
                ? "Carregue os presets FMS (Contrato de Software, Projeto Web Full-Stack e Checklist de Entrega) com 1 clique ou crie um template personalizado."
                : "Ajuste o termo de busca ou selecione outra categoria."}
            </p>
            {todosTemplates.length === 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleCarregarPresetsFms()}
                  disabled={carregandoPresets}
                >
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  Carregar Presets FMS
                </Button>
                <Button type="button" onClick={abrirModalNovo}>
                  <Plus className="h-4 w-4" />
                  Criar Template
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {templatesFiltrados.map((tpl) => {
            const meta = META_TIPO_TEMPLATE[tpl.tipo] ?? META_TIPO_TEMPLATE.contrato;
            const Icone = meta.Icone;

            let resumoEstrutura = "";
            if (tpl.tipo === "projeto") {
              const { colunas, tarefas } = extrairResumoProjeto(
                tpl.estrutura_json ?? {}
              );
              resumoEstrutura = `${colunas.length} colunas • ${tarefas.length} tarefas`;
            } else if (tpl.tipo === "checklist") {
              const itens = extrairItensChecklist(tpl.estrutura_json ?? {});
              resumoEstrutura = `${itens.length} item(ns) de verificação`;
            } else {
              resumoEstrutura = `${tpl.variaveis.length} variável(is) dinâmica(s)`;
            }

            return (
              <Card
                key={tpl.id}
                className="flex flex-col justify-between transition-shadow hover:shadow-md"
              >
                <CardHeader className="pb-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <Badge
                      variant="outline"
                      className={cn("gap-1 font-medium", meta.classe)}
                    >
                      <Icone className="h-3 w-3" />
                      {meta.rotulo}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground">
                      {formatarDataBR(tpl.atualizado_em) ?? ""}
                    </span>
                  </div>
                  <CardTitle className="line-clamp-2 text-base">
                    {tpl.titulo}
                  </CardTitle>
                  <CardDescription className="line-clamp-3 text-xs">
                    {tpl.descricao || "Sem descrição informada."}
                  </CardDescription>
                </CardHeader>

                <CardContent className="pb-3">
                  <div className="rounded-md bg-muted/50 px-2.5 py-1.5 text-xs text-muted-foreground">
                    {resumoEstrutura}
                  </div>
                </CardContent>

                <CardFooter className="flex items-center justify-between border-t pt-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => abrirModalEdicao(tpl)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Editar
                  </Button>

                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      title="Duplicar template"
                      aria-label={`Duplicar template ${tpl.titulo}`}
                      onClick={() => void handleDuplicarTemplate(tpl)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      title="Excluir template"
                      aria-label={`Excluir template ${tpl.titulo}`}
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => setTemplateParaExcluir(tpl)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal Criar / Editar Template */}
      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editandoId ? "Editar Template" : "Novo Template"}
            </DialogTitle>
            <DialogDescription>
              Configure o tipo, os metadados e o conteúdo reutilizável do seu
              template FMS.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Tipo *</Label>
                <Select
                  value={formTipo}
                  onValueChange={(v) =>
                    handleAlterarTipoNoForm(v as TipoTemplate)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="contrato">Contrato</SelectItem>
                    <SelectItem value="projeto">Projeto</SelectItem>
                    <SelectItem value="checklist">Checklist</SelectItem>
                    <SelectItem value="proposta">Proposta</SelectItem>
                    <SelectItem value="email">E-mail</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="tpl-titulo">Título *</Label>
                <Input
                  id="tpl-titulo"
                  value={formTitulo}
                  onChange={(e) => setFormTitulo(e.target.value)}
                  placeholder="Ex.: Contrato de Desenvolvimento SaaS"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tpl-descricao">Descrição</Label>
              <Input
                id="tpl-descricao"
                value={formDescricao}
                onChange={(e) => setFormDescricao(e.target.value)}
                placeholder="Breve resumo de quando utilizar este template..."
              />
            </div>

            {/* Editor condicional por tipo */}
            {!ehTipoEstruturado(formTipo) ? (
              <div className="space-y-3">
                <div className="rounded-md border bg-muted/30 p-3">
                  <div className="mb-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-muted-foreground">
                      Inserir variável:
                    </span>
                    {GRUPOS_VARIAVEIS.map((g) => (
                      <Button
                        key={g.grupo}
                        type="button"
                        size="sm"
                        variant={
                          grupoVariavelAtivo === g.grupo ? "secondary" : "ghost"
                        }
                        className="h-6 px-2 text-xs"
                        onClick={() => setGrupoVariavelAtivo(g.grupo)}
                      >
                        {g.rotulo}
                      </Button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {variaveisDoGrupoAtivo.map((v) => (
                      <button
                        key={v.chave}
                        type="button"
                        onClick={() => inserirVariavelNoTexto(v.placeholder)}
                        title={v.descricao}
                        className="rounded border bg-background px-2 py-0.5 font-mono text-[11px] hover:border-primary/50 hover:bg-accent"
                      >
                        {v.placeholder}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="tpl-conteudo">
                      Conteúdo (Markdown / Texto)
                    </Label>
                    <span className="text-xs text-muted-foreground">
                      {variaveisDetectadasNoForm.length} variável(is)
                    </span>
                  </div>
                  <Textarea
                    ref={textareaConteudoRef}
                    id="tpl-conteudo"
                    value={formConteudoTexto}
                    onChange={(e) => setFormConteudoTexto(e.target.value)}
                    placeholder="Escreva o modelo utilizando variáveis como {{cliente.nome}} e {{projeto.titulo}}..."
                    className="min-h-[240px] font-mono text-xs"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label>
                    {formTipo === "checklist"
                      ? "Itens do Checklist"
                      : "Estrutura do Projeto (Colunas & Tarefas)"}
                  </Label>
                  <div className="inline-flex rounded-md border bg-muted/40 p-0.5">
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        modoEditorEstruturado === "visual" ? "default" : "ghost"
                      }
                      className="h-7 px-2.5 text-xs"
                      onClick={() => alternarModoEstruturado("visual")}
                    >
                      Visual
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        modoEditorEstruturado === "json" ? "default" : "ghost"
                      }
                      className="h-7 px-2.5 text-xs"
                      onClick={() => alternarModoEstruturado("json")}
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      JSON
                    </Button>
                  </div>
                </div>

                {erroJson && (
                  <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {erroJson}
                  </p>
                )}

                {modoEditorEstruturado === "json" ? (
                  <Textarea
                    value={formEstruturaJsonTexto}
                    onChange={(e) => {
                      setFormEstruturaJsonTexto(e.target.value);
                      setErroJson(null);
                    }}
                    className="min-h-[260px] font-mono text-xs"
                  />
                ) : formTipo === "checklist" ? (
                  <div className="space-y-2 rounded-md border p-3">
                    {itensChecklist.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <Input
                          value={item}
                          onChange={(e) => {
                            const copia = [...itensChecklist];
                            copia[idx] = e.target.value;
                            setItensChecklist(copia);
                          }}
                          placeholder={`Item ${idx + 1}...`}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          disabled={itensChecklist.length <= 1}
                          onClick={() =>
                            setItensChecklist((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                        >
                          <Trash2 className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      </div>
                    ))}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setItensChecklist((prev) => [...prev, ""])
                      }
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Adicionar item
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4 rounded-md border p-3">
                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-muted-foreground">
                        Colunas configuradas ({colunasProjeto.length})
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {colunasProjeto.map((col, idx) => (
                          <Badge key={`${col.id}-${idx}`} variant="secondary">
                            {col.label}
                          </Badge>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-muted-foreground">
                          Tarefas iniciais ({tarefasProjeto.length})
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setTarefasProjeto((prev) => [
                              ...prev,
                              {
                                titulo: "",
                                descricao: "",
                                coluna: colunasProjeto[0]?.id ?? "todo",
                                prioridade: "medium",
                                complexidade: "medium",
                                horas_estimadas: 4,
                              },
                            ])
                          }
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Adicionar tarefa
                        </Button>
                      </div>

                      {tarefasProjeto.length === 0 ? (
                        <p className="text-xs italic text-muted-foreground">
                          Nenhuma tarefa adicionada ainda. Clique em &quot;Adicionar
                          tarefa&quot; ou edite diretamente no modo JSON.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {tarefasProjeto.map((tarefa, idx) => (
                            <div
                              key={idx}
                              className="grid grid-cols-1 gap-2 rounded-md border bg-muted/20 p-2.5 sm:grid-cols-12"
                            >
                              <Input
                                value={tarefa.titulo}
                                onChange={(e) => {
                                  const copia = [...tarefasProjeto];
                                  copia[idx] = {
                                    ...copia[idx],
                                    titulo: e.target.value,
                                  };
                                  setTarefasProjeto(copia);
                                }}
                                placeholder="Título da tarefa"
                                className="sm:col-span-6"
                              />
                              <Select
                                value={tarefa.coluna}
                                onValueChange={(val) => {
                                  const copia = [...tarefasProjeto];
                                  copia[idx] = { ...copia[idx], coluna: val };
                                  setTarefasProjeto(copia);
                                }}
                              >
                                <SelectTrigger className="sm:col-span-3">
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
                              <Input
                                type="number"
                                min="0"
                                step="1"
                                value={tarefa.horas_estimadas}
                                onChange={(e) => {
                                  const copia = [...tarefasProjeto];
                                  copia[idx] = {
                                    ...copia[idx],
                                    horas_estimadas: Number(e.target.value) || 0,
                                  };
                                  setTarefasProjeto(copia);
                                }}
                                placeholder="Horas"
                                title="Horas estimadas"
                                className="sm:col-span-2"
                              />
                              <div className="flex items-center justify-end sm:col-span-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  onClick={() =>
                                    setTarefasProjeto((prev) =>
                                      prev.filter((_, i) => i !== idx)
                                    )
                                  }
                                >
                                  <Trash2 className="h-4 w-4 text-muted-foreground" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalAberto(false)}
              disabled={salvandoModal}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => void handleSalvarTemplate()}
              disabled={salvandoModal}
            >
              {salvandoModal ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
              {editandoId ? "Salvar alterações" : "Criar template"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Diálogo de confirmação de exclusão */}
      <AlertDialog
        open={Boolean(templateParaExcluir)}
        onOpenChange={(aberto) => {
          if (!aberto) setTemplateParaExcluir(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir template?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação removerá permanentemente o template{" "}
              <strong>{templateParaExcluir?.titulo}</strong>. Contratos e
              projetos já criados a partir dele não serão afetados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={excluirTemplate.isPending}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void confirmarExclusao();
              }}
              disabled={excluirTemplate.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {excluirTemplate.isPending ? "Excluindo..." : "Excluir template"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
