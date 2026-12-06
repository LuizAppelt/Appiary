import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type {
  EntradaExplicarClausula,
  NivelProtecaoFreelancer,
  SaidaExplicarClausula,
} from "@/lib/ia/tipos-ia";
import { Button } from "@/componentes/ui/botao-ui";
import { Badge } from "@/componentes/ui/emblema";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/componentes/ui/painel-flutuante";
import { cn } from "@/lib/utilitarios";

export interface PopoverEntendaClausulaProps {
  tituloClausula: string;
  textoClausula: string;
  onExplicar: (
    entrada: EntradaExplicarClausula
  ) => Promise<SaidaExplicarClausula>;
  onSugerirAjuste?: (sugestao: string) => void;
  className?: string;
}

const CONFIG_NIVEL_PROTECAO: Record<
  NivelProtecaoFreelancer,
  {
    rotulo: string;
    classe: string;
    Icone: typeof ShieldCheck;
  }
> = {
  alto: {
    rotulo: "Proteção alta",
    classe:
      "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
    Icone: ShieldCheck,
  },
  equilibrado: {
    rotulo: "Equilibrado",
    classe:
      "border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
    Icone: Shield,
  },
  baixo: {
    rotulo: "Proteção baixa",
    classe:
      "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    Icone: ShieldAlert,
  },
};

export function PopoverEntendaClausula({
  tituloClausula,
  textoClausula,
  onExplicar,
  onSugerirAjuste,
  className,
}: PopoverEntendaClausulaProps) {
  const [aberto, setAberto] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [explicacao, setExplicacao] = useState<SaidaExplicarClausula | null>(
    null
  );
  const [chaveCarregada, setChaveCarregada] = useState<string>("");

  const chaveAtual = `${tituloClausula.trim()}::${textoClausula.trim()}`;

  const carregarExplicacao = async (forcar = false) => {
    if (!forcar && explicacao && chaveCarregada === chaveAtual) {
      return;
    }

    setCarregando(true);
    setErro(null);
    try {
      const resultado = await onExplicar({
        titulo_clausula: tituloClausula,
        texto_clausula: textoClausula,
      });
      setExplicacao(resultado);
      setChaveCarregada(chaveAtual);
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : "Não foi possível explicar esta cláusula agora."
      );
    } finally {
      setCarregando(false);
    }
  };

  const handleOpenChange = (proximoAberto: boolean) => {
    setAberto(proximoAberto);
    if (proximoAberto) {
      void carregarExplicacao(false);
    }
  };

  const configNivel = explicacao
    ? CONFIG_NIVEL_PROTECAO[explicacao.nivel_protecao_freelancer] ??
      CONFIG_NIVEL_PROTECAO.equilibrado
    : null;
  const IconeNivel = configNivel?.Icone ?? Shield;

  return (
    <Popover open={aberto} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`Entenda a cláusula ${tituloClausula}`}
          className={cn(
            "h-7 gap-1 px-2 text-xs text-sky-700 hover:bg-sky-50 hover:text-sky-900 dark:text-sky-300 dark:hover:bg-sky-950/50",
            className
          )}
        >
          <Search className="h-3 w-3" />
          <span>Entenda</span>
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        className="w-80 max-w-[92vw] space-y-3 p-4 text-xs sm:w-96"
      >
        <div className="flex items-start justify-between gap-2 border-b pb-2">
          <div>
            <p className="font-semibold text-foreground">
              Tradução sem juridiquês
            </p>
            <p className="text-[11px] text-muted-foreground line-clamp-1">
              {tituloClausula}
            </p>
          </div>
          {configNivel && (
            <Badge
              variant="outline"
              className={cn("shrink-0 gap-1 text-[10px]", configNivel.classe)}
            >
              <IconeNivel className="h-3 w-3" />
              {configNivel.rotulo}
            </Badge>
          )}
        </div>

        {carregando && (
          <div className="flex items-center gap-2 py-4 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            <span>Traduzindo cláusula para linguagem simples...</span>
          </div>
        )}

        {!carregando && erro && (
          <div className="space-y-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-destructive">
            <p>{erro}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => void carregarExplicacao(true)}
            >
              <RefreshCw className="h-3 w-3" />
              Tentar novamente
            </Button>
          </div>
        )}

        {!carregando && !erro && explicacao && (
          <div className="space-y-3 leading-relaxed">
            <div>
              <p className="font-semibold text-foreground">O que isso diz:</p>
              <p className="mt-0.5 text-muted-foreground">
                {explicacao.traducao_simples}
              </p>
            </div>

            <div className="rounded-md bg-emerald-50/70 p-2.5 text-emerald-950 dark:bg-emerald-950/30 dark:text-emerald-200">
              <p className="flex items-center gap-1 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                Como te protege
              </p>
              <p className="mt-0.5">{explicacao.como_te_protege}</p>
            </div>

            {explicacao.pontos_de_atencao.length > 0 && (
              <div>
                <p className="flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Pontos de atenção
                </p>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-muted-foreground">
                  {explicacao.pontos_de_atencao.map((ponto, idx) => (
                    <li key={idx}>{ponto}</li>
                  ))}
                </ul>
              </div>
            )}

            {explicacao.sugestoes_ajuste.length > 0 && (
              <div>
                <p className="flex items-center gap-1 font-semibold text-foreground">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" />
                  Sugestões de ajuste
                </p>
                <div className="mt-1.5 flex flex-col gap-1.5">
                  {explicacao.sugestoes_ajuste.map((sugestao, idx) =>
                    onSugerirAjuste ? (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          onSugerirAjuste(sugestao);
                          setAberto(false);
                        }}
                        className="rounded-md border bg-background px-2.5 py-1.5 text-left text-[11px] text-foreground transition-colors hover:border-primary/50 hover:bg-accent"
                      >
                        {sugestao}
                      </button>
                    ) : (
                      <p key={idx} className="text-muted-foreground">
                        • {sugestao}
                      </p>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
