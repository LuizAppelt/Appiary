import { config } from '../config/env.js';
import {
  planejarProjetoJsonSchema,
  planejarProjetoSaidaSchema,
  type PlanejarProjetoEntrada,
  type PlanejarProjetoSaida,
} from '../esquemas/ia.esquemas.js';
import {
  SYSTEM_PROMPT_PLANEJAMENTO,
  construirPromptPlanejamento,
} from '../prompts/planejamento.prompt.js';
import {
  ErroIa,
  geminiServico,
  registrarTelemetriaIa,
  type ServicoGemini,
  type UsoTokensIa,
} from './gemini.servico.js';

export interface ResultadoPlanejamentoIa {
  planejamento: PlanejarProjetoSaida;
  metadados_ia: {
    modelo: string;
    usage: UsoTokensIa;
    gerado_em: string;
  };
}

function clampDataIso(data: string, inicio?: string | null, fim?: string | null): string {
  let resultado = data;
  if (inicio && resultado < inicio) {
    resultado = inicio;
  }
  if (fim && resultado > fim) {
    resultado = fim;
  }
  return resultado;
}

function arredondarHoras(valor: number): number {
  return Math.round(valor * 100) / 100;
}

/**
 * Pós-processador determinístico do planejamento:
 * 1. Faz clamp de todas as datas (fases e tarefas) no intervalo [data_inicio, data_entrega];
 * 2. Garante ordem cronológica crescente das fases e renumeração sequencial (1..N);
 * 3. Garante coluna_inicial válida dentre `colunas_disponiveis`;
 * 4. Recalcula `horas_totais_estimadas` pela soma exata das tarefas (nunca confia na aritmética da LLM).
 */
export function posProcessarPlanejamento(
  saida: PlanejarProjetoSaida,
  entrada: PlanejarProjetoEntrada
): PlanejarProjetoSaida {
  const dataInicioBruta = entrada.projeto.data_inicio ?? null;
  const dataEntregaBruta = entrada.projeto.data_entrega ?? null;

  const dataMin = dataInicioBruta;
  let dataMax = dataEntregaBruta;
  if (dataMin && dataMax && dataMin > dataMax) {
    dataMax = dataMin;
  }

  const colunasValidas = new Set(entrada.colunas_disponiveis);
  const colunaPadrao = entrada.colunas_disponiveis[0] ?? 'todo';

  const fasesComDatasClamped = saida.fases
    .map((fase, idx) => ({
      ...fase,
      ordemOriginal: fase.ordem ?? idx + 1,
      data_marco_sugerida: clampDataIso(fase.data_marco_sugerida, dataMin, dataMax),
      tarefas: fase.tarefas.map((tarefa) => ({
        ...tarefa,
        horas_estimadas: arredondarHoras(tarefa.horas_estimadas),
        data_vencimento: clampDataIso(tarefa.data_vencimento, dataMin, dataMax),
        coluna_inicial: colunasValidas.has(tarefa.coluna_inicial)
          ? tarefa.coluna_inicial
          : colunaPadrao,
      })),
    }))
    .sort((a, b) => {
      if (a.ordemOriginal !== b.ordemOriginal) {
        return a.ordemOriginal - b.ordemOriginal;
      }
      return a.data_marco_sugerida.localeCompare(b.data_marco_sugerida);
    });

  // Garante monotonicidade cronológica das datas de marco das fases
  let marcoAnterior: string | null = null;
  const fasesNormalizadas = fasesComDatasClamped.map((fase, idx) => {
    let dataMarco = fase.data_marco_sugerida;
    if (marcoAnterior && dataMarco < marcoAnterior) {
      dataMarco = clampDataIso(marcoAnterior, dataMin, dataMax);
    }
    marcoAnterior = dataMarco;

    const { ordemOriginal: _ignorado, ...restoFase } = fase;
    return {
      ...restoFase,
      ordem: idx + 1,
      data_marco_sugerida: dataMarco,
    };
  });

  const horasTotaisRecalculadas = arredondarHoras(
    fasesNormalizadas.reduce(
      (totalFases, fase) =>
        totalFases +
        fase.tarefas.reduce((totalTarefas, tarefa) => totalTarefas + tarefa.horas_estimadas, 0),
      0
    )
  );

  return {
    ...saida,
    horas_totais_estimadas: horasTotaisRecalculadas,
    fases: fasesNormalizadas,
  };
}

export interface ServicoIaPlanejamento {
  planejarProjeto(
    entrada: PlanejarProjetoEntrada,
    opcoes?: { idUsuario?: string; signal?: AbortSignal }
  ): Promise<ResultadoPlanejamentoIa>;
}

export function criarServicoIaPlanejamento(
  servicoAi: ServicoGemini = geminiServico
): ServicoIaPlanejamento {
  return {
    async planejarProjeto(
      entrada: PlanejarProjetoEntrada,
      opcoes?: { idUsuario?: string; signal?: AbortSignal }
    ): Promise<ResultadoPlanejamentoIa> {
      const modelo = config.geminiModelRapido;
      const inicio = Date.now();

      try {
        const resultado = await servicoAi.gerarJsonEstruturado({
          modelo,
          systemInstruction: SYSTEM_PROMPT_PLANEJAMENTO,
          promptUsuario: construirPromptPlanejamento(entrada),
          jsonSchema: planejarProjetoJsonSchema,
          schemaSaida: planejarProjetoSaidaSchema,
          temperature: 0.2,
          thinkingLevel: 'low',
          maxOutputTokens: 6000,
          signal: opcoes?.signal,
        });

        const planejamento = posProcessarPlanejamento(resultado.dados, entrada);

        await registrarTelemetriaIa({
          idUsuario: opcoes?.idUsuario,
          acao: 'IA_PLANEJAMENTO',
          endpoint: '/api/ia/planejar-projeto',
          modelo: resultado.modelo,
          usage: resultado.usage,
          duracaoMs: resultado.duracaoMs,
          sucesso: true,
        });

        return {
          planejamento,
          metadados_ia: {
            modelo: resultado.modelo,
            usage: resultado.usage,
            gerado_em: new Date().toISOString(),
          },
        };
      } catch (err) {
        const erroMapeado = err instanceof ErroIa ? err : undefined;
        await registrarTelemetriaIa({
          idUsuario: opcoes?.idUsuario,
          acao: 'IA_PLANEJAMENTO',
          endpoint: '/api/ia/planejar-projeto',
          modelo,
          duracaoMs: Date.now() - inicio,
          sucesso: false,
          codigoErro: erroMapeado?.codigoErro,
        });
        throw err;
      }
    },
  };
}

export const iaPlanejamentoServico = criarServicoIaPlanejamento();
