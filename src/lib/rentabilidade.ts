import type { TipoCobrancaProjeto } from "@/integracoes/firebase/tipos";

export type StatusSaudeRentabilidade = "saudavel" | "atencao" | "critico";

export interface ProjetoRentabilidadeEntrada {
  tipo_cobranca: TipoCobrancaProjeto;
  valor_total: number;
  valor_hora_meta: number;
  horas_estimadas: number;
}

export interface CartaoRentabilidadeEntrada {
  id?: string;
  fora_escopo?: boolean | null;
}

export interface RegistroTempoRentabilidadeEntrada {
  id_cartao: string;
  duracao_segundos: number;
  iniciado_em: string;
  finalizado_em: string | null;
  faturavel?: boolean;
}

export interface ResultadoRentabilidade {
  horas_realizadas: number;
  horas_faturaveis: number;
  horas_fora_escopo: number;
  horas_realizadas_mes: number;
  valor_hora_real: number;
  valor_hora_meta: number;
  faturamento_acumulado: number;
  consumo_horas_pct: number;
  status_saude: StatusSaudeRentabilidade;
  motivos_alerta: string[];
  possui_sessao_ativa: boolean;
  segundos_totais: number;
}

const EPSILON = 1e-9;

const formatadorMoedaBRL = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formata um valor numérico em moeda brasileira (ex.: "R$ 4.500,00"),
 * normalizando espaço inseparável (\u00A0) para espaço comum.
 */
export function formatarMoedaBRL(valor: number): string {
  const seguro = Number.isFinite(valor) ? valor : 0;
  return formatadorMoedaBRL.format(seguro).replace(/\u00A0/g, " ");
}

/**
 * Formata quantidade de horas em representação legível PT-BR (ex.: "2h 30m", "45m", "0h").
 */
export function formatarHoras(horas: number): string {
  if (!Number.isFinite(horas) || horas <= 0) {
    return "0h";
  }

  const totalMinutos = Math.round(horas * 60);
  if (totalMinutos <= 0) {
    return "0h";
  }

  const horasInteiras = Math.floor(totalMinutos / 60);
  const minutosRestantes = totalMinutos % 60;

  if (horasInteiras === 0) {
    return `${minutosRestantes}m`;
  }
  if (minutosRestantes === 0) {
    return `${horasInteiras}h`;
  }
  return `${horasInteiras}h ${String(minutosRestantes).padStart(2, "0")}m`;
}

function sanitizarNaoNegativo(valor: number): number {
  return Number.isFinite(valor) && valor > 0 ? valor : 0;
}

function calcularSegundosRegistro(
  registro: RegistroTempoRentabilidadeEntrada,
  agora: Date
): number {
  const baseSegundos = sanitizarNaoNegativo(registro.duracao_segundos);

  if (registro.finalizado_em !== null) {
    return baseSegundos;
  }

  const inicioMs = Date.parse(registro.iniciado_em);
  if (!Number.isFinite(inicioMs)) {
    return baseSegundos;
  }

  const decorridos = Math.max(0, Math.floor((agora.getTime() - inicioMs) / 1000));
  return baseSegundos + decorridos;
}

function pertenceAoMesReferenciaUTC(iniciadoEm: string, referencia: Date): boolean {
  const inicioMs = Date.parse(iniciadoEm);
  if (!Number.isFinite(inicioMs)) {
    return false;
  }

  const dataInicio = new Date(inicioMs);
  return (
    dataInicio.getUTCFullYear() === referencia.getUTCFullYear() &&
    dataInicio.getUTCMonth() === referencia.getUTCMonth()
  );
}

/**
 * Calcula indicadores de rentabilidade, consumo de horas e detecção de scope creep
 * de um projeto de forma 100% pura e determinística.
 */
export function calcularRentabilidadeProjeto(
  projeto: ProjetoRentabilidadeEntrada,
  cartoes: readonly CartaoRentabilidadeEntrada[],
  registrosTempo: readonly RegistroTempoRentabilidadeEntrada[],
  agora: Date = new Date()
): ResultadoRentabilidade {
  const valorTotal = sanitizarNaoNegativo(projeto.valor_total);
  const valorHoraMeta = sanitizarNaoNegativo(projeto.valor_hora_meta);
  const horasEstimadas = sanitizarNaoNegativo(projeto.horas_estimadas);

  const idsCartoesForaEscopo = new Set<string>();
  for (const cartao of cartoes) {
    if (cartao.id && cartao.fora_escopo === true) {
      idsCartoesForaEscopo.add(cartao.id);
    }
  }

  let segundosTotais = 0;
  let segundosFaturaveis = 0;
  let segundosForaEscopo = 0;
  let segundosMes = 0;
  let possuiSessaoAtiva = false;

  for (const registro of registrosTempo) {
    if (registro.finalizado_em === null) {
      possuiSessaoAtiva = true;
    }

    const segundos = calcularSegundosRegistro(registro, agora);
    segundosTotais += segundos;

    if (registro.faturavel !== false) {
      segundosFaturaveis += segundos;
    }

    if (idsCartoesForaEscopo.has(registro.id_cartao)) {
      segundosForaEscopo += segundos;
    }

    if (pertenceAoMesReferenciaUTC(registro.iniciado_em, agora)) {
      segundosMes += segundos;
    }
  }

  const horasRealizadas = segundosTotais / 3600;
  const horasFaturaveis = segundosFaturaveis / 3600;
  const horasForaEscopo = segundosForaEscopo / 3600;
  const horasRealizadasMes = segundosMes / 3600;

  let valorHoraReal: number;
  if (projeto.tipo_cobranca === "hora") {
    valorHoraReal = valorHoraMeta;
  } else if (projeto.tipo_cobranca === "recorrente") {
    valorHoraReal =
      horasRealizadasMes > 0 ? valorTotal / horasRealizadasMes : valorHoraMeta;
  } else {
    valorHoraReal =
      horasRealizadas > 0 ? valorTotal / horasRealizadas : valorHoraMeta;
  }

  const faturamentoAcumulado =
    projeto.tipo_cobranca === "hora"
      ? horasFaturaveis * valorHoraMeta
      : valorTotal;

  const consumoHorasPct =
    horasEstimadas > 0 ? (horasRealizadas / horasEstimadas) * 100 : 0;

  const motivosAlerta: string[] = [];
  const consumoCritico = consumoHorasPct > 100 + EPSILON;
  const consumoAtencao = !consumoCritico && consumoHorasPct >= 80 - EPSILON;
  const temScopeCreep = horasForaEscopo > 0;
  const valorHoraAbaixoMeta = valorHoraReal + EPSILON < valorHoraMeta;

  if (consumoCritico) {
    motivosAlerta.push(
      `Consumo de horas acima do estimado (${consumoHorasPct.toFixed(0)}%). Considere renegociar prazo ou escopo.`
    );
  } else if (consumoAtencao) {
    motivosAlerta.push(
      `Consumo de horas em alerta (${consumoHorasPct.toFixed(0)}% das horas estimadas).`
    );
  }

  if (temScopeCreep) {
    motivosAlerta.push(
      `Scope creep detectado: ${formatarHoras(horasForaEscopo)} registradas em tarefas fora do escopo. Avalie emitir um aditivo contratual.`
    );
  }

  if (valorHoraAbaixoMeta) {
    motivosAlerta.push(
      `Valor/hora efetivo (${formatarMoedaBRL(valorHoraReal)}/h) abaixo da meta (${formatarMoedaBRL(valorHoraMeta)}/h).`
    );
  }

  let statusSaude: StatusSaudeRentabilidade = "saudavel";
  if (consumoCritico || temScopeCreep) {
    statusSaude = "critico";
  } else if (consumoAtencao || valorHoraAbaixoMeta) {
    statusSaude = "atencao";
  }

  return {
    horas_realizadas: horasRealizadas,
    horas_faturaveis: horasFaturaveis,
    horas_fora_escopo: horasForaEscopo,
    horas_realizadas_mes: horasRealizadasMes,
    valor_hora_real: valorHoraReal,
    valor_hora_meta: valorHoraMeta,
    faturamento_acumulado: faturamentoAcumulado,
    consumo_horas_pct: consumoHorasPct,
    status_saude: statusSaude,
    motivos_alerta: motivosAlerta,
    possui_sessao_ativa: possuiSessaoAtiva,
    segundos_totais: segundosTotais,
  };
}
