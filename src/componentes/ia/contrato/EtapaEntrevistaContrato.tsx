import { useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
} from "lucide-react";
import type {
  BlocoEntrevistaContrato,
  ContextoProjetoContratoIa,
  PerfilContratoIa,
  SaidaEntrevistaContrato,
} from "@/lib/ia/tipos-ia";
import type { ResumoBlocoEntrevista } from "@/lib/ia/hooks/use-contrato-ia";
import { formatarDataBR } from "@/lib/interpolador-template";
import { formatarMoedaBRL } from "@/lib/rentabilidade";
import { cn } from "@/lib/utilitarios";
import { Button } from "@/componentes/ui/botao-ui";
import { Badge } from "@/componentes/ui/emblema";
import { Progress } from "@/componentes/ui/barra-progresso";
import { Textarea } from "@/componentes/ui/area-texto";
import { CardEntendaClausula } from "./CardEntendaClausula";

export interface EtapaEntrevistaContratoProps {
  tom: PerfilContratoIa;
  onAlterarTom: (tom: PerfilContratoIa) => void;
  perguntaAtual: SaidaEntrevistaContrato | null;
  resumosParciais: ResumoBlocoEntrevista[];
  totalRespostas: number;
  contextoProjeto?: ContextoProjetoContratoIa;
  carregando: boolean;
  erro: string | null;
  gerando: boolean;
  onIniciar: () => void;
  onResponder: (resposta: string) => Promise<unknown>;
  onGerarContrato: () => void;
}

const OPCOES_TOM: Array<{
  valor: PerfilContratoIa;
  rotulo: string;
  descricao: string;
}> = [
  {
    valor: "protetivo",
    rotulo: "🛡️ Protetivo",
    descricao: "Maior proteção contra atrasos, alterações e inadimplência",
  },
  {
    valor: "equilibrado",
    rotulo: "⚖️ Equilibrado (Recomendado)",
    descricao: "Proteção justa para freelancer e cliente",
  },
  {
    valor: "flexivel",
    rotulo: "🤝 Flexível",
    descricao: "Linguagem mais leve e colaborativa",
  },
];

const ROTULO_BLOCO: Record<BlocoEntrevistaContrato, string> = {
  objeto_entregaveis: "Objeto e Entregáveis",
  nao_incluso: "O que NÃO está incluso",
  prazo_dependencias: "Prazos e Dependências",
  valor_pagamento: "Valor e Pagamento",
  revisoes_alteracoes: "Revisões e Alterações",
  propriedade_intelectual: "Propriedade Intelectual",
  confidencialidade_lgpd: "Confidencialidade e LGPD",
  atraso_rescisao_multa: "Atraso, Rescisão e Multa",
  vinculo_foro: "Vínculo e Foro",
};

function montarSugestaoPrePreenchida(
  bloco: BlocoEntrevistaContrato | undefined,
  ctx?: ContextoProjetoContratoIa
): string | null {
  if (!bloco || !ctx) return null;

  switch (bloco) {
    case "objeto_entregaveis":
      if (ctx.titulo || ctx.descricao) {
        return [
          ctx.titulo ? `Projeto: ${ctx.titulo}.` : "",
          ctx.descricao ? `Escopo: ${ctx.descricao}` : "",
        ]
          .filter(Boolean)
          .join(" ");
      }
      return null;
    case "prazo_dependencias": {
      const inicio = formatarDataBR(ctx.data_inicio);
      const entrega = formatarDataBR(ctx.data_entrega);
      if (inicio || entrega) {
        return `Início em ${inicio ?? "data da assinatura"} com entrega prevista para ${entrega ?? "a definir"}, congelando o prazo caso haja atraso de materiais ou aprovações do cliente.`;
      }
      return null;
    }
    case "valor_pagamento":
      if (typeof ctx.valor_total === "number" && ctx.valor_total > 0) {
        return `Valor total de ${formatarMoedaBRL(ctx.valor_total)}, pagamento 50% na assinatura e 50% na entrega via PIX.`;
      }
      return null;
    case "vinculo_foro":
      if (ctx.cidade_foro) {
        return `Prestação autônoma sem vínculo empregatício, com foro na comarca de ${ctx.cidade_foro}.`;
      }
      return null;
    default:
      return null;
  }
}

export function EtapaEntrevistaContrato({
  tom,
  onAlterarTom,
  perguntaAtual,
  resumosParciais,
  totalRespostas,
  contextoProjeto,
  carregando,
  erro,
  gerando,
  onIniciar,
  onResponder,
  onGerarContrato,
}: EtapaEntrevistaContratoProps) {
  const [respostaLivre, setRespostaLivre] = useState("");

  const progressoTotal = perguntaAtual?.progresso_total ?? 9;
  const progressoAtual = perguntaAtual
    ? Math.min(perguntaAtual.progresso_atual, progressoTotal)
    : Math.min(totalRespostas + 1, progressoTotal);
  const percentualProgresso = Math.round(
    (progressoAtual / Math.max(progressoTotal, 1)) * 100
  );

  const sugestaoProjeto = useMemo(
    () => montarSugestaoPrePreenchida(perguntaAtual?.bloco, contextoProjeto),
    [perguntaAtual?.bloco, contextoProjeto]
  );

  const dadosPreCarregados = useMemo(() => {
    if (!contextoProjeto) return [];
    const chips: string[] = [];
    if (contextoProjeto.titulo) {
      chips.push(`Projeto: ${contextoProjeto.titulo}`);
    }
    if (
      typeof contextoProjeto.valor_total === "number" &&
      contextoProjeto.valor_total > 0
    ) {
      chips.push(`Valor: ${formatarMoedaBRL(contextoProjeto.valor_total)}`);
    }
    const entrega = formatarDataBR(contextoProjeto.data_entrega);
    if (entrega) {
      chips.push(`Entrega: ${entrega}`);
    }
    if (contextoProjeto.cliente_nome) {
      chips.push(`Cliente: ${contextoProjeto.cliente_nome}`);
    }
    return chips;
  }, [contextoProjeto]);

  const enviarResposta = async (texto: string) => {
    const limpo = texto.trim();
    if (!limpo || carregando || gerando) return;
    setRespostaLivre("");
    await onResponder(limpo);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void enviarResposta(respostaLivre);
  };

  return (
    <div className="flex h-full flex-col gap-4">
      {/* Cabeçalho com progresso */}
      <div className="space-y-2 rounded-lg border bg-card p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="font-semibold">
              Passo {progressoAtual} de {progressoTotal}
            </Badge>
            {perguntaAtual?.bloco && (
              <span className="text-xs font-medium text-muted-foreground">
                {ROTULO_BLOCO[perguntaAtual.bloco] ?? perguntaAtual.bloco}
              </span>
            )}
          </div>
          <span className="text-xs font-medium text-muted-foreground">
            {percentualProgresso}%
          </span>
        </div>
        <Progress value={percentualProgresso} className="h-2" />

        {/* Chips de perfil / tom do contrato */}
        <div className="pt-1">
          <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Perfil de proteção do contrato
          </p>
          <div className="flex flex-wrap gap-1.5">
            {OPCOES_TOM.map((opcao) => {
              const ativo = tom === opcao.valor;
              return (
                <button
                  key={opcao.valor}
                  type="button"
                  title={opcao.descricao}
                  aria-pressed={ativo}
                  onClick={() => onAlterarTom(opcao.valor)}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                    ativo
                      ? "border-primary bg-primary text-primary-foreground shadow-xs"
                      : "border-border bg-background text-foreground hover:bg-accent"
                  )}
                >
                  {opcao.rotulo}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Resumo de dados pré-carregados do projeto */}
      {dadosPreCarregados.length > 0 && (
        <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/50 px-3 py-2 text-xs dark:border-emerald-900/60 dark:bg-emerald-950/20">
          <p className="font-semibold text-emerald-900 dark:text-emerald-200">
            Dados pré-carregados do projeto
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {dadosPreCarregados.map((chip) => (
              <span
                key={chip}
                className="rounded bg-white/90 px-2 py-0.5 text-[11px] text-emerald-900 shadow-2xs dark:bg-emerald-950/70 dark:text-emerald-200"
              >
                {chip}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Erro */}
      {erro && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{erro}</span>
          </div>
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={onIniciar}
            >
              <RefreshCw className="h-3 w-3" />
              Tentar novamente
            </Button>
          </div>
        </div>
      )}

      {/* Carregamento inicial */}
      {carregando && !perguntaAtual && (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p>Preparando a entrevista guiada do contrato...</p>
        </div>
      )}

      {/* Estado sem pergunta iniciada */}
      {!carregando && !perguntaAtual && !erro && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-lg border bg-card p-6 text-center">
          <Sparkles className="h-8 w-8 text-primary" />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold">
              Entrevista Guiada em 9 Passos
            </h3>
            <p className="text-xs text-muted-foreground">
              Responda em linguagem simples e a IA montará uma minuta completa
              adaptada à realidade brasileira, mantendo suas variáveis{" "}
              <code className="font-mono">{"{{...}}"}</code>.
            </p>
          </div>
          <Button type="button" size="sm" onClick={onIniciar}>
            <Sparkles className="h-4 w-4" />
            Iniciar Entrevista
          </Button>
        </div>
      )}

      {/* Pergunta ativa ou entrevista concluída */}
      {perguntaAtual && (
        <div className="flex flex-1 flex-col gap-3 rounded-lg border bg-card p-4">
          {perguntaAtual.entrevista_concluida ? (
            <div className="space-y-3 py-2 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-foreground">
                  Entrevista concluída!
                </h3>
                <p className="text-xs text-muted-foreground">
                  Todas as decisões essenciais foram coletadas. Clique abaixo
                  para gerar sua minuta completa com streaming ao vivo.
                </p>
              </div>
              <Button
                type="button"
                className="w-full"
                onClick={onGerarContrato}
                disabled={gerando}
              >
                {gerando ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Gerar Contrato com IA
              </Button>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <p className="text-sm font-semibold leading-snug text-foreground">
                  {perguntaAtual.pergunta}
                </p>

                {perguntaAtual.entenda_essa_clausula && (
                  <CardEntendaClausula
                    dados={perguntaAtual.entenda_essa_clausula}
                  />
                )}
              </div>

              {/* Confirmação rápida com dados já cadastrados no projeto */}
              {sugestaoProjeto && (
                <div className="rounded-md border border-dashed border-emerald-400/70 bg-emerald-50/40 p-2.5 text-xs dark:border-emerald-800 dark:bg-emerald-950/20">
                  <p className="text-emerald-950 dark:text-emerald-100">
                    <strong>Sugestão com dados do projeto:</strong>{" "}
                    {sugestaoProjeto}
                  </p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={carregando || gerando}
                    onClick={() => void enviarResposta(sugestaoProjeto)}
                    className="mt-2 h-7 text-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Confirmar em 1 clique
                  </Button>
                </div>
              )}

              {/* Opções rápidas */}
              {perguntaAtual.opcoes_rapidas.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Opções rápidas
                  </p>
                  <div className="flex flex-col gap-2">
                    {perguntaAtual.opcoes_rapidas.map((opcao) => (
                      <button
                        key={opcao.id}
                        type="button"
                        disabled={carregando || gerando}
                        onClick={() => void enviarResposta(opcao.valor_resposta)}
                        className={cn(
                          "flex flex-col items-start gap-1 rounded-lg border p-2.5 text-left transition-colors hover:border-primary/60 hover:bg-accent/70 disabled:opacity-50",
                          opcao.recomendada &&
                            "border-primary/50 bg-primary/5 dark:bg-primary/10"
                        )}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground">
                            {opcao.rotulo}
                          </span>
                          {opcao.recomendada && (
                            <Badge
                              variant="secondary"
                              className="h-5 px-1.5 text-[10px]"
                            >
                              Recomendada
                            </Badge>
                          )}
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          {opcao.valor_resposta}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Resposta livre */}
              <form onSubmit={handleSubmit} className="mt-auto space-y-2 pt-2">
                <Textarea
                  value={respostaLivre}
                  onChange={(e) => setRespostaLivre(e.target.value)}
                  placeholder="Ou escreva sua resposta personalizada com suas próprias palavras..."
                  className="min-h-[76px] resize-none text-xs"
                  disabled={carregando || gerando}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {totalRespostas > 0 ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={carregando || gerando}
                      onClick={onGerarContrato}
                      className="text-xs"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Gerar agora ({totalRespostas} respondidas)
                    </Button>
                  ) : (
                    <span className="text-[11px] text-muted-foreground">
                      Sem juridiquês: responda como falaria com o cliente.
                    </span>
                  )}

                  <Button
                    type="submit"
                    size="sm"
                    disabled={
                      carregando || gerando || !respostaLivre.trim()
                    }
                  >
                    {carregando ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Enviar resposta
                  </Button>
                </div>
              </form>
            </>
          )}
        </div>
      )}

      {/* Resumo parcial das cláusulas já definidas */}
      {resumosParciais.length > 0 && (
        <div className="space-y-1.5 rounded-lg border bg-muted/30 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Decisões registradas ({resumosParciais.length})
          </p>
          <ul className="space-y-1 text-xs text-muted-foreground">
            {resumosParciais.map((item) => (
              <li key={item.bloco} className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>
                  <strong className="text-foreground">
                    {ROTULO_BLOCO[item.bloco] ?? item.bloco}:
                  </strong>{" "}
                  {item.resumo}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
