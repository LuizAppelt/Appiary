import { Scale } from "lucide-react";
import { cn } from "@/lib/utilitarios";

export const AVISO_LEGAL_CONTRATO_PADRAO =
  "Aviso legal: Esta minuta foi gerada com auxílio de inteligência artificial apenas como modelo referencial e não substitui a revisão ou consultoria de um advogado inscrito na OAB.";

export interface BannerAvisoLegalProps {
  texto?: string | null;
  className?: string;
  compacto?: boolean;
}

export function BannerAvisoLegal({
  texto,
  className,
  compacto = false,
}: BannerAvisoLegalProps) {
  const mensagem = texto?.trim() || AVISO_LEGAL_CONTRATO_PADRAO;

  return (
    <div
      role="note"
      aria-label="Aviso legal do contrato"
      data-testid="banner-aviso-legal"
      className={cn(
        "flex items-start gap-2.5 rounded-lg border border-amber-300/90 bg-amber-50/90 text-amber-950 shadow-xs dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-100",
        compacto ? "px-3 py-2 text-xs" : "px-3.5 py-2.5 text-xs sm:text-[13px]",
        className
      )}
    >
      <Scale className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
      <p className="leading-relaxed">
        <strong className="font-semibold">Documento referencial: </strong>
        {mensagem.replace(/^Aviso legal:\s*/i, "")}
      </p>
    </div>
  );
}
