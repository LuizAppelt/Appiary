import { Fragment, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Code2,
  Download,
  Eye,
  FileEdit,
  FileText,
  Loader2,
  Save,
  Sparkles,
  StopCircle,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import type {
  ClausulaContratoIa,
  EntradaExplicarClausula,
  SaidaExplicarClausula,
} from "@/lib/ia/tipos-ia";
import {
  formatarDataBR,
  interpolarTemplate,
  type ContextoInterpolacaoTemplate,
} from "@/lib/interpolador-template";
import { formatarMoedaBRL } from "@/lib/rentabilidade";
import { cn } from "@/lib/utilitarios";
import { Button } from "@/componentes/ui/botao-ui";
import { Badge } from "@/componentes/ui/emblema";
import { Textarea } from "@/componentes/ui/area-texto";
import { BannerAvisoLegal } from "./BannerAvisoLegal";
import { PopoverEntendaClausula } from "./PopoverEntendaClausula";

export type ModoPreviewContrato = "preenchido" | "template" | "editar";

export interface PreviewContratoVivoProps {
  titulo: string;
  preambuloMarkdown: string;
  clausulas: ClausulaContratoIa[];
  blocoAssinaturasMarkdown: string;
  markdownCompleto: string;
  avisoLegal: string;
  checklistRevisao?: string[];
  contextoInterpolacao: ContextoInterpolacaoTemplate;
  gerando: boolean;
  statusStream?: string;
  textoStream?: string;
  clausulaAlvoId?: string | null;
  salvandoContrato?: boolean;
  salvandoTemplate?: boolean;
  onCancelarGeracao?: () => void;
  onEditarManualmente: (novoMarkdown: string) => void;
  onSelecionarClausulaAlvo?: (id: string | null) => void;
  onExplicarClausula: (
    entrada: EntradaExplicarClausula
  ) => Promise<SaidaExplicarClausula>;
  onSugerirAjusteClausula?: (clausulaId: string, sugestao: string) => void;
  onSalvarContrato?: () => void | Promise<void>;
  onSalvarComoTemplate?: () => void | Promise<void>;
  onAplicarNoEditor?: () => void;
  onLocalizarVariavel?: (chave: string) => void;
}

function gerarSlugArquivo(titulo: string): string {
  const limpo = titulo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return limpo || "contrato-ia";
}

function renderizarInline(texto: string): ReactNode[] {
  const partes: ReactNode[] = [];
  const regex = /(\{\{[a-z0-9_.]+\}\}|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let ultimo = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(texto)) !== null) {
    if (match.index > ultimo) {
      partes.push(
        <Fragment key={`t-${idx++}`}>
          {texto.slice(ultimo, match.index)}
        </Fragment>
      );
    }

    const token = match[0];
    if (token.startsWith("{{") && token.endsWith("}}")) {
      partes.push(
        <span
          key={`v-${idx++}`}
          className="rounded bg-amber-100 px-1 py-0.5 font-mono text-xs font-medium text-amber-900"
          title="Variável de template"
        >
          {token}
        </span>
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      partes.push(
        <strong key={`b-${idx++}`} className="font-semibold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      partes.push(
        <em key={`i-${idx++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }

    ultimo = regex.lastIndex;
  }

  if (ultimo < texto.length) {
    partes.push(<Fragment key={`e-${idx++}`}>{texto.slice(ultimo)}</Fragment>);
  }

  return partes;
}

function RenderizadorMarkdownSimples({ markdown }: { markdown: string }) {
  const linhas = markdown.replace(/\r\n/g, "\n").split("\n");

  return (
    <div className="space-y-2 text-[13px] leading-relaxed text-slate-800">
      {linhas.map((linhaBruta, idx) => {
        const linha = linhaBruta.trim();
        if (!linha) return null;

        if (/^(-{3,}|\*{3,}|_{3,})$/.test(linha)) {
          return <hr key={idx} className="my-3 border-slate-200" />;
        }
        if (linha.startsWith("# ")) {
          return (
            <h1
              key={idx}
              className="border-b border-slate-200 pb-2 text-base font-bold text-slate-950"
            >
              {renderizarInline(linha.slice(2).trim())}
            </h1>
          );
        }
        if (linha.startsWith("## ")) {
          return (
            <h2
              key={idx}
              className="pt-1 text-xs font-bold uppercase tracking-wide text-slate-900"
            >
              {renderizarInline(linha.slice(3).trim())}
            </h2>
          );
        }
        if (linha.startsWith("### ")) {
          return (
            <h3 key={idx} className="text-xs font-semibold text-slate-900">
              {renderizarInline(linha.slice(4).trim())}
            </h3>
          );
        }
        const matchLista = /^(\d+\.|[-*•])\s+(.+)$/.exec(linha);
        if (matchLista) {
          return (
            <div key={idx} className="flex gap-2 pl-2 text-justify">
              <span className="min-w-4 font-semibold text-slate-700">
                {matchLista[1] === "-" || matchLista[1] === "*"
                  ? "•"
                  : matchLista[1]}
              </span>
              <p className="flex-1">{renderizarInline(matchLista[2].trim())}</p>
            </div>
          );
        }
        return (
          <p key={idx} className="text-justify">
            {renderizarInline(linha)}
          </p>
        );
      })}
    </div>
  );
}

export function PreviewContratoVivo({
  titulo,
  preambuloMarkdown,
  clausulas,
  blocoAssinaturasMarkdown,
  markdownCompleto,
  avisoLegal,
  checklistRevisao = [],
  contextoInterpolacao,
  gerando,
  statusStream,
  textoStream,
  clausulaAlvoId,
  salvandoContrato = false,
  salvandoTemplate = false,
  onCancelarGeracao,
  onEditarManualmente,
  onSelecionarClausulaAlvo,
  onExplicarClausula,
  onSugerirAjusteClausula,
  onSalvarContrato,
  onSalvarComoTemplate,
  onAplicarNoEditor,
  onLocalizarVariavel,
}: PreviewContratoVivoProps) {
  const [modo, setModo] = useState<ModoPreviewContrato>("preenchido");
  const [exportandoPdf, setExportandoPdf] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const resultadoInterpolacao = useMemo(
    () => interpolarTemplate(markdownCompleto, contextoInterpolacao),
    [markdownCompleto, contextoInterpolacao]
  );

  const preambuloExibido = useMemo(() => {
    if (!preambuloMarkdown.trim()) return "";
    return modo === "preenchido"
      ? interpolarTemplate(preambuloMarkdown, contextoInterpolacao)
          .textoRenderizado
      : preambuloMarkdown;
  }, [preambuloMarkdown, modo, contextoInterpolacao]);

  const assinaturasExibidas = useMemo(() => {
    if (!blocoAssinaturasMarkdown.trim()) return "";
    return modo === "preenchido"
      ? interpolarTemplate(blocoAssinaturasMarkdown, contextoInterpolacao)
          .textoRenderizado
      : blocoAssinaturasMarkdown;
  }, [blocoAssinaturasMarkdown, modo, contextoInterpolacao]);

  const temConteudo =
    clausulas.length > 0 || markdownCompleto.trim().length > 0;

  const localizarVariavel = (chave: string) => {
    const placeholder = `{{${chave}}}`;
    onLocalizarVariavel?.(chave);
    setModo("editar");

    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      const idx = markdownCompleto.indexOf(placeholder);
      if (idx >= 0) {
        textarea.focus();
        textarea.setSelectionRange(idx, idx + placeholder.length);
      }
    });
  };

  const handleExportarPdf = async () => {
    if (!temConteudo) return;
    setExportandoPdf(true);
    try {
      const { gerarBlobPdfContrato } = await import(
        "@/componentes/contratos/DocumentoContratoPDF"
      );

      const valorBruto =
        contextoInterpolacao.contrato?.valor ??
        contextoInterpolacao.projeto?.valor_total;
      const valorNumerico =
        typeof valorBruto === "number" ? valorBruto : Number(valorBruto ?? 0);
      const localAssinatura = [
        contextoInterpolacao.contrato?.cidade_foro ||
          contextoInterpolacao.prestador?.cidade ||
          "",
        contextoInterpolacao.prestador?.uf || "",
      ]
        .filter(Boolean)
        .join("/");

      const blob = await gerarBlobPdfContrato({
        titulo: titulo.trim() || "Contrato de Prestação de Serviços",
        conteudoMarkdown: resultadoInterpolacao.textoRenderizado,
        dataEmissao: formatarDataBR(new Date()) ?? undefined,
        contratanteNome: contextoInterpolacao.cliente?.nome ?? undefined,
        contratanteDocumento:
          contextoInterpolacao.cliente?.documento ?? undefined,
        contratanteEmpresa: contextoInterpolacao.cliente?.empresa ?? undefined,
        contratadoNome:
          contextoInterpolacao.prestador?.nome ??
          contextoInterpolacao.prestador?.nome_completo ??
          undefined,
        contratadoDocumento:
          contextoInterpolacao.prestador?.documento ?? undefined,
        localAssinatura: localAssinatura || undefined,
        valorFormatado:
          Number.isFinite(valorNumerico) && valorNumerico > 0
            ? formatarMoedaBRL(valorNumerico)
            : undefined,
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${gerarSlugArquivo(titulo)}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success("PDF vetorial exportado com sucesso.");
    } catch (err) {
      console.error("Erro ao exportar PDF do contrato IA:", err);
      toast.error("Não foi possível exportar o PDF do contrato.");
    } finally {
      setExportandoPdf(false);
    }
  };

  return (
    <div className="flex h-full flex-col gap-3 rounded-lg border bg-card p-4">
      {/* Banner de Aviso Legal fixo no topo do preview */}
      <BannerAvisoLegal texto={avisoLegal} compacto />

      {/* Barra de modos e ações */}
      <div className="flex flex-col gap-2.5 border-b pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="group"
          aria-label="Modo de visualização do contrato"
          className="inline-flex flex-wrap items-center rounded-md border bg-muted/40 p-0.5"
        >
          <Button
            type="button"
            size="sm"
            variant={modo === "preenchido" ? "default" : "ghost"}
            className="h-7 px-2.5 text-xs"
            onClick={() => setModo("preenchido")}
          >
            <Eye className="h-3.5 w-3.5" />
            Preenchido
          </Button>
          <Button
            type="button"
            size="sm"
            variant={modo === "template" ? "default" : "ghost"}
            className="h-7 px-2.5 text-xs"
            onClick={() => setModo("template")}
          >
            <Code2 className="h-3.5 w-3.5" />
            {"Template ({{variáveis}})"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={modo === "editar" ? "default" : "ghost"}
            className="h-7 px-2.5 text-xs"
            onClick={() => setModo("editar")}
          >
            <FileEdit className="h-3.5 w-3.5" />
            Editar Manualmente
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onAplicarNoEditor && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-7 text-xs"
              disabled={!temConteudo || gerando}
              onClick={onAplicarNoEditor}
            >
              <Check className="h-3.5 w-3.5" />
              Aplicar no Editor
            </Button>
          )}

          {onSalvarComoTemplate && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              disabled={!temConteudo || gerando || salvandoTemplate}
              onClick={() => void onSalvarComoTemplate()}
            >
              {salvandoTemplate ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <BookmarkPlus className="h-3.5 w-3.5" />
              )}
              Salvar como Template
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            disabled={!temConteudo || gerando || exportandoPdf}
            onClick={() => void handleExportarPdf()}
          >
            {exportandoPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Exportar PDF
          </Button>

          {onSalvarContrato && (
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs"
              disabled={!temConteudo || gerando || salvandoContrato}
              onClick={() => void onSalvarContrato()}
            >
              {salvandoContrato ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Salvar Contrato
            </Button>
          )}
        </div>
      </div>

      {/* Indicador clicável de variáveis pendentes */}
      {temConteudo &&
        !gerando &&
        resultadoInterpolacao.variaveisPendentes.length > 0 && (
          <div
            data-testid="indicador-variaveis-pendentes"
            className="flex flex-col gap-1.5 rounded-lg border border-amber-300 bg-amber-50/70 p-2.5 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
          >
            <div className="flex items-center gap-1.5 font-medium">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                {resultadoInterpolacao.variaveisPendentes.length} variável(is)
                pendente(s) (clique para localizar e editar):
              </span>
            </div>
            <div className="flex flex-wrap gap-1">
              {resultadoInterpolacao.variaveisPendentes.map((chave) => (
                <button
                  key={chave}
                  type="button"
                  onClick={() => localizarVariavel(chave)}
                  className="rounded border border-amber-400/80 bg-white px-2 py-0.5 font-mono text-[11px] text-amber-900 transition-colors hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200"
                >
                  {`{{${chave}}}`}
                </button>
              ))}
            </div>
          </div>
        )}

      {/* Área principal do preview */}
      <div className="flex-1 overflow-y-auto">
        {gerando ? (
          <div className="flex flex-col gap-3 rounded-lg border bg-white p-5 text-slate-900 shadow-xs">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2 text-xs font-medium text-primary">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{statusStream || "Gerando contrato com IA..."}</span>
              </div>
              {onCancelarGeracao && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs text-destructive hover:text-destructive"
                  onClick={onCancelarGeracao}
                >
                  <StopCircle className="h-3.5 w-3.5" />
                  Cancelar
                </Button>
              )}
            </div>

            {textoStream ? (
              <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-700">
                {textoStream}
              </pre>
            ) : (
              <div className="space-y-2 py-8 text-center text-xs text-slate-500">
                <Sparkles className="mx-auto h-6 w-6 animate-pulse text-primary" />
                <p>Redigindo cláusulas jurídicas personalizadas em PT-BR...</p>
              </div>
            )}
          </div>
        ) : !temConteudo ? (
          <div className="flex h-full min-h-[360px] flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/20 p-8 text-center">
            <FileText className="h-10 w-10 text-muted-foreground/50" />
            <h4 className="text-sm font-semibold text-foreground">
              Preview vivo do contrato
            </h4>
            <p className="max-w-sm text-xs text-muted-foreground">
              Responda à entrevista guiada ao lado para ver a minuta sendo
              montada em tempo real, com variáveis{" "}
              <code className="font-mono">{"{{...}}"}</code> e botão{" "}
              <strong>Entenda</strong> em cada cláusula.
            </p>
          </div>
        ) : modo === "editar" ? (
          <Textarea
            ref={textareaRef}
            aria-label="Editor manual do contrato em Markdown"
            value={markdownCompleto}
            onChange={(e) => onEditarManualmente(e.target.value)}
            className="min-h-[460px] resize-y font-mono text-xs leading-relaxed"
          />
        ) : (
          <div
            data-testid="preview-contrato-documento"
            className="space-y-4 rounded-lg border bg-white p-5 text-slate-900 shadow-xs md:p-7"
          >
            {/* Cabeçalho do documento */}
            <div className="border-b border-slate-200 pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-950">
                  {titulo}
                </h2>
                <Badge
                  variant="outline"
                  className="border-slate-300 text-[10px] text-slate-600"
                >
                  {modo === "preenchido"
                    ? "Visualização Preenchida"
                    : "Modo Template ({{variáveis}})"}
                </Badge>
              </div>
            </div>

            {/* Preâmbulo */}
            {preambuloExibido && (
              <RenderizadorMarkdownSimples markdown={preambuloExibido} />
            )}

            {/* Cláusulas estruturadas com botão "Entenda" por cláusula */}
            {clausulas.length > 0 ? (
              <div className="space-y-3">
                {clausulas.map((clausula) => {
                  const selecionada = clausulaAlvoId === clausula.id;
                  const textoClausula =
                    modo === "preenchido"
                      ? interpolarTemplate(
                          clausula.conteudo_markdown,
                          contextoInterpolacao
                        ).textoRenderizado
                      : clausula.conteudo_markdown;

                  return (
                    <section
                      key={clausula.id}
                      data-testid={`clausula-card-${clausula.id}`}
                      className={cn(
                        "rounded-lg border p-3.5 transition-colors",
                        selecionada
                          ? "border-primary bg-primary/5"
                          : clausula.foi_alterada
                            ? "border-emerald-300 bg-emerald-50/40"
                            : "border-slate-200 bg-slate-50/40"
                      )}
                    >
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                            Cláusula {clausula.numero} — {clausula.titulo}
                          </h3>
                          {clausula.foi_alterada && (
                            <Badge
                              variant="outline"
                              className="h-5 border-emerald-400 bg-emerald-100/80 px-1.5 text-[10px] text-emerald-900"
                            >
                              Atualizada
                            </Badge>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          {onSelecionarClausulaAlvo && (
                            <Button
                              type="button"
                              variant={selecionada ? "secondary" : "ghost"}
                              size="sm"
                              className="h-7 gap-1 px-2 text-xs text-slate-700"
                              onClick={() =>
                                onSelecionarClausulaAlvo(
                                  selecionada ? null : clausula.id
                                )
                              }
                            >
                              <Target className="h-3 w-3" />
                              {selecionada ? "Alvo ativo" : "Refinar"}
                            </Button>
                          )}

                          <PopoverEntendaClausula
                            tituloClausula={`Cláusula ${clausula.numero} — ${clausula.titulo}`}
                            textoClausula={textoClausula}
                            onExplicar={onExplicarClausula}
                            onSugerirAjuste={
                              onSugerirAjusteClausula
                                ? (sugestao) =>
                                    onSugerirAjusteClausula(
                                      clausula.id,
                                      sugestao
                                    )
                                : undefined
                            }
                          />
                        </div>
                      </div>

                      <RenderizadorMarkdownSimples markdown={textoClausula} />

                      {clausula.resumo_leigo && (
                        <p className="mt-2 border-t border-slate-200/80 pt-1.5 text-[11px] italic text-slate-500">
                          Resumo simples: {clausula.resumo_leigo}
                        </p>
                      )}
                    </section>
                  );
                })}
              </div>
            ) : (
              <RenderizadorMarkdownSimples
                markdown={
                  modo === "preenchido"
                    ? resultadoInterpolacao.textoRenderizado
                    : markdownCompleto
                }
              />
            )}

            {/* Bloco de Assinaturas */}
            {assinaturasExibidas && (
              <div className="pt-2">
                <RenderizadorMarkdownSimples markdown={assinaturasExibidas} />
              </div>
            )}

            {/* Checklist de revisão humana */}
            {checklistRevisao.length > 0 && (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-slate-900">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Checklist de revisão antes de enviar
                </p>
                <ul className="space-y-1 pl-1">
                  {checklistRevisao.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="text-slate-400">•</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
