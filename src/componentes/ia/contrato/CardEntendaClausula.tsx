import { useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Lightbulb,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utilitarios";

export interface DadosEntendaClausula {
  por_que_importa: string;
  risco_se_omitir: string;
  dica_pratica: string;
}

export interface CardEntendaClausulaProps {
  dados: DadosEntendaClausula;
  abertoPorPadrao?: boolean;
  className?: string;
}

export function CardEntendaClausula({
  dados,
  abertoPorPadrao = false,
  className,
}: CardEntendaClausulaProps) {
  const [aberto, setAberto] = useState(abertoPorPadrao);

  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border border-sky-200/80 bg-sky-50/60 dark:border-sky-900/70 dark:bg-sky-950/30",
        className
      )}
    >
      <button
        type="button"
        onClick={() => setAberto((prev) => !prev)}
        aria-expanded={aberto}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-sky-900 transition-colors hover:bg-sky-100/70 dark:text-sky-200 dark:hover:bg-sky-900/40"
      >
        <span className="inline-flex items-center gap-1.5">
          <HelpCircle className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
          Entenda essa cláusula (sem juridiquês)
        </span>
        {aberto ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
        )}
      </button>

      {aberto && (
        <div className="space-y-2.5 border-t border-sky-200/70 px-3.5 py-3 text-xs leading-relaxed text-slate-700 dark:border-sky-900/60 dark:text-slate-200">
          <div className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Por que importa
              </p>
              <p>{dados.por_que_importa}</p>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Risco se omitir
              </p>
              <p>{dados.risco_se_omitir}</p>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Dica prática
              </p>
              <p>{dados.dica_pratica}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
