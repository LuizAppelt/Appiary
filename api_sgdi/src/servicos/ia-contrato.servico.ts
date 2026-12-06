import { config } from '../config/env.js';
import {
  entrevistaContratoJsonSchema,
  entrevistaContratoSaidaSchema,
  explicarClausulaJsonSchema,
  explicarClausulaSaidaSchema,
  gerarContratoJsonSchema,
  gerarContratoSaidaSchema,
  refinarContratoJsonSchema,
  refinarContratoSaidaSchema,
  type EntrevistaContratoEntrada,
  type EntrevistaContratoSaida,
  type ExplicarClausulaEntrada,
  type ExplicarClausulaSaida,
  type GerarContratoEntrada,
  type GerarContratoSaida,
  type RefinarContratoEntrada,
  type RefinarContratoSaida,
} from '../esquemas/ia.esquemas.js';
import {
  AVISO_LEGAL_CONTRATO_DETERMINISTICO,
  SYSTEM_PROMPT_ENTREVISTA_CONTRATO,
  SYSTEM_PROMPT_EXPLICAR_CLAUSULA,
  SYSTEM_PROMPT_GERAR_CONTRATO,
  SYSTEM_PROMPT_REFINAR_CONTRATO,
  construirPromptEntrevistaContrato,
  construirPromptExplicarClausula,
  construirPromptGerarContrato,
  construirPromptRefinarContrato,
} from '../prompts/contrato.prompt.js';
import {
  ErroIa,
  geminiServico,
  registrarTelemetriaIa,
  type ServicoGemini,
  type UsoTokensIa,
} from './gemini.servico.js';

export interface MetadadosIaResposta {
  modelo: string;
  usage: UsoTokensIa;
  gerado_em: string;
}

export interface ResultadoEntrevistaContratoIa {
  entrevista: EntrevistaContratoSaida;
  metadados_ia: MetadadosIaResposta;
}

export interface ResultadoExplicarClausulaIa {
  explicacao: ExplicarClausulaSaida;
  metadados_ia: MetadadosIaResposta;
}

export interface ResultadoGerarContratoIa {
  contrato: GerarContratoSaida;
  metadados_ia: MetadadosIaResposta & {
    tokens_total: number;
    respostas_entrevista: Record<string, string>;
  };
}

export interface ResultadoRefinarContratoIa {
  refinamento: RefinarContratoSaida;
  metadados_ia: MetadadosIaResposta;
}

const REGEX_VARIAVEIS_TEMPLATE = /\{\{([a-z0-9_.]+)\}\}/g;

const PADROES_ALTO_RISCO_FREELANCER: Array<{ regex: RegExp; alerta: string }> = [
  {
    regex: /revis[oõ]es?\s+ilimitad|altera[cç][oõ]es?\s+ilimitad/i,
    alerta:
      'Alerta de risco: oferecer revisões ilimitadas expõe o projeto a scope creep contínuo e reduz drasticamente seu valor/hora efetivo. Recomenda-se limitar a 2 ou 3 rodadas e cobrar extras por hora ou pacote.',
  },
  {
    regex:
      /(ceder|transferir|entregar).{0,40}(c[oó]digo|propriedade\s+intelectual|direitos).{0,40}(antes\s+do\s+pagamento|sem\s+quita[cç][aã]o|independente\s+do\s+pagamento)/i,
    alerta:
      'Alerta de risco: transferir propriedade intelectual ou código-fonte antes da quitação integral elimina sua principal garantia contra inadimplência. O ideal é condicionar a cessão ao pagamento total.',
  },
  {
    regex: /(remover|retirar|sem|isentar).{0,30}(multa|juros|inadimpl[eê]ncia|rescis[aã]o)/i,
    alerta:
      'Alerta de risco: remover previsões de multa, juros ou compensação por rescisão dificulta a cobrança em caso de atraso ou cancelamento abrupto pelo cliente.',
  },
  {
    regex: /responsabilidade\s+ilimitad/i,
    alerta:
      'Alerta de risco: assumir responsabilidade ilimitada pode gerar passivo financeiro muito superior ao valor recebido no projeto. Recomenda-se limitar a responsabilidade ao valor total do contrato.',
  },
];

function extrairVariaveisTemplateDoContrato(dados: GerarContratoSaida): string[] {
  const encontrados = new Set<string>(dados.variaveis_utilizadas ?? []);
  const textos = [
    dados.preambulo_markdown,
    ...dados.clausulas.map((c) => c.conteudo_markdown),
    dados.bloco_assinaturas_markdown,
  ];

  for (const texto of textos) {
    let match: RegExpExecArray | null;
    REGEX_VARIAVEIS_TEMPLATE.lastIndex = 0;
    while ((match = REGEX_VARIAVEIS_TEMPLATE.exec(texto)) !== null) {
      encontrados.add(`{{${match[1]}}}`);
    }
  }

  return Array.from(encontrados);
}

/**
 * Pós-processador determinístico do contrato gerado:
 * - Garante numeração sequencial das cláusulas (1..N);
 * - Extrai e consolida todas as variáveis `{{...}}` presentes na minuta;
 * - Reforça de forma determinística o aviso legal obrigatório.
 */
export function posProcessarContratoGerado(dados: GerarContratoSaida): GerarContratoSaida {
  const clausulasNumeradas = dados.clausulas.map((clausula, index) => ({
    ...clausula,
    numero: index + 1,
  }));

  const variaveisUtilizadas = extrairVariaveisTemplateDoContrato({
    ...dados,
    clausulas: clausulasNumeradas,
  });

  const avisoLegal =
    dados.aviso_legal && /advogad/i.test(dados.aviso_legal)
      ? dados.aviso_legal
      : AVISO_LEGAL_CONTRATO_DETERMINISTICO;

  return {
    ...dados,
    clausulas: clausulasNumeradas,
    variaveis_utilizadas: variaveisUtilizadas,
    aviso_legal: avisoLegal,
  };
}

/**
 * Pós-processador determinístico do refinamento:
 * - Garante que nenhuma cláusula original não afetada tenha sido perdida;
 * - Aplica salvaguarda determinística do Guardião do Freelancer caso a instrução peça algo de alto risco.
 */
export function posProcessarRefinamentoContrato(
  dados: RefinarContratoSaida,
  entrada: RefinarContratoEntrada
): RefinarContratoSaida {
  const mapaAtualizadas = new Map(
    dados.clausulas_atualizadas.map((clausula) => [clausula.id, clausula])
  );

  const clausulasPreservadas = entrada.clausulas_atuais.map((original) => {
    const atualizada = mapaAtualizadas.get(original.id);
    if (atualizada) {
      mapaAtualizadas.delete(original.id);
      return atualizada;
    }
    return {
      ...original,
      foi_alterada: false,
    };
  });

  // Inclui eventuais novas cláusulas criadas pela IA
  for (const nova of mapaAtualizadas.values()) {
    clausulasPreservadas.push(nova);
  }

  const clausulasNumeradas = clausulasPreservadas.map((clausula, index) => ({
    ...clausula,
    numero: index + 1,
  }));

  let alertaRisco = dados.alerta_risco?.trim() ? dados.alerta_risco.trim() : null;
  if (!alertaRisco) {
    for (const padrao of PADROES_ALTO_RISCO_FREELANCER) {
      if (padrao.regex.test(entrada.instrucao)) {
        alertaRisco = padrao.alerta;
        break;
      }
    }
  }

  return {
    ...dados,
    clausulas_atualizadas: clausulasNumeradas,
    alerta_risco: alertaRisco,
  };
}

export interface ServicoIaContrato {
  conduzirEntrevista(
    entrada: EntrevistaContratoEntrada,
    opcoes?: { idUsuario?: string; signal?: AbortSignal }
  ): Promise<ResultadoEntrevistaContratoIa>;
  explicarClausula(
    entrada: ExplicarClausulaEntrada,
    opcoes?: { idUsuario?: string; signal?: AbortSignal }
  ): Promise<ResultadoExplicarClausulaIa>;
  gerarContrato(
    entrada: GerarContratoEntrada,
    opcoes?: { idUsuario?: string; signal?: AbortSignal }
  ): Promise<ResultadoGerarContratoIa>;
  gerarContratoStream(
    entrada: GerarContratoEntrada,
    onDelta: (textoDelta: string) => void,
    opcoes?: { idUsuario?: string; signal?: AbortSignal }
  ): Promise<ResultadoGerarContratoIa>;
  refinarContrato(
    entrada: RefinarContratoEntrada,
    opcoes?: { idUsuario?: string; signal?: AbortSignal }
  ): Promise<ResultadoRefinarContratoIa>;
}

export function criarServicoIaContrato(
  servicoAi: ServicoGemini = geminiServico
): ServicoIaContrato {
  return {
    async conduzirEntrevista(
      entrada: EntrevistaContratoEntrada,
      opcoes?: { idUsuario?: string; signal?: AbortSignal }
    ): Promise<ResultadoEntrevistaContratoIa> {
      const modelo = config.geminiModelRapido;
      const inicio = Date.now();

      try {
        const resultado = await servicoAi.gerarJsonEstruturado({
          modelo,
          systemInstruction: SYSTEM_PROMPT_ENTREVISTA_CONTRATO,
          promptUsuario: construirPromptEntrevistaContrato(entrada),
          jsonSchema: entrevistaContratoJsonSchema,
          schemaSaida: entrevistaContratoSaidaSchema,
          temperature: 0.25,
          thinkingLevel: 'minimal',
          maxOutputTokens: 1500,
          signal: opcoes?.signal,
        });

        await registrarTelemetriaIa({
          idUsuario: opcoes?.idUsuario,
          acao: 'IA_CONTRATO_ENTREVISTA',
          endpoint: '/api/ia/contrato/entrevista',
          modelo: resultado.modelo,
          usage: resultado.usage,
          duracaoMs: resultado.duracaoMs,
          sucesso: true,
        });

        return {
          entrevista: {
            ...resultado.dados,
            progresso_total: 9,
          },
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
          acao: 'IA_CONTRATO_ENTREVISTA',
          endpoint: '/api/ia/contrato/entrevista',
          modelo,
          duracaoMs: Date.now() - inicio,
          sucesso: false,
          codigoErro: erroMapeado?.codigoErro,
        });
        throw err;
      }
    },

    async explicarClausula(
      entrada: ExplicarClausulaEntrada,
      opcoes?: { idUsuario?: string; signal?: AbortSignal }
    ): Promise<ResultadoExplicarClausulaIa> {
      const modelo = config.geminiModelRapido;
      const inicio = Date.now();

      try {
        const resultado = await servicoAi.gerarJsonEstruturado({
          modelo,
          systemInstruction: SYSTEM_PROMPT_EXPLICAR_CLAUSULA,
          promptUsuario: construirPromptExplicarClausula(entrada),
          jsonSchema: explicarClausulaJsonSchema,
          schemaSaida: explicarClausulaSaidaSchema,
          temperature: 0.3,
          thinkingLevel: 'minimal',
          maxOutputTokens: 1200,
          signal: opcoes?.signal,
        });

        await registrarTelemetriaIa({
          idUsuario: opcoes?.idUsuario,
          acao: 'IA_CONTRATO_EXPLICAR_CLAUSULA',
          endpoint: '/api/ia/contrato/explicar-clausula',
          modelo: resultado.modelo,
          usage: resultado.usage,
          duracaoMs: resultado.duracaoMs,
          sucesso: true,
        });

        return {
          explicacao: resultado.dados,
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
          acao: 'IA_CONTRATO_EXPLICAR_CLAUSULA',
          endpoint: '/api/ia/contrato/explicar-clausula',
          modelo,
          duracaoMs: Date.now() - inicio,
          sucesso: false,
          codigoErro: erroMapeado?.codigoErro,
        });
        throw err;
      }
    },

    async gerarContrato(
      entrada: GerarContratoEntrada,
      opcoes?: { idUsuario?: string; signal?: AbortSignal }
    ): Promise<ResultadoGerarContratoIa> {
      const modelo = config.geminiModelContrato;
      const inicio = Date.now();

      try {
        const resultado = await servicoAi.gerarJsonEstruturado({
          modelo,
          systemInstruction: SYSTEM_PROMPT_GERAR_CONTRATO,
          promptUsuario: construirPromptGerarContrato(entrada),
          jsonSchema: gerarContratoJsonSchema,
          schemaSaida: gerarContratoSaidaSchema,
          temperature: 0.2,
          thinkingLevel: 'medium',
          maxOutputTokens: 8192,
          signal: opcoes?.signal,
        });

        const contrato = posProcessarContratoGerado(resultado.dados);

        await registrarTelemetriaIa({
          idUsuario: opcoes?.idUsuario,
          acao: 'IA_CONTRATO_GERAR',
          endpoint: '/api/ia/contrato/gerar',
          modelo: resultado.modelo,
          usage: resultado.usage,
          duracaoMs: resultado.duracaoMs,
          sucesso: true,
        });

        return {
          contrato,
          metadados_ia: {
            modelo: resultado.modelo,
            usage: resultado.usage,
            tokens_total: resultado.usage.tokens_total,
            gerado_em: new Date().toISOString(),
            respostas_entrevista: entrada.respostas_entrevista,
          },
        };
      } catch (err) {
        const erroMapeado = err instanceof ErroIa ? err : undefined;
        await registrarTelemetriaIa({
          idUsuario: opcoes?.idUsuario,
          acao: 'IA_CONTRATO_GERAR',
          endpoint: '/api/ia/contrato/gerar',
          modelo,
          duracaoMs: Date.now() - inicio,
          sucesso: false,
          codigoErro: erroMapeado?.codigoErro,
        });
        throw err;
      }
    },

    async gerarContratoStream(
      entrada: GerarContratoEntrada,
      onDelta: (textoDelta: string) => void,
      opcoes?: { idUsuario?: string; signal?: AbortSignal }
    ): Promise<ResultadoGerarContratoIa> {
      const modelo = config.geminiModelContrato;
      const inicio = Date.now();

      try {
        const resultado = await servicoAi.gerarJsonEstruturadoStream(
          {
            modelo,
            systemInstruction: SYSTEM_PROMPT_GERAR_CONTRATO,
            promptUsuario: construirPromptGerarContrato(entrada),
            jsonSchema: gerarContratoJsonSchema,
            schemaSaida: gerarContratoSaidaSchema,
            temperature: 0.2,
            thinkingLevel: 'medium',
            maxOutputTokens: 8192,
            signal: opcoes?.signal,
          },
          onDelta
        );

        const contrato = posProcessarContratoGerado(resultado.dados);

        await registrarTelemetriaIa({
          idUsuario: opcoes?.idUsuario,
          acao: 'IA_CONTRATO_GERAR_STREAM',
          endpoint: '/api/ia/contrato/gerar?stream=true',
          modelo: resultado.modelo,
          usage: resultado.usage,
          duracaoMs: resultado.duracaoMs,
          sucesso: true,
        });

        return {
          contrato,
          metadados_ia: {
            modelo: resultado.modelo,
            usage: resultado.usage,
            tokens_total: resultado.usage.tokens_total,
            gerado_em: new Date().toISOString(),
            respostas_entrevista: entrada.respostas_entrevista,
          },
        };
      } catch (err) {
        const erroMapeado = err instanceof ErroIa ? err : undefined;
        await registrarTelemetriaIa({
          idUsuario: opcoes?.idUsuario,
          acao: 'IA_CONTRATO_GERAR_STREAM',
          endpoint: '/api/ia/contrato/gerar?stream=true',
          modelo,
          duracaoMs: Date.now() - inicio,
          sucesso: false,
          codigoErro: erroMapeado?.codigoErro,
        });
        throw err;
      }
    },

    async refinarContrato(
      entrada: RefinarContratoEntrada,
      opcoes?: { idUsuario?: string; signal?: AbortSignal }
    ): Promise<ResultadoRefinarContratoIa> {
      const modelo = config.geminiModelContrato;
      const inicio = Date.now();

      try {
        const resultado = await servicoAi.gerarJsonEstruturado({
          modelo,
          systemInstruction: SYSTEM_PROMPT_REFINAR_CONTRATO,
          promptUsuario: construirPromptRefinarContrato(entrada),
          jsonSchema: refinarContratoJsonSchema,
          schemaSaida: refinarContratoSaidaSchema,
          temperature: 0.2,
          thinkingLevel: 'low',
          maxOutputTokens: 6000,
          signal: opcoes?.signal,
        });

        const refinamento = posProcessarRefinamentoContrato(resultado.dados, entrada);

        await registrarTelemetriaIa({
          idUsuario: opcoes?.idUsuario,
          acao: 'IA_CONTRATO_REFINAR',
          endpoint: '/api/ia/contrato/refinar',
          modelo: resultado.modelo,
          usage: resultado.usage,
          duracaoMs: resultado.duracaoMs,
          sucesso: true,
        });

        return {
          refinamento,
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
          acao: 'IA_CONTRATO_REFINAR',
          endpoint: '/api/ia/contrato/refinar',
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

export const iaContratoServico = criarServicoIaContrato();
