import type { StatusSaudeRentabilidade } from '@/lib/rentabilidade';
import { cn } from '@/lib/utilitarios';

const CONFIG_RADAR: Record<
  StatusSaudeRentabilidade,
  { label: string; classe: string }
> = {
  saudavel: {
    label: 'Saudável',
    classe: 'fms-radar-saudavel',
  },
  atencao: {
    label: 'Atenção',
    classe: 'fms-radar-atencao',
  },
  critico: {
    label: 'Crítico',
    classe: 'fms-radar-critico',
  },
};

export interface SeloRentabilidadeProps {
  status: StatusSaudeRentabilidade;
  motivo?: string;
  className?: string;
}

export function SeloRentabilidade({
  status,
  motivo,
  className,
}: SeloRentabilidadeProps) {
  const cfg = CONFIG_RADAR[status];
  return (
    <span
      className={cn('fms-radar-badge', cfg.classe, className)}
      title={motivo || `Radar de Rentabilidade: ${cfg.label}`}
    >
      <span className="fms-radar-dot" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
