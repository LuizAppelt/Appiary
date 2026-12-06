import { useMemo } from 'react';
import {
  IconAlertTriangle,
  IconCircleCheck,
  IconClock,
  IconCurrencyDollar,
  IconInfoCircle,
} from '@tabler/icons-react';
import type { Projeto } from '@/lib/provedor-dados/tipos';
import type { ViabilidadePrazoIa } from '@/lib/ia/tipos-ia';
import {
  calcularRentabilidadeProjeto,
  formatarHoras,
  formatarMoedaBRL,
  type StatusSaudeRentabilidade,
} from '@/lib/rentabilidade';
import { cn } from '@/lib/utilitarios';

export interface ResumoViabilidadeIAProps {
  projeto: Projeto;
  horasTotaisPlanejadas: number;
  viabilidadePrazo: ViabilidadePrazoIa;
}

const SELO_SAUDE: Record<
  StatusSaudeRentabilidade,
  { emoji: string; rotulo: string; classes: string }
> = {
  saudavel: {
    emoji: '🟢',
    rotulo: 'Rentabilidade Saudável',
    classes: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  atencao: {
    emoji: '🟡',
    rotulo: 'Atenção na Margem',
    classes: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  critico: {
    emoji: '🔴',
    rotulo: 'Risco de Margem',
    classes: 'border-destructive/40 bg-destructive/10 text-destructive',
  },
};

const LABEL_PRAZO: Record<
  ViabilidadePrazoIa['status'],
  { rotulo: string; classes: string }
> = {
  confortavel: {
    rotulo: 'Prazo Confortável',
    classes: 'text-emerald-700 dark:text-emerald-300',
  },
  apertado: {
    rotulo: 'Prazo Apertado',
    classes: 'text-amber-700 dark:text-amber-300',
  },
  inviavel: {
    rotulo: 'Prazo Inviável',
    classes: 'text-destructive',
  },
};

export function ResumoViabilidadeIA({
  projeto,
  horasTotaisPlanejadas,
  viabilidadePrazo,
}: ResumoViabilidadeIAProps) {
  // Simula o impacto das horas planejadas no Radar de Rentabilidade
  const projecao = useMemo(() => {
    const agoraIso = new Date().toISOString();
    const segundosPlanejados = Math.max(
      0,
      Math.round(horasTotaisPlanejadas * 3600)
    );
    const horasBaseProjeto =
      Number(projeto.horas_estimadas ?? 0) > 0
        ? Number(projeto.horas_estimadas)
        : horasTotaisPlanejadas;

    return calcularRentabilidadeProjeto(
      {
        tipo_cobranca: projeto.tipo_cobranca,
        valor_total: Number(projeto.valor_total ?? 0),
        valor_hora_meta: Number(projeto.valor_hora_meta ?? 0),
        horas_estimadas: horasBaseProjeto,
      },
      [],
      segundosPlanejados > 0
        ? [
            {
              id_cartao: 'simulacao-ia',
              duracao_segundos: segundosPlanejados,
              iniciado_em: agoraIso,
              finalizado_em: agoraIso,
              faturavel: true,
            },
          ]
        : []
    );
  }, [projeto, horasTotaisPlanejadas]);

  const selo = SELO_SAUDE[projecao.status_saude];
  const infoPrazo = LABEL_PRAZO[viabilidadePrazo.status] ?? LABEL_PRAZO.apertado;

  return (
    <section
      aria-label="Resumo de viabilidade e rentabilidade projetada"
      className="rounded-lg border border-border bg-card p-3.5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border',
              selo.classes
            )}
          >
            <span aria-hidden="true">{selo.emoji}</span>
            {selo.rotulo}
          </span>
          <span className={cn('text-xs font-semibold', infoPrazo.classes)}>
            · {infoPrazo.rotulo}
          </span>
        </div>

        <span className="text-xs text-muted-foreground">
          Radar de Rentabilidade (projeção)
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="rounded-md bg-muted/50 px-3 py-2">
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <IconClock className="size-3.5" />
            Horas planejadas
          </div>
          <p className="text-base font-bold text-foreground mt-0.5">
            {formatarHoras(horasTotaisPlanejadas)}
          </p>
        </div>

        <div className="rounded-md bg-muted/50 px-3 py-2">
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <IconCurrencyDollar className="size-3.5" />
            Valor/hora projetado
          </div>
          <p className="text-base font-bold text-foreground mt-0.5">
            {formatarMoedaBRL(projecao.valor_hora_real)}/h
          </p>
          <p className="text-[11px] text-muted-foreground">
            Meta: {formatarMoedaBRL(projecao.valor_hora_meta)}/h
          </p>
        </div>

        <div className="rounded-md bg-muted/50 px-3 py-2">
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            {projecao.status_saude === 'saudavel' ? (
              <IconCircleCheck className="size-3.5 text-emerald-600" />
            ) : (
              <IconAlertTriangle className="size-3.5 text-amber-600" />
            )}
            Faturamento estimado
          </div>
          <p className="text-base font-bold text-foreground mt-0.5">
            {formatarMoedaBRL(projecao.faturamento_acumulado)}
          </p>
          <p className="text-[11px] text-muted-foreground capitalize">
            Modelo: {projeto.tipo_cobranca}
          </p>
        </div>
      </div>

      {viabilidadePrazo.justificativa && (
        <p className="text-xs text-muted-foreground flex items-start gap-1.5">
          <IconInfoCircle className="size-3.5 shrink-0 mt-0.5 text-primary" />
          <span>{viabilidadePrazo.justificativa}</span>
        </p>
      )}

      {projecao.motivos_alerta.length > 0 && (
        <ul className="space-y-1 text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-md px-3 py-2">
          {projecao.motivos_alerta.map((motivo, idx) => (
            <li key={idx} className="flex items-start gap-1.5">
              <IconAlertTriangle className="size-3.5 shrink-0 mt-0.5" />
              <span>{motivo}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
