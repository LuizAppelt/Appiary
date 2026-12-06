import { Link } from 'react-router-dom';
import {
  IconAlertTriangle,
  IconBriefcase,
  IconCalendarEvent,
  IconClockDollar,
  IconCurrencyReal,
  IconFolderCheck,
} from '@tabler/icons-react';
import { formatarHoras, formatarMoedaBRL, type StatusSaudeRentabilidade } from '@/lib/rentabilidade';
import { CORES_DASHBOARD, type ResumoExecutivoFms } from '../calculos-dashboard';
import { PainelDashboard } from './painel-dashboard';

const ESTILO_SAUDE: Record<
  StatusSaudeRentabilidade,
  { rotulo: string; cor: string; fundo: string }
> = {
  saudavel: {
    rotulo: 'Saudável',
    cor: CORES_DASHBOARD.concluido,
    fundo: CORES_DASHBOARD.concluidoBg,
  },
  atencao: {
    rotulo: 'Atenção',
    cor: CORES_DASHBOARD.atencao,
    fundo: 'rgba(245, 158, 11, 0.14)',
  },
  critico: {
    rotulo: 'Crítico',
    cor: CORES_DASHBOARD.atrasado,
    fundo: CORES_DASHBOARD.atrasadoBg,
  },
};

function textoDiasEntrega(dias: number): string {
  if (dias === 0) return 'Hoje';
  if (dias === 1) return 'Amanhã';
  return `Em ${dias}d`;
}

interface PropsSecaoExecutivaFms {
  resumo: ResumoExecutivoFms;
}

export function SecaoExecutivaFms({ resumo }: PropsSecaoExecutivaFms) {
  const temCriticoOuScope = resumo.tarefasCriticas > 0 || resumo.tarefasForaEscopo > 0;

  return (
    <section aria-label="Resumo Executivo FMS" className="flex flex-col gap-3">
      {/* 5 KPIs Executivos FMS */}
      <div className="sgdi-dash-linha">
        <div className="sgdi-dashboard-kpi-card sgdi-dash-kpi flex flex-col gap-1">
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <IconBriefcase className="size-3.5 text-primary shrink-0" />
            Projetos Ativos
          </span>
          <span className="text-2xl font-bold tabular-nums text-foreground">
            {resumo.projetosAtivos}
          </span>
          <span className="text-[11px] text-muted-foreground">
            {resumo.clientesAtivos} cliente(s) ativo(s) · {resumo.totalProjetos} no total
          </span>
        </div>

        <div className="sgdi-dashboard-kpi-card sgdi-dash-kpi flex flex-col gap-1">
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <IconCurrencyReal className="size-3.5 text-emerald-500 shrink-0" />
            Valor Total Contratado
          </span>
          <span className="text-2xl font-bold tabular-nums text-foreground">
            {formatarMoedaBRL(resumo.valorTotalContratado)}
          </span>
          <span className="text-[11px] text-muted-foreground">
            {resumo.contratosAssinados > 0
              ? `${resumo.contratosAssinados} contrato(s) assinado(s)`
              : 'Baseado nos projetos ativos'}
          </span>
        </div>

        <div className="sgdi-dashboard-kpi-card sgdi-dash-kpi flex flex-col gap-1">
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <IconClockDollar className="size-3.5 text-sky-500 shrink-0" />
            Valor/Hora Efetivo Médio
          </span>
          <span className="text-2xl font-bold tabular-nums text-foreground">
            {resumo.valorHoraEfetivoMedio > 0
              ? `${formatarMoedaBRL(resumo.valorHoraEfetivoMedio)}/h`
              : '—'}
          </span>
          <span className="text-[11px] text-muted-foreground">
            {resumo.projetosEmAlerta > 0
              ? `${resumo.projetosEmAlerta} projeto(s) em alerta`
              : 'Rentabilidade sob controle'}
          </span>
        </div>

        <div
          className="sgdi-dashboard-kpi-card sgdi-dash-kpi flex flex-col gap-1"
          style={
            temCriticoOuScope
              ? { outline: `1px solid ${CORES_DASHBOARD.atrasadoBorda}`, outlineOffset: -1 }
              : undefined
          }
        >
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <IconAlertTriangle className="size-3.5 text-red-500 shrink-0" />
            Críticas / Fora do Escopo
          </span>
          <span className="text-2xl font-bold tabular-nums text-foreground">
            {resumo.tarefasCriticas}{' '}
            <span className="text-sm font-medium text-muted-foreground">
              / {resumo.tarefasForaEscopo}
            </span>
          </span>
          <span className="text-[11px] text-muted-foreground">
            {resumo.horasForaEscopo > 0
              ? `${formatarHoras(resumo.horasForaEscopo)} fora do escopo`
              : 'Sem horas extras de escopo'}
          </span>
        </div>

        <div className="sgdi-dashboard-kpi-card sgdi-dash-kpi flex flex-col gap-1">
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <IconCalendarEvent className="size-3.5 text-amber-500 shrink-0" />
            Entregas da Semana
          </span>
          <span className="text-2xl font-bold tabular-nums text-foreground">
            {resumo.proximasEntregasSemana.length}
          </span>
          <span className="text-[11px] text-muted-foreground">Próximos 7 dias</span>
        </div>
      </div>

      {/* Radar de Rentabilidade + Próximas Entregas da Semana */}
      <div className="sgdi-dash-linha">
        <PainelDashboard
          titulo="Radar de Rentabilidade (Projetos Ativos)"
          className="sgdi-dash-painel-largo"
          extra={
            <Link
              to="/projetos"
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              Ver projetos
            </Link>
          }
        >
          {resumo.saudeProjetos.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-6 text-muted-foreground">
              <IconFolderCheck className="size-5" />
              <span className="text-xs">Nenhum projeto ativo no momento</span>
            </div>
          ) : (
            <div className="flex flex-col">
              {resumo.saudeProjetos.slice(0, 5).map((item, idx) => {
                const estilo = ESTILO_SAUDE[item.rentabilidade.status_saude];
                return (
                  <div key={item.projeto.id}>
                    {idx > 0 && <div className="h-px bg-border" />}
                    <Link
                      to={`/projetos/${item.projeto.id}`}
                      className="sgdi-dash-critica"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="truncate font-medium text-foreground">
                          {item.projeto.titulo}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {item.clienteNome} · {formatarHoras(item.rentabilidade.horas_realizadas)}{' '}
                          ({Math.round(item.rentabilidade.consumo_horas_pct)}%)
                        </div>
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-foreground shrink-0">
                        {formatarMoedaBRL(item.rentabilidade.valor_hora_real)}/h
                      </span>
                      <span
                        className="sgdi-dash-chip text-foreground shrink-0"
                        style={{ backgroundColor: estilo.fundo }}
                      >
                        <span
                          className="sgdi-dash-ponto"
                          style={{ backgroundColor: estilo.cor }}
                        />
                        {estilo.rotulo}
                      </span>
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </PainelDashboard>

        <PainelDashboard
          titulo="Próximas Entregas da Semana"
          className="sgdi-dash-painel"
          extra={
            <Link
              to="/board"
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              Ver tarefas
            </Link>
          }
        >
          {resumo.proximasEntregasSemana.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-6 text-muted-foreground">
              <IconCalendarEvent className="size-5" />
              <span className="text-xs">Sem entregas previstas nos próximos 7 dias</span>
            </div>
          ) : (
            <div className="flex flex-col">
              {resumo.proximasEntregasSemana.slice(0, 5).map((entrega, idx) => (
                <div key={entrega.id}>
                  {idx > 0 && <div className="h-px bg-border" />}
                  <Link to={entrega.rota} className="sgdi-dash-critica">
                    <div className="flex-1 min-w-0">
                      <div className="truncate font-medium text-foreground flex items-center gap-1.5">
                        <span className="truncate">{entrega.titulo}</span>
                        {entrega.foraEscopo && (
                          <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-red-500/15 text-red-600 dark:text-red-400 shrink-0">
                            Fora do escopo
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {entrega.tipo === 'projeto' ? 'Entrega do Projeto' : 'Entregável'}
                        {entrega.projetoTitulo ? ` · ${entrega.projetoTitulo}` : ''}
                        {entrega.clienteNome ? ` · ${entrega.clienteNome}` : ''}
                      </div>
                    </div>
                    <span
                      className="sgdi-dash-chip tabular-nums text-foreground shrink-0"
                      style={{
                        backgroundColor:
                          entrega.diasRestantes <= 1
                            ? 'rgba(245, 158, 11, 0.14)'
                            : CORES_DASHBOARD.abertoBg,
                      }}
                    >
                      {textoDiasEntrega(entrega.diasRestantes)} · {entrega.dataEntrega}
                    </span>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </PainelDashboard>
      </div>
    </section>
  );
}
