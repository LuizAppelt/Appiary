import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CloudUpload,
  Columns2,
  Download,
  Eye,
  FileCode2,
  FileText,
  Loader2,
  Printer,
  Save,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import type { StatusContrato } from "@/integracoes/firebase/tipos";
import { useProvedorDados } from "@/lib/provedor-dados";
import {
  PRESETS_TEMPLATES_FMS,
  VARIAVEIS_CANONICAS_TEMPLATE,
  extrairVariaveisTemplate,
  formatarDataBR,
  interpolarTemplate,
  type ContextoInterpolacaoTemplate,
  type GrupoVariavelTemplate,
} from "@/lib/interpolador-template";
import type { ContextoProjetoContratoIa } from "@/lib/ia/tipos-ia";
import {
  AssistenteContratoIA,
  type DadosContratoGeradoIA,
} from "@/componentes/ia/contrato/AssistenteContratoIA";
import { formatarMoedaBRL } from "@/lib/rentabilidade";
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
  CardHeader,
  CardTitle,
} from "@/componentes/ui/cartao";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/componentes/ui/menu-selecao";
import { Skeleton } from "@/componentes/ui/esquema-carregamento";
import "./pagina-editor-contrato.css";

type ModoVisualizacao = "editor" | "split" | "preview";

const OPCOES_STATUS: Array<{ valor: StatusContrato; rotulo: string }> = [
  { valor: "rascunho", rotulo: "Rascunho" },
  { valor: "enviado", rotulo: "Enviado" },
  { valor: "visualizado", rotulo: "Visualizado" },
  { valor: "assinado", rotulo: "Assinado" },
  { valor: "recusado", rotulo: "Recusado" },
  { valor: "cancelado", rotulo: "Cancelado" },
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

const PRESET_CONTRATO_PADRAO = PRESETS_TEMPLATES_FMS.find(
  (p) => p.tipo === "contrato"
);

function gerarSlugArquivo(titulo: string): string {
  const limpo = titulo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return limpo || "contrato";
}

function renderizarInlinePreview(texto: string): ReactNode[] {
  const partes: ReactNode[] = [];
  const regex = /(\{\{[a-z0-9_.]+\}\}|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let ultimo = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(texto)) !== null) {
    if (match.index > ultimo) {
      partes.push(
        <Fragment key={`t-${keyIdx++}`}>
          {texto.slice(ultimo, match.index)}
        </Fragment>
      );
    }

    const token = match[0];
    if (token.startsWith("{{") && token.endsWith("}}")) {
      partes.push(
        <span
          key={`v-${keyIdx++}`}
          className="rounded bg-amber-100 px-1 py-0.5 font-mono text-xs font-medium text-amber-900 print:bg-transparent print:font-sans print:text-inherit"
          title="Variável pendente de preenchimento"
        >
          {token}
        </span>
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      partes.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      partes.push(
        <em key={`i-${keyIdx++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }

    ultimo = regex.lastIndex;
  }

  if (ultimo < texto.length) {
    partes.push(<Fragment key={`e-${keyIdx++}`}>{texto.slice(ultimo)}</Fragment>);
  }

  return partes;
}

function PreviewMarkdownContrato({
  markdown,
}: {
  markdown: string;
}) {
  const blocos = useMemo(() => {
    const linhas = markdown.replace(/\r\n/g, "\n").split("\n");
    const resultado: Array<
      | { tipo: "h1" | "h2" | "h3" | "p"; texto: string }
      | { tipo: "hr" }
      | { tipo: "li"; marcador: string; texto: string }
    > = [];
    let buffer: string[] = [];

    const flush = () => {
      if (buffer.length > 0) {
        resultado.push({ tipo: "p", texto: buffer.join(" ").trim() });
        buffer = [];
      }
    };

    for (const linhaBruta of linhas) {
      const linha = linhaBruta.trim();
      if (!linha) {
        flush();
        continue;
      }
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(linha)) {
        flush();
        resultado.push({ tipo: "hr" });
        continue;
      }
      if (linha.startsWith("### ")) {
        flush();
        resultado.push({ tipo: "h3", texto: linha.slice(4).trim() });
        continue;
      }
      if (linha.startsWith("## ")) {
        flush();
        resultado.push({ tipo: "h2", texto: linha.slice(3).trim() });
        continue;
      }
      if (linha.startsWith("# ")) {
        flush();
        resultado.push({ tipo: "h1", texto: linha.slice(2).trim() });
        continue;
      }
      const matchOrd = /^(\d+\.)\s+(.+)$/.exec(linha);
      if (matchOrd) {
        flush();
        resultado.push({
          tipo: "li",
          marcador: matchOrd[1],
          texto: matchOrd[2].trim(),
        });
        continue;
      }
      const matchUl = /^[-*•]\s+(.+)$/.exec(linha);
      if (matchUl) {
        flush();
        resultado.push({
          tipo: "li",
          marcador: "•",
          texto: matchUl[1].trim(),
        });
        continue;
      }
      buffer.push(linha);
    }

    flush();
    return resultado;
  }, [markdown]);

  if (blocos.length === 0) {
    return (
      <p className="text-sm italic text-slate-400">
        Digite o conteúdo do contrato em Markdown ou selecione um template acima
        para visualizar o preview interpolado.
      </p>
    );
  }

  return (
    <div className="space-y-3 text-[13.5px] leading-relaxed text-slate-800">
      {blocos.map((bloco, idx) => {
        switch (bloco.tipo) {
          case "h1":
            return (
              <h1
                key={idx}
                className="border-b border-slate-200 pb-2 text-lg font-bold tracking-tight text-slate-950"
              >
                {renderizarInlinePreview(bloco.texto)}
              </h1>
            );
          case "h2":
            return (
              <h2
                key={idx}
                className="pt-3 text-sm font-bold uppercase tracking-wide text-slate-900"
              >
                {renderizarInlinePreview(bloco.texto)}
              </h2>
            );
          case "h3":
            return (
              <h3 key={idx} className="pt-2 text-sm font-semibold text-slate-900">
                {renderizarInlinePreview(bloco.texto)}
              </h3>
            );
          case "hr":
            return <hr key={idx} className="my-4 border-slate-200" />;
          case "li":
            return (
              <div key={idx} className="flex gap-2 pl-2 text-justify">
                <span className="min-w-5 font-semibold text-slate-700">
                  {bloco.marcador}
                </span>
                <p className="flex-1">{renderizarInlinePreview(bloco.texto)}</p>
              </div>
            );
          case "p":
          default:
            return (
              <p key={idx} className="text-justify">
                {renderizarInlinePreview(bloco.texto)}
              </p>
            );
        }
      })}
    </div>
  );
}

function dicaOrigemVariavel(chave: string): string {
  if (chave.startsWith("cliente.")) {
    return "Preencha no cadastro do Cliente selecionado.";
  }
  if (chave.startsWith("projeto.")) {
    return "Preencha nos dados do Projeto vinculado.";
  }
  if (chave.startsWith("prestador.")) {
    return "Preencha em Configurações > Dados do Prestador.";
  }
  return "Preencha nos campos do Contrato acima.";
}

export default function PaginaEditorContrato() {
  const { contratoId } = useParams<{ contratoId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const dp = useProvedorDados();

  const ehEdicao = Boolean(contratoId);
  const queryClienteId = searchParams.get("clienteId") ?? "";
  const queryProjetoId = searchParams.get("projetoId") ?? "";
  const queryAbrirIa = searchParams.get("ia") === "true";

  const { data: contratoExistente, isLoading: carregandoContrato } =
    dp.useContrato(contratoId ?? "");
  const { data: clientes } = dp.useClientes();
  const { data: projetos } = dp.useProjetos();
  const { data: templatesContrato } = dp.useTemplates({ tipo: "contrato" });
  const { data: usuarioAtual } = dp.useCurrentUser();

  const criarContrato = dp.useCriarContrato();
  const atualizarContrato = dp.useAtualizarContrato();
  const criarTemplate = dp.useCriarTemplate();
  const uploadContratoPdf = dp.useUploadContratoPdf();

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const inicializadoRef = useRef<string | null>(null);

  const [titulo, setTitulo] = useState("Contrato de Prestação de Serviços");
  const [idCliente, setIdCliente] = useState(queryClienteId);
  const [idProjeto, setIdProjeto] = useState(queryProjetoId);
  const [idTemplate, setIdTemplate] = useState<string>("");
  const [valorTexto, setValorTexto] = useState("0");
  const [status, setStatus] = useState<StatusContrato>("rascunho");
  const [cidadeForo, setCidadeForo] = useState("");
  const [conteudoMarkdown, setConteudoMarkdown] = useState(
    ehEdicao ? "" : PRESET_CONTRATO_PADRAO?.conteudo_texto ?? ""
  );
  const [geradoPorIa, setGeradoPorIa] = useState(false);
  const [metadadosIa, setMetadadosIa] = useState<Record<string, unknown>>({});
  const [modoAssistenteIa, setModoAssistenteIa] = useState(queryAbrirIa);
  const [modoVisualizacao, setModoVisualizacao] =
    useState<ModoVisualizacao>("split");
  const [grupoVariavelAtivo, setGrupoVariavelAtivo] =
    useState<GrupoVariavelTemplate>("cliente");
  const [exportandoPdf, setExportandoPdf] = useState(false);
  const [salvandoPdfStorage, setSalvandoPdfStorage] = useState(false);

  // Hidratação ao carregar contrato existente
  useEffect(() => {
    if (!ehEdicao || !contratoExistente) return;
    if (inicializadoRef.current === contratoExistente.id) return;

    inicializadoRef.current = contratoExistente.id;
    setTitulo(contratoExistente.titulo || "Contrato de Prestação de Serviços");
    setIdCliente(contratoExistente.id_cliente || "");
    setIdProjeto(contratoExistente.id_projeto ?? "");
    setIdTemplate(contratoExistente.id_template ?? "");
    setValorTexto(String(contratoExistente.valor ?? 0));
    setStatus(contratoExistente.status ?? "rascunho");
    setConteudoMarkdown(contratoExistente.conteudo_markdown ?? "");
    setGeradoPorIa(Boolean(contratoExistente.gerado_por_ia));
    setMetadadosIa(contratoExistente.metadados_ia ?? {});
  }, [ehEdicao, contratoExistente]);

  // Preencher cidade do foro automaticamente com a cidade do prestador
  useEffect(() => {
    if (!cidadeForo && usuarioAtual?.cidade) {
      setCidadeForo(usuarioAtual.cidade);
    }
  }, [usuarioAtual?.cidade, cidadeForo]);

  // Inferir cliente e valor inicial quando /contratos/novo recebe ?projetoId=
  useEffect(() => {
    if (ehEdicao || !queryProjetoId || projetos.length === 0) return;
    const projetoEncontrado = projetos.find((p) => p.id === queryProjetoId);
    if (!projetoEncontrado) return;

    if (!idCliente && projetoEncontrado.id_cliente) {
      setIdCliente(projetoEncontrado.id_cliente);
    }
    if (Number(valorTexto) === 0 && projetoEncontrado.valor_total > 0) {
      setValorTexto(String(projetoEncontrado.valor_total));
    }
    if (titulo === "Contrato de Prestação de Serviços") {
      setTitulo(`Contrato — ${projetoEncontrado.titulo}`);
    }
  }, [ehEdicao, queryProjetoId, projetos, idCliente, valorTexto, titulo]);

  const projetosDoCliente = useMemo(() => {
    if (!idCliente) return projetos;
    return projetos.filter((p) => p.id_cliente === idCliente);
  }, [projetos, idCliente]);

  const clienteSelecionado = useMemo(
    () => clientes.find((c) => c.id === idCliente) ?? null,
    [clientes, idCliente]
  );

  const projetoSelecionado = useMemo(
    () => projetos.find((p) => p.id === idProjeto) ?? null,
    [projetos, idProjeto]
  );

  const valorNumerico = useMemo(() => {
    const normalizado = valorTexto.replace(",", ".");
    const parsed = Number(normalizado);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }, [valorTexto]);

  const presetsContrato = useMemo(
    () => PRESETS_TEMPLATES_FMS.filter((p) => p.tipo === "contrato"),
    []
  );

  const contextoInterpolacao = useMemo<ContextoInterpolacaoTemplate>(() => {
    return {
      cliente: clienteSelecionado
        ? {
            nome: clienteSelecionado.nome,
            empresa: clienteSelecionado.empresa,
            documento: clienteSelecionado.documento,
            email: clienteSelecionado.email,
            telefone: clienteSelecionado.telefone,
            endereco: clienteSelecionado.endereco,
          }
        : null,
      projeto: projetoSelecionado
        ? {
            titulo: projetoSelecionado.titulo,
            descricao: projetoSelecionado.descricao,
            valor_total: projetoSelecionado.valor_total,
            data_inicio: projetoSelecionado.data_inicio,
            data_entrega: projetoSelecionado.data_entrega,
            horas_estimadas: projetoSelecionado.horas_estimadas,
          }
        : null,
      prestador: usuarioAtual
        ? {
            nome: usuarioAtual.nome_completo,
            nome_completo: usuarioAtual.nome_completo,
            documento: usuarioAtual.documento,
            email: usuarioAtual.email,
            telefone: usuarioAtual.telefone,
            endereco: usuarioAtual.endereco,
            cidade: usuarioAtual.cidade,
            uf: usuarioAtual.uf,
          }
        : null,
      contrato: {
        valor: valorNumerico,
        cidade_foro: cidadeForo.trim() || usuarioAtual?.cidade || null,
      },
    };
  }, [
    clienteSelecionado,
    projetoSelecionado,
    usuarioAtual,
    valorNumerico,
    cidadeForo,
  ]);

  const contextoProjetoIa = useMemo<ContextoProjetoContratoIa>(() => {
    const normalizarDataIso = (valor?: string | null): string | null => {
      if (!valor) return null;
      const match = /^(\d{4}-\d{2}-\d{2})/.exec(valor.trim());
      return match ? match[1] : null;
    };

    const cidadeForoFormatada = [
      cidadeForo.trim() || usuarioAtual?.cidade?.trim() || "",
      !cidadeForo.includes("/") && usuarioAtual?.uf?.trim()
        ? usuarioAtual.uf.trim()
        : "",
    ]
      .filter(Boolean)
      .join("/");

    return {
      id: projetoSelecionado?.id,
      titulo: projetoSelecionado?.titulo || titulo.trim() || undefined,
      descricao: projetoSelecionado?.descricao || undefined,
      tipo_cobranca: projetoSelecionado?.tipo_cobranca,
      valor_total:
        valorNumerico > 0
          ? valorNumerico
          : (projetoSelecionado?.valor_total ?? null),
      valor_hora_meta: projetoSelecionado?.valor_hora_meta ?? null,
      data_inicio: normalizarDataIso(projetoSelecionado?.data_inicio),
      data_entrega: normalizarDataIso(projetoSelecionado?.data_entrega),
      horas_estimadas: projetoSelecionado?.horas_estimadas ?? null,
      cliente_nome: clienteSelecionado?.nome ?? null,
      cliente_empresa: clienteSelecionado?.empresa ?? null,
      prestador_nome: usuarioAtual?.nome_completo ?? null,
      cidade_foro: cidadeForoFormatada || null,
    };
  }, [
    projetoSelecionado,
    titulo,
    clienteSelecionado,
    usuarioAtual,
    valorNumerico,
    cidadeForo,
  ]);

  const resultadoInterpolacao = useMemo(
    () => interpolarTemplate(conteudoMarkdown, contextoInterpolacao),
    [conteudoMarkdown, contextoInterpolacao]
  );

  const variaveisDoGrupoAtivo = useMemo(
    () =>
      VARIAVEIS_CANONICAS_TEMPLATE.filter(
        (v) => v.grupo === grupoVariavelAtivo
      ),
    [grupoVariavelAtivo]
  );

  const handleSelecionarCliente = (novoIdCliente: string) => {
    setIdCliente(novoIdCliente);
    if (idProjeto) {
      const proj = projetos.find((p) => p.id === idProjeto);
      if (proj && proj.id_cliente !== novoIdCliente) {
        setIdProjeto("");
      }
    }
  };

  const handleSelecionarProjeto = (novoIdProjeto: string) => {
    const valorLimpo = novoIdProjeto === "__nenhum__" ? "" : novoIdProjeto;
    setIdProjeto(valorLimpo);

    if (valorLimpo) {
      const proj = projetos.find((p) => p.id === valorLimpo);
      if (proj) {
        if (!idCliente) {
          setIdCliente(proj.id_cliente);
        }
        if (valorNumerico === 0 && proj.valor_total > 0) {
          setValorTexto(String(proj.valor_total));
        }
      }
    }
  };

  const handleAplicarTemplate = (valorSelecionado: string) => {
    if (valorSelecionado.startsWith("preset:")) {
      const presetId = valorSelecionado.replace("preset:", "");
      const preset = presetsContrato.find((p) => p.id === presetId);
      if (preset) {
        setIdTemplate("");
        setConteudoMarkdown(preset.conteudo_texto);
        toast.success(`Preset "${preset.titulo}" aplicado ao editor.`);
      }
      return;
    }

    const template = templatesContrato.find((t) => t.id === valorSelecionado);
    if (template) {
      setIdTemplate(template.id);
      setConteudoMarkdown(template.conteudo_texto);
      toast.success(`Template "${template.titulo}" aplicado ao editor.`);
    }
  };

  const inserirVariavelNoEditor = (placeholder: string) => {
    const textarea = textareaRef.current;
    if (!textarea) {
      setConteudoMarkdown((prev) => `${prev}${prev ? " " : ""}${placeholder}`);
      return;
    }

    const inicio = textarea.selectionStart ?? conteudoMarkdown.length;
    const fim = textarea.selectionEnd ?? conteudoMarkdown.length;
    const novoTexto =
      conteudoMarkdown.slice(0, inicio) +
      placeholder +
      conteudoMarkdown.slice(fim);

    setConteudoMarkdown(novoTexto);

    requestAnimationFrame(() => {
      textarea.focus();
      const novaPosicao = inicio + placeholder.length;
      textarea.setSelectionRange(novaPosicao, novaPosicao);
    });
  };

  const localizarVariavelNoEditor = (chave: string) => {
    const placeholder = `{{${chave}}}`;
    if (modoVisualizacao === "preview") {
      setModoVisualizacao("split");
    }

    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      const idx = conteudoMarkdown.indexOf(placeholder);
      if (idx >= 0) {
        textarea.focus();
        textarea.setSelectionRange(idx, idx + placeholder.length);
      }
    });

    toast.info(dicaOrigemVariavel(chave), {
      description: `Variável pendente: ${placeholder}`,
    });
  };

  const montarPropsPdf = () => {
    const dataAtual = formatarDataBR(new Date()) ?? "";
    const localAssinatura = [
      cidadeForo.trim() || usuarioAtual?.cidade?.trim() || "",
      usuarioAtual?.uf?.trim() || "",
    ]
      .filter(Boolean)
      .join("/");

    return {
      titulo: titulo.trim() || "Contrato de Prestação de Serviços",
      conteudoMarkdown: resultadoInterpolacao.textoRenderizado,
      dataEmissao: dataAtual,
      contratanteNome: clienteSelecionado?.nome ?? undefined,
      contratanteDocumento: clienteSelecionado?.documento ?? undefined,
      contratanteEmpresa: clienteSelecionado?.empresa ?? undefined,
      contratadoNome: usuarioAtual?.nome_completo ?? undefined,
      contratadoDocumento: usuarioAtual?.documento ?? undefined,
      localAssinatura: localAssinatura || undefined,
      valorFormatado:
        valorNumerico > 0 ? formatarMoedaBRL(valorNumerico) : undefined,
    };
  };

  const salvarContratoAtual = async (
    override?: Partial<{
      titulo: string;
      conteudoMarkdown: string;
      geradoPorIa: boolean;
      metadadosIa: Record<string, unknown>;
    }>
  ): Promise<string | null> => {
    const tituloFinal = (override?.titulo ?? titulo).trim();
    const markdownFinal = override?.conteudoMarkdown ?? conteudoMarkdown;
    const flagIa = override?.geradoPorIa ?? geradoPorIa;
    const metadadosFinais = override?.metadadosIa ?? metadadosIa;

    if (!tituloFinal) {
      toast.error("Informe um título para o contrato.");
      return null;
    }
    if (!idCliente) {
      toast.error("Selecione um cliente para salvar o contrato.");
      return null;
    }

    if (ehEdicao && contratoId) {
      await atualizarContrato.mutateAsync({
        id: contratoId,
        dados: {
          titulo: tituloFinal,
          id_cliente: idCliente,
          id_projeto: idProjeto || null,
          id_template: idTemplate || null,
          valor: valorNumerico,
          status,
          conteudo_markdown: markdownFinal,
          gerado_por_ia: flagIa,
          metadados_ia: metadadosFinais,
        },
      });
      return contratoId;
    }

    const criado = await criarContrato.mutateAsync({
      titulo: tituloFinal,
      id_cliente: idCliente,
      id_projeto: idProjeto || null,
      id_template: idTemplate || null,
      valor: valorNumerico,
      status,
      conteudo_markdown: markdownFinal,
      gerado_por_ia: flagIa,
      metadados_ia: metadadosFinais,
    });
    inicializadoRef.current = criado.id;
    navigate(`/contratos/${criado.id}`, { replace: true });
    return criado.id;
  };

  const handleAplicarContratoIaNoEditor = (dados: DadosContratoGeradoIA) => {
    if (dados.titulo.trim()) {
      setTitulo(dados.titulo.trim());
    }
    setConteudoMarkdown(dados.conteudoMarkdown);
    setGeradoPorIa(true);
    if (dados.metadadosIa) {
      setMetadadosIa(
        dados.metadadosIa as unknown as Record<string, unknown>
      );
    }
    setModoAssistenteIa(false);
    toast.success("Contrato gerado com IA aplicado ao editor.");
  };

  const handleSalvarContratoIa = async (dados: DadosContratoGeradoIA) => {
    const tituloFinal = dados.titulo.trim() || titulo;
    const metaFinal = dados.metadadosIa
      ? (dados.metadadosIa as unknown as Record<string, unknown>)
      : metadadosIa;

    setTitulo(tituloFinal);
    setConteudoMarkdown(dados.conteudoMarkdown);
    setGeradoPorIa(true);
    setMetadadosIa(metaFinal);

    try {
      const idSalvo = await salvarContratoAtual({
        titulo: tituloFinal,
        conteudoMarkdown: dados.conteudoMarkdown,
        geradoPorIa: true,
        metadadosIa: metaFinal,
      });
      if (idSalvo) {
        setModoAssistenteIa(false);
      }
    } catch {
      // Erro já exibido pelo hook
    }
  };

  const handleSalvarComoTemplateIa = async (dados: DadosContratoGeradoIA) => {
    const tituloTemplate =
      dados.titulo.trim() || "Template de Contrato (IA)";
    try {
      await criarTemplate.mutateAsync({
        tipo: "contrato",
        titulo: tituloTemplate,
        descricao:
          "Template de contrato gerado com IA preservando variáveis {{...}}.",
        conteudo_texto: dados.conteudoMarkdown,
        variaveis: extrairVariaveisTemplate(dados.conteudoMarkdown),
      });
      toast.success(`Template "${tituloTemplate}" salvo na biblioteca.`);
    } catch {
      // Erro já exibido pelo hook
    }
  };

  const handleSalvar = async () => {
    try {
      await salvarContratoAtual();
    } catch {
      // Erro já exibido pelo hook
    }
  };

  const handleExportarPdf = async () => {
    setExportandoPdf(true);
    try {
      const { gerarBlobPdfContrato } = await import(
        "@/componentes/contratos/DocumentoContratoPDF"
      );
      const blob = await gerarBlobPdfContrato(montarPropsPdf());
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${gerarSlugArquivo(titulo)}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success("PDF vetorial gerado e baixado com sucesso.");
    } catch (err) {
      console.error("Erro ao gerar PDF do contrato:", err);
      toast.error("Não foi possível gerar o PDF do contrato.");
    } finally {
      setExportandoPdf(false);
    }
  };

  const handleSalvarPdfNoProjeto = async () => {
    setSalvandoPdfStorage(true);
    try {
      let idAtual = contratoId ?? null;
      if (!idAtual) {
        idAtual = await salvarContratoAtual();
        if (!idAtual) return;
      }

      const { gerarBlobPdfContrato } = await import(
        "@/componentes/contratos/DocumentoContratoPDF"
      );
      const blob = await gerarBlobPdfContrato(montarPropsPdf());
      const nomeArquivo = `${gerarSlugArquivo(titulo)}.pdf`;

      await uploadContratoPdf.mutateAsync({
        idContrato: idAtual,
        blob,
        nomeArquivo,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Falha ao enviar PDF ao Storage.";
      if (msg.toLowerCase().includes("storage")) {
        toast.warning(
          "Firebase Storage não está ativo neste plano (Spark). Use 'Exportar PDF' para baixar diretamente no seu dispositivo."
        );
      }
    } finally {
      setSalvandoPdfStorage(false);
    }
  };

  const handleImprimir = () => {
    window.print();
  };

  if (ehEdicao && carregandoContrato) {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-[460px] w-full" />
      </div>
    );
  }

  if (ehEdicao && !carregandoContrato && !contratoExistente) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center justify-center gap-4 p-8 text-center">
        <FileText className="h-12 w-12 text-muted-foreground/60" />
        <h1 className="text-xl font-semibold">Contrato não encontrado</h1>
        <p className="text-sm text-muted-foreground">
          O contrato solicitado não existe ou você não tem permissão para
          visualizá-lo.
        </p>
        <Button asChild>
          <Link to="/contratos">Voltar para Contratos</Link>
        </Button>
      </div>
    );
  }

  const salvandoContrato =
    criarContrato.isPending || atualizarContrato.isPending;

  const dataAtualFormatada = formatarDataBR(new Date()) ?? "";
  const localAssinaturaPreview = [
    cidadeForo.trim() || usuarioAtual?.cidade?.trim() || "",
    usuarioAtual?.uf?.trim() || "",
  ]
    .filter(Boolean)
    .join("/");

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 p-4 md:p-6">
      {/* Barra superior de ações */}
      <div className="contrato-ocultar-impressao flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" asChild>
            <Link to="/contratos" aria-label="Voltar para lista de contratos">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
                {ehEdicao ? "Editar Contrato" : "Novo Contrato"}
              </h1>
              {contratoExistente?.arquivo_pdf_path && (
                <Badge
                  variant="outline"
                  className="gap-1 border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-3 w-3" />
                  PDF salvo no projeto
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground md:text-sm">
              Interpolação determinística em tempo real e exportação PDF vetorial
              A4.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={modoAssistenteIa ? "default" : "secondary"}
            size="sm"
            onClick={() => setModoAssistenteIa((prev) => !prev)}
          >
            <Sparkles className="h-4 w-4" />
            {modoAssistenteIa ? "Voltar ao Editor Manual" : "Criar/Refinar com IA"}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleImprimir}
          >
            <Printer className="h-4 w-4" />
            Imprimir
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleExportarPdf()}
            disabled={exportandoPdf}
          >
            {exportandoPdf ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Exportar PDF
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleSalvarPdfNoProjeto()}
            disabled={
              salvandoPdfStorage ||
              uploadContratoPdf.isPending ||
              salvandoContrato
            }
          >
            {salvandoPdfStorage || uploadContratoPdf.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CloudUpload className="h-4 w-4" />
            )}
            Salvar PDF no Projeto
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => void handleSalvar()}
            disabled={salvandoContrato}
          >
            {salvandoContrato ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Salvar Contrato
          </Button>
        </div>
      </div>

      {/* Metadados do Contrato */}
      <Card className="contrato-ocultar-impressao">
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Dados do Contrato</CardTitle>
          <CardDescription>
            Os campos selecionados alimentam automaticamente as variáveis{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">
              {"{{cliente.*}}"}
            </code>
            ,{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">
              {"{{projeto.*}}"}
            </code>{" "}
            e{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">
              {"{{contrato.*}}"}
            </code>
            .
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5 md:col-span-2 lg:col-span-1">
            <Label htmlFor="contrato-titulo">Título do contrato *</Label>
            <Input
              id="contrato-titulo"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ex.: Contrato de Desenvolvimento Web"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Cliente *</Label>
            <Select value={idCliente} onValueChange={handleSelecionarCliente}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione um cliente" />
              </SelectTrigger>
              <SelectContent>
                {clientes.length === 0 ? (
                  <SelectItem value="__sem_clientes__" disabled>
                    Nenhum cliente cadastrado
                  </SelectItem>
                ) : (
                  clientes.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nome}
                      {c.empresa ? ` (${c.empresa})` : ""}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Projeto (opcional)</Label>
            <Select
              value={idProjeto || "__nenhum__"}
              onValueChange={handleSelecionarProjeto}
            >
              <SelectTrigger>
                <SelectValue placeholder="Vincular a um projeto" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__nenhum__">Sem projeto vinculado</SelectItem>
                {projetosDoCliente.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.titulo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Aplicar Template / Preset</Label>
            <Select onValueChange={handleAplicarTemplate}>
              <SelectTrigger>
                <SelectValue placeholder="Carregar minuta pronta..." />
              </SelectTrigger>
              <SelectContent>
                {presetsContrato.map((preset) => (
                  <SelectItem key={preset.id} value={`preset:${preset.id}`}>
                    [Preset FMS] {preset.titulo}
                  </SelectItem>
                ))}
                {templatesContrato.map((tpl) => (
                  <SelectItem key={tpl.id} value={tpl.id}>
                    {tpl.titulo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="contrato-valor">Valor (R$)</Label>
              <Input
                id="contrato-valor"
                type="number"
                min="0"
                step="0.01"
                value={valorTexto}
                onChange={(e) => setValorTexto(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select
                value={status}
                onValueChange={(v) => setStatus(v as StatusContrato)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {OPCOES_STATUS.map((op) => (
                    <SelectItem key={op.valor} value={op.valor}>
                      {op.rotulo}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="contrato-foro">Cidade do foro</Label>
            <Input
              id="contrato-foro"
              value={cidadeForo}
              onChange={(e) => setCidadeForo(e.target.value)}
              placeholder="Ex.: São Paulo/SP"
            />
          </div>
        </CardContent>
      </Card>

      {/* Modo Assistente de Contrato com IA (Split-Screen) */}
      {modoAssistenteIa ? (
        <AssistenteContratoIA
          contextoProjeto={contextoProjetoIa}
          contextoInterpolacao={contextoInterpolacao}
          tituloInicial={titulo}
          markdownInicial={ehEdicao ? conteudoMarkdown : undefined}
          salvandoContrato={salvandoContrato}
          salvandoTemplate={criarTemplate.isPending}
          onAplicarNoEditor={handleAplicarContratoIaNoEditor}
          onSalvarContrato={handleSalvarContratoIa}
          onSalvarComoTemplate={handleSalvarComoTemplateIa}
        />
      ) : (
        <>
      {/* Banner de variáveis pendentes */}
      {resultadoInterpolacao.variaveisPendentes.length > 0 && (
        <div className="contrato-ocultar-impressao flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50/80 p-3.5 text-amber-950 dark:border-amber-800/80 dark:bg-amber-950/30 dark:text-amber-200">
          <div className="flex items-center gap-2 text-sm font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              {resultadoInterpolacao.variaveisPendentes.length} variável(is)
              ainda sem dados preenchidos (clique para localizar no editor):
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {resultadoInterpolacao.variaveisPendentes.map((chave) => (
              <button
                key={chave}
                type="button"
                onClick={() => localizarVariavelNoEditor(chave)}
                className="rounded-md border border-amber-400/70 bg-white px-2 py-0.5 font-mono text-xs text-amber-900 transition-colors hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-200 dark:hover:bg-amber-900/60"
              >
                {`{{${chave}}}`}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Barra de inserção rápida de variáveis + seletor de modo */}
      <div className="contrato-ocultar-impressao flex flex-col gap-3 rounded-lg border bg-card p-3.5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5" />
              Inserir variável:
            </span>
            {GRUPOS_VARIAVEIS.map((g) => (
              <Button
                key={g.grupo}
                type="button"
                size="sm"
                variant={grupoVariavelAtivo === g.grupo ? "secondary" : "ghost"}
                className="h-7 px-2.5 text-xs"
                onClick={() => setGrupoVariavelAtivo(g.grupo)}
              >
                {g.rotulo}
              </Button>
            ))}
          </div>

          {/* Alternador Editor / Split / Preview */}
          <div className="inline-flex items-center rounded-md border bg-muted/40 p-0.5">
            <Button
              type="button"
              size="sm"
              variant={modoVisualizacao === "editor" ? "default" : "ghost"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setModoVisualizacao("editor")}
            >
              <FileCode2 className="h-3.5 w-3.5" />
              Editor
            </Button>
            <Button
              type="button"
              size="sm"
              variant={modoVisualizacao === "split" ? "default" : "ghost"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setModoVisualizacao("split")}
            >
              <Columns2 className="h-3.5 w-3.5" />
              Split
            </Button>
            <Button
              type="button"
              size="sm"
              variant={modoVisualizacao === "preview" ? "default" : "ghost"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setModoVisualizacao("preview")}
            >
              <Eye className="h-3.5 w-3.5" />
              Preview
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {variaveisDoGrupoAtivo.map((variavel) => (
            <button
              key={variavel.chave}
              type="button"
              onClick={() => inserirVariavelNoEditor(variavel.placeholder)}
              title={variavel.descricao}
              className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-xs text-foreground transition-colors hover:border-primary/50 hover:bg-accent"
            >
              <span className="font-medium">{variavel.rotulo}</span>
              <span className="font-mono text-[10px] text-muted-foreground">
                {variavel.placeholder}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Área principal: Editor Markdown e/ou Preview Interpolado */}
      <div
        className={cn(
          "grid gap-4",
          modoVisualizacao === "split"
            ? "grid-cols-1 lg:grid-cols-2"
            : "grid-cols-1"
        )}
      >
        {/* Editor Markdown */}
        {modoVisualizacao !== "preview" && (
          <Card className="contrato-ocultar-impressao flex flex-col">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold">
                  Editor Markdown
                </CardTitle>
                <span className="text-xs text-muted-foreground">
                  {resultadoInterpolacao.variaveisEncontradas.length} variável(is)
                  detectada(s)
                </span>
              </div>
            </CardHeader>
            <CardContent className="flex-1">
              <Textarea
                ref={textareaRef}
                value={conteudoMarkdown}
                onChange={(e) => setConteudoMarkdown(e.target.value)}
                placeholder="# CONTRATO DE PRESTAÇÃO DE SERVIÇOS..."
                className="min-h-[540px] resize-y font-mono text-xs leading-relaxed md:text-sm"
              />
            </CardContent>
          </Card>
        )}

        {/* Preview Interpolado (também usado como fonte limpa para @media print) */}
        <div
          className={cn(
            "contrato-area-impressao rounded-lg border bg-white p-6 text-slate-900 shadow-sm md:p-10",
            modoVisualizacao === "editor" && "hidden print:block"
          )}
        >
          {/* Cabeçalho discreto do documento */}
          <div className="mb-6 flex items-end justify-between border-b border-slate-200 pb-3 text-xs text-slate-500">
            <span className="font-semibold text-slate-700">
              {titulo || "Contrato de Prestação de Serviços"}
            </span>
            <span>{dataAtualFormatada}</span>
          </div>

          <PreviewMarkdownContrato
            markdown={resultadoInterpolacao.textoRenderizado}
          />

          {/* Bloco de assinaturas protegido contra quebra na impressão */}
          <div className="contrato-bloco-assinaturas mt-10 border-t border-slate-200 pt-6">
            <p className="mb-8 text-right text-xs text-slate-600">
              {localAssinaturaPreview
                ? `${localAssinaturaPreview}, ${dataAtualFormatada}.`
                : `Emitido em ${dataAtualFormatada}.`}
            </p>
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
              <div className="pt-8">
                <div className="mb-2 border-b border-slate-400" />
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Contratante
                </p>
                <p className="text-xs font-semibold text-slate-900">
                  {clienteSelecionado?.nome || "____________________________"}
                </p>
                {clienteSelecionado?.empresa && (
                  <p className="text-[11px] text-slate-500">
                    {clienteSelecionado.empresa}
                  </p>
                )}
                {clienteSelecionado?.documento && (
                  <p className="text-[11px] text-slate-500">
                    CPF/CNPJ: {clienteSelecionado.documento}
                  </p>
                )}
              </div>

              <div className="pt-8">
                <div className="mb-2 border-b border-slate-400" />
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Contratado(a)
                </p>
                <p className="text-xs font-semibold text-slate-900">
                  {usuarioAtual?.nome_completo || "____________________________"}
                </p>
                {usuarioAtual?.documento && (
                  <p className="text-[11px] text-slate-500">
                    CPF/CNPJ: {usuarioAtual.documento}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
