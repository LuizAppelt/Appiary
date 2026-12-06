import { useState, type FormEvent, type KeyboardEvent } from "react";
import {
  AlertTriangle,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Target,
  Undo2,
  X,
} from "lucide-react";
import type { ClausulaContratoIa } from "@/lib/ia/tipos-ia";
import type { MensagemRefinamentoContrato } from "@/lib/ia/hooks/use-contrato-ia";
import { cn } from "@/lib/utilitarios";
import { Button } from "@/componentes/ui/botao-ui";
import { Badge } from "@/componentes/ui/emblema";
import { Textarea } from "@/componentes/ui/area-texto";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/componentes/ui/menu-selecao";

export interface ChatRefinamentoContratoProps {
  clausulas: ClausulaContratoIa[];
  clausulaAlvoId: string | null;
  onSelecionarClausulaAlvo: (id: string | null) => void;
  mensagens: MensagemRefinamentoContrato[];
  alertaRisco: string | null;
  onDescartarAlertaRisco?: () => void;
  refinando: boolean;
  erro: string | null;
  podeDesfazer: boolean;
  totalUndoDisponivel: number;
  onRefinar: (instrucao: string, clausulaAlvoId?: string | null) => Promise<unknown>;
  onDesfazer: () => void;
  onVoltarEntrevista?: () => void;
}

const CHIPS_ATALHO_REFINAMENTO = [
  "Tornar mais protetivo contra atrasos do cliente",
  "Limitar revisões gratuitas a 2 rodadas",
  "Condicionar cessão do código-fonte à quitação total",
  "Adicionar multa de 10% por rescisão imotivada",
  "Simplificar linguagem mantendo segurança jurídica",
];

export function ChatRefinamentoContrato({
  clausulas,
  clausulaAlvoId,
  onSelecionarClausulaAlvo,
  mensagens,
  alertaRisco,
  onDescartarAlertaRisco,
  refinando,
  erro,
  podeDesfazer,
  totalUndoDisponivel,
  onRefinar,
  onDesfazer,
  onVoltarEntrevista,
}: ChatRefinamentoContratoProps) {
  const [instrucao, setInstrucao] = useState("");

  const clausulaSelecionada = clausulas.find((c) => c.id === clausulaAlvoId);

  const enviarInstrucao = async (texto: string) => {
    const limpo = texto.trim();
    if (!limpo || refinando) return;
    setInstrucao("");
    await onRefinar(limpo, clausulaAlvoId);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void enviarInstrucao(instrucao);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void enviarInstrucao(instrucao);
    }
  };

  return (
    <div className="flex h-full flex-col gap-3 rounded-lg border bg-card p-4">
      {/* Cabeçalho do refinamento + Undo */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
        <div>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <Sparkles className="h-4 w-4 text-primary" />
            Refinar Contrato com IA
          </h3>
          <p className="text-xs text-muted-foreground">
            Peça ajustes em linguagem natural sem perder a numeração das
            cláusulas.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {onVoltarEntrevista && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={onVoltarEntrevista}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Entrevista
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-xs"
            disabled={!podeDesfazer || refinando}
            onClick={onDesfazer}
          >
            <Undo2 className="h-3.5 w-3.5" />
            Desfazer
            {totalUndoDisponivel > 0 ? ` (${totalUndoDisponivel})` : ""}
          </Button>
        </div>
      </div>

      {/* Seletor de cláusula alvo */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="seletor-clausula-alvo"
            className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
          >
            <Target className="h-3 w-3" />
            Cláusula alvo
          </label>
          {clausulaSelecionada && (
            <button
              type="button"
              onClick={() => onSelecionarClausulaAlvo(null)}
              className="text-[11px] text-primary hover:underline"
            >
              Limpar seleção
            </button>
          )}
        </div>

        <Select
          value={clausulaAlvoId ?? "__todas__"}
          onValueChange={(valor) =>
            onSelecionarClausulaAlvo(valor === "__todas__" ? null : valor)
          }
        >
          <SelectTrigger id="seletor-clausula-alvo" className="h-8 text-xs">
            <SelectValue placeholder="Contrato inteiro (automático)" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__todas__">
              Contrato inteiro (detectar automaticamente)
            </SelectItem>
            {clausulas.map((clausula) => (
              <SelectItem key={clausula.id} value={clausula.id}>
                Cláusula {clausula.numero} — {clausula.titulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Banner amarelo de alerta_risco (Guardião do Freelancer) */}
      {alertaRisco && (
        <div
          role="alert"
          data-testid="banner-alerta-risco"
          className="flex flex-col gap-2 rounded-lg border border-amber-400 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-100"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="font-semibold">
                  Alerta de risco para o freelancer
                </p>
                <p className="mt-0.5 leading-relaxed">{alertaRisco}</p>
              </div>
            </div>
            {onDescartarAlertaRisco && (
              <button
                type="button"
                aria-label="Fechar alerta de risco"
                onClick={onDescartarAlertaRisco}
                className="rounded p-0.5 text-amber-700 hover:bg-amber-200/60 dark:text-amber-300 dark:hover:bg-amber-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {podeDesfazer && (
            <div className="flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onDesfazer}
                className="h-7 border-amber-400 bg-white text-xs text-amber-950 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
              >
                <Undo2 className="h-3 w-3" />
                Desfazer alteração arriscada
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Chips de atalho */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Atalhos rápidos
        </p>
        <div className="flex flex-wrap gap-1.5">
          {CHIPS_ATALHO_REFINAMENTO.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={refinando}
              onClick={() => void enviarInstrucao(chip)}
              className="rounded-full border bg-background px-2.5 py-1 text-[11px] text-foreground transition-colors hover:border-primary/50 hover:bg-accent disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Histórico de refinamento */}
      <div className="flex-1 space-y-2.5 overflow-y-auto rounded-md border bg-muted/20 p-3 min-h-[160px] max-h-[300px]">
        {mensagens.length === 0 ? (
          <p className="text-center text-xs text-muted-foreground py-6">
            Selecione uma cláusula no preview ou escolha um atalho acima para
            refinar o contrato.
          </p>
        ) : (
          mensagens.map((msg) => (
            <div
              key={msg.id}
              className={cn(
                "flex flex-col gap-1 rounded-lg p-2.5 text-xs",
                msg.autor === "usuario"
                  ? "ml-6 bg-primary text-primary-foreground"
                  : "mr-4 border bg-background text-foreground"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wide opacity-80">
                  {msg.autor === "usuario" ? "Você" : "Assistente Jurídico IA"}
                </span>
                {msg.clausulaAlvoId && (
                  <Badge
                    variant="outline"
                    className="h-4 px-1.5 text-[10px] font-normal"
                  >
                    Alvo: {msg.clausulaAlvoId}
                  </Badge>
                )}
              </div>
              <p className="leading-relaxed">{msg.texto}</p>
              {msg.alertaRisco && (
                <p className="mt-1 flex items-start gap-1 rounded bg-amber-100/80 px-2 py-1 text-[11px] text-amber-950 dark:bg-amber-950/60 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                  <span>{msg.alertaRisco}</span>
                </p>
              )}
            </div>
          ))
        )}

        {refinando && (
          <div className="flex items-center gap-2 rounded-lg border bg-background p-2.5 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
            <span>Aplicando ajuste e verificando riscos...</span>
          </div>
        )}
      </div>

      {/* Erro de refinamento */}
      {erro && (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
        >
          {erro}
        </div>
      )}

      {/* Campo de instrução */}
      <form onSubmit={handleSubmit} className="space-y-2">
        <Textarea
          value={instrucao}
          onChange={(e) => setInstrucao(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={refinando}
          placeholder={
            clausulaSelecionada
              ? `Descreva o ajuste para a Cláusula ${clausulaSelecionada.numero} (${clausulaSelecionada.titulo})...`
              : "Ex.: Permita 2 rodadas de revisão e cobre R$ 150/hora para ajustes extras..."
          }
          className="min-h-[72px] resize-none text-xs"
        />
        <div className="flex justify-end">
          <Button
            type="submit"
            size="sm"
            disabled={refinando || !instrucao.trim()}
          >
            {refinando ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            Aplicar ajuste
          </Button>
        </div>
      </form>
    </div>
  );
}
