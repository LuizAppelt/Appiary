import { useEffect, useRef, useState } from "react";
import { FileText, Sparkles } from "lucide-react";
import type { ContextoProjetoContratoIa } from "@/lib/ia/tipos-ia";
import {
  useContratoIa,
  type MetadadosContratoIa,
} from "@/lib/ia/hooks/use-contrato-ia";
import type { ContextoInterpolacaoTemplate } from "@/lib/interpolador-template";
import { cn } from "@/lib/utilitarios";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/componentes/ui/abas";
import { EtapaEntrevistaContrato } from "./EtapaEntrevistaContrato";
import { ChatRefinamentoContrato } from "./ChatRefinamentoContrato";
import { PreviewContratoVivo } from "./PreviewContratoVivo";

export interface DadosContratoGeradoIA {
  titulo: string;
  conteudoMarkdown: string;
  metadadosIa: MetadadosContratoIa | null;
}

export interface AssistenteContratoIAProps {
  contextoProjeto?: ContextoProjetoContratoIa;
  contextoInterpolacao: ContextoInterpolacaoTemplate;
  tituloInicial?: string;
  markdownInicial?: string;
  iniciarEntrevistaAutomaticamente?: boolean;
  salvandoContrato?: boolean;
  salvandoTemplate?: boolean;
  onSalvarContrato?: (dados: DadosContratoGeradoIA) => void | Promise<void>;
  onSalvarComoTemplate?: (dados: DadosContratoGeradoIA) => void | Promise<void>;
  onAplicarNoEditor?: (dados: DadosContratoGeradoIA) => void;
  onLocalizarVariavel?: (chave: string) => void;
  className?: string;
}

export function AssistenteContratoIA({
  contextoProjeto,
  contextoInterpolacao,
  tituloInicial,
  markdownInicial,
  iniciarEntrevistaAutomaticamente = true,
  salvandoContrato = false,
  salvandoTemplate = false,
  onSalvarContrato,
  onSalvarComoTemplate,
  onAplicarNoEditor,
  onLocalizarVariavel,
  className,
}: AssistenteContratoIAProps) {
  const [abaMobile, setAbaMobile] = useState<"assistente" | "preview">(
    "assistente"
  );
  const iniciouAutoRef = useRef(false);

  const ia = useContratoIa({
    contextoProjeto,
    tituloInicial,
    markdownInicial,
  });

  const {
    fase,
    perguntaAtual,
    carregandoEntrevista,
    iniciarEntrevista,
  } = ia;

  useEffect(() => {
    if (
      iniciarEntrevistaAutomaticamente &&
      !iniciouAutoRef.current &&
      fase === "entrevista" &&
      !perguntaAtual &&
      !carregandoEntrevista
    ) {
      iniciouAutoRef.current = true;
      void iniciarEntrevista();
    }
  }, [
    iniciarEntrevistaAutomaticamente,
    fase,
    perguntaAtual,
    carregandoEntrevista,
    iniciarEntrevista,
  ]);

  const montarPayloadSaida = (): DadosContratoGeradoIA => ({
    titulo: ia.titulo,
    conteudoMarkdown: ia.markdownCompleto,
    metadadosIa: ia.metadadosIa,
  });

  const handleGerarContrato = async () => {
    setAbaMobile("preview");
    await ia.gerarContrato();
  };

  const handleSugerirAjusteClausula = (clausulaId: string, sugestao: string) => {
    ia.setClausulaAlvoId(clausulaId);
    setAbaMobile("assistente");
    void ia.refinarContrato(sugestao, clausulaId);
  };

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {/* Navegação por abas em mobile (< lg) */}
      <div className="lg:hidden">
        <Tabs
          value={abaMobile}
          onValueChange={(v) => setAbaMobile(v as "assistente" | "preview")}
        >
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="assistente" className="gap-1.5 text-xs">
              <Sparkles className="h-3.5 w-3.5" />
              {ia.fase === "refinamento" ? "Refinar IA" : "Entrevista IA"}
            </TabsTrigger>
            <TabsTrigger value="preview" className="gap-1.5 text-xs">
              <FileText className="h-3.5 w-3.5" />
              Preview Vivo
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Layout Split-Screen em Desktop (lg:grid-cols-12) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Coluna Esquerda (5 cols): Entrevista ou Chat de Refinamento */}
        <div
          className={cn(
            "lg:col-span-5",
            abaMobile !== "assistente" && "hidden lg:block"
          )}
        >
          {ia.fase === "refinamento" && ia.clausulas.length > 0 ? (
            <ChatRefinamentoContrato
              clausulas={ia.clausulas}
              clausulaAlvoId={ia.clausulaAlvoId}
              onSelecionarClausulaAlvo={ia.setClausulaAlvoId}
              mensagens={ia.mensagensRefinamento}
              alertaRisco={ia.alertaRiscoAtivo}
              onDescartarAlertaRisco={ia.descartarAlertaRisco}
              refinando={ia.refinando}
              erro={ia.erroRefinamento}
              podeDesfazer={ia.podeDesfazer}
              totalUndoDisponivel={ia.totalUndoDisponivel}
              onRefinar={ia.refinarContrato}
              onDesfazer={ia.desfazerRefinamento}
              onVoltarEntrevista={() => {
                ia.resetarEntrevista();
                void ia.iniciarEntrevista();
              }}
            />
          ) : (
            <EtapaEntrevistaContrato
              tom={ia.tom}
              onAlterarTom={ia.setTom}
              perguntaAtual={ia.perguntaAtual}
              resumosParciais={ia.resumosParciais}
              totalRespostas={Object.keys(ia.respostasEntrevista).length}
              contextoProjeto={contextoProjeto}
              carregando={ia.carregandoEntrevista}
              erro={ia.erroEntrevista ?? ia.erroGeracao}
              gerando={ia.gerando}
              onIniciar={() => void ia.iniciarEntrevista()}
              onResponder={ia.responderBloco}
              onGerarContrato={() => void handleGerarContrato()}
            />
          )}
        </div>

        {/* Coluna Direita (7 cols): Preview Vivo do Contrato */}
        <div
          className={cn(
            "lg:col-span-7",
            abaMobile !== "preview" && "hidden lg:block"
          )}
        >
          <PreviewContratoVivo
            titulo={ia.titulo}
            preambuloMarkdown={ia.preambuloMarkdown}
            clausulas={ia.clausulas}
            blocoAssinaturasMarkdown={ia.blocoAssinaturasMarkdown}
            markdownCompleto={ia.markdownCompleto}
            avisoLegal={ia.avisoLegal}
            checklistRevisao={ia.checklistRevisao}
            contextoInterpolacao={contextoInterpolacao}
            gerando={ia.gerando}
            statusStream={ia.statusStream}
            textoStream={ia.textoStream}
            clausulaAlvoId={ia.clausulaAlvoId}
            salvandoContrato={salvandoContrato}
            salvandoTemplate={salvandoTemplate}
            onCancelarGeracao={ia.cancelarGeracao}
            onEditarManualmente={ia.atualizarMarkdownManual}
            onSelecionarClausulaAlvo={
              ia.fase === "refinamento" ? ia.setClausulaAlvoId : undefined
            }
            onExplicarClausula={ia.explicarClausula}
            onSugerirAjusteClausula={
              ia.fase === "refinamento"
                ? handleSugerirAjusteClausula
                : undefined
            }
            onSalvarContrato={
              onSalvarContrato
                ? () => onSalvarContrato(montarPayloadSaida())
                : undefined
            }
            onSalvarComoTemplate={
              onSalvarComoTemplate
                ? () => onSalvarComoTemplate(montarPayloadSaida())
                : undefined
            }
            onAplicarNoEditor={
              onAplicarNoEditor
                ? () => onAplicarNoEditor(montarPayloadSaida())
                : undefined
            }
            onLocalizarVariavel={onLocalizarVariavel}
          />
        </div>
      </div>
    </div>
  );
}
