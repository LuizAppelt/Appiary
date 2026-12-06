import { z } from 'zod';

export const LIMITE_DESCRICAO_CHARS = 8000;
export const LIMITE_CONTRATO_MARKDOWN_CHARS = 30000;
export const LIMITE_HISTORICO_TURNOS = 20;

export const BLOCOS_ENTREVISTA_CONTRATO = [
  'objeto_entregaveis',
  'nao_incluso',
  'prazo_dependencias',
  'valor_pagamento',
  'revisoes_alteracoes',
  'propriedade_intelectual',
  'confidencialidade_lgpd',
  'atraso_rescisao_multa',
  'vinculo_foro',
] as const;

export type BlocoEntrevistaContrato = (typeof BLOCOS_ENTREVISTA_CONTRATO)[number];

export const blocoEntrevistaContratoSchema = z.enum(BLOCOS_ENTREVISTA_CONTRATO);

const dataIsoSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato YYYY-MM-DD');

const turnoHistoricoSchema = z.object({
  papel: z.enum(['assistente', 'usuario']),
  bloco: blocoEntrevistaContratoSchema.optional(),
  conteudo: z.string().trim().min(1).max(4000),
});

export const contextoProjetoContratoSchema = z.object({
  id: z.string().max(120).optional(),
  titulo: z.string().trim().max(200).optional(),
  descricao: z.string().max(LIMITE_DESCRICAO_CHARS).optional(),
  tipo_cobranca: z.enum(['fixo', 'hora', 'recorrente']).optional(),
  valor_total: z.number().nonnegative().nullable().optional(),
  valor_hora_meta: z.number().nonnegative().nullable().optional(),
  data_inicio: dataIsoSchema.nullable().optional(),
  data_entrega: dataIsoSchema.nullable().optional(),
  horas_estimadas: z.number().nonnegative().nullable().optional(),
  cliente_nome: z.string().trim().max(200).nullable().optional(),
  cliente_empresa: z.string().trim().max(200).nullable().optional(),
  prestador_nome: z.string().trim().max(200).nullable().optional(),
  cidade_foro: z.string().trim().max(120).nullable().optional(),
});

// ============================================================================
// A) POST /api/ia/planejar-projeto
// ============================================================================

export const planejarProjetoEntradaSchema = z.object({
  projeto: z.object({
    id: z.string().max(120).optional(),
    titulo: z.string().trim().min(2, 'Título do projeto é obrigatório').max(200),
    descricao: z
      .string()
      .trim()
      .min(10, 'Descrição do projeto deve ter ao menos 10 caracteres')
      .max(LIMITE_DESCRICAO_CHARS, `Descrição excede o limite de ${LIMITE_DESCRICAO_CHARS} caracteres`),
    tipo_cobranca: z.enum(['fixo', 'hora', 'recorrente']).default('fixo'),
    valor_total: z.number().nonnegative().nullable().optional(),
    valor_hora_meta: z.number().nonnegative().nullable().optional(),
    data_inicio: dataIsoSchema.nullable().optional(),
    data_entrega: dataIsoSchema.nullable().optional(),
    horas_disponiveis_dia: z.number().positive().max(24).optional(),
  }),
  cliente: z
    .object({
      nome: z.string().trim().max(200).optional(),
      empresa: z.string().trim().max(200).nullable().optional(),
    })
    .optional(),
  contrato_resumo: z.string().max(LIMITE_DESCRICAO_CHARS).optional(),
  instrucao_extra: z.string().max(2000).optional(),
  colunas_disponiveis: z
    .array(z.string().trim().min(1).max(60))
    .min(1)
    .max(12)
    .default(['todo', 'in-progress', 'done']),
});

export const tarefaPlanejamentoSaidaSchema = z.object({
  titulo: z.string().min(1).max(120),
  descricao: z.string().min(1),
  prioridade: z.enum(['high', 'medium', 'low']),
  complexidade: z.enum(['low', 'medium', 'high', 'very-high']),
  horas_estimadas: z.number().positive(),
  data_vencimento: dataIsoSchema,
  coluna_inicial: z.string().min(1),
  checklist_titulo: z.string().min(1),
  subtarefas: z.array(z.string().min(1).max(160)),
});

export const fasePlanejamentoSaidaSchema = z.object({
  ordem: z.number().int().positive(),
  nome: z.string().min(1),
  objetivo: z.string().min(1),
  data_marco_sugerida: dataIsoSchema,
  tarefas: z.array(tarefaPlanejamentoSaidaSchema).min(1),
});

export const planejarProjetoSaidaSchema = z.object({
  resumo_executivo: z.string().min(1),
  horas_totais_estimadas: z.number().nonnegative(),
  viabilidade_prazo: z.object({
    status: z.enum(['confortavel', 'apertado', 'inviavel']),
    justificativa: z.string().min(1),
  }),
  fases: z.array(fasePlanejamentoSaidaSchema).min(1),
  riscos_e_premissas: z.array(z.string().min(1)),
});

// ============================================================================
// B) POST /api/ia/contrato/entrevista
// ============================================================================

export const entrevistaContratoEntradaSchema = z.object({
  historico: z
    .array(turnoHistoricoSchema)
    .max(LIMITE_HISTORICO_TURNOS, `Histórico excede o limite de ${LIMITE_HISTORICO_TURNOS} turnos`)
    .default([]),
  respostas_parciais: z.record(z.string(), z.string().max(4000)).default({}),
  bloco_atual: blocoEntrevistaContratoSchema.optional(),
  resposta_atual: z.string().max(4000).optional(),
  contexto_projeto: contextoProjetoContratoSchema.optional(),
});

export const entrevistaContratoSaidaSchema = z.object({
  bloco: blocoEntrevistaContratoSchema,
  progresso_atual: z.number().int().min(1).max(9),
  progresso_total: z.number().int().min(9).max(9),
  entrevista_concluida: z.boolean(),
  pergunta: z.string().min(1),
  entenda_essa_clausula: z.object({
    por_que_importa: z.string().min(1),
    risco_se_omitir: z.string().min(1),
    dica_pratica: z.string().min(1),
  }),
  opcoes_rapidas: z
    .array(
      z.object({
        id: z.string().min(1),
        rotulo: z.string().min(1),
        perfil: z.enum(['protetivo', 'equilibrado', 'flexivel']),
        recomendada: z.boolean(),
        valor_resposta: z.string().min(1),
      })
    )
    .min(1)
    .max(5),
  resumo_parcial_clausula: z.string().nullable(),
});

// ============================================================================
// C) POST /api/ia/contrato/explicar-clausula
// ============================================================================

export const explicarClausulaEntradaSchema = z.object({
  titulo_clausula: z.string().trim().min(1, 'Título da cláusula é obrigatório').max(200),
  texto_clausula: z
    .string()
    .trim()
    .min(5, 'Texto da cláusula é obrigatório')
    .max(
      LIMITE_CONTRATO_MARKDOWN_CHARS,
      `Texto da cláusula excede o limite de ${LIMITE_CONTRATO_MARKDOWN_CHARS} caracteres`
    ),
  duvida_usuario: z.string().trim().max(2000).optional(),
});

export const explicarClausulaSaidaSchema = z.object({
  traducao_simples: z.string().min(1),
  como_te_protege: z.string().min(1),
  pontos_de_atencao: z.array(z.string().min(1)),
  nivel_protecao_freelancer: z.enum(['alto', 'equilibrado', 'baixo']),
  sugestoes_ajuste: z.array(z.string().min(1)),
});

// ============================================================================
// D) POST /api/ia/contrato/gerar
// ============================================================================

export const clausulaContratoSchema = z.object({
  id: z.string().min(1),
  numero: z.number().int().positive(),
  titulo: z.string().min(1),
  conteudo_markdown: z.string().min(1).max(LIMITE_CONTRATO_MARKDOWN_CHARS),
  resumo_leigo: z.string().min(1),
});

export const gerarContratoEntradaSchema = z.object({
  respostas_entrevista: z
    .record(z.string(), z.string().max(4000))
    .refine((respostas) => Object.keys(respostas).length > 0, {
      message: 'Informe ao menos uma resposta da entrevista para gerar o contrato.',
    }),
  tom: z.enum(['protetivo', 'equilibrado', 'flexivel']).default('equilibrado'),
  incluir_variaveis_template: z.boolean().default(true),
  contexto_projeto: contextoProjetoContratoSchema.optional(),
  historico: z
    .array(turnoHistoricoSchema)
    .max(LIMITE_HISTORICO_TURNOS, `Histórico excede o limite de ${LIMITE_HISTORICO_TURNOS} turnos`)
    .optional(),
});

export const gerarContratoSaidaSchema = z.object({
  titulo_sugerido: z.string().min(1),
  preambulo_markdown: z.string().min(1),
  clausulas: z.array(clausulaContratoSchema).min(1),
  bloco_assinaturas_markdown: z.string().min(1),
  variaveis_utilizadas: z.array(z.string()),
  checklist_revisao_humana: z.array(z.string().min(1)),
  aviso_legal: z.string().min(1),
});

// ============================================================================
// E) POST /api/ia/contrato/refinar
// ============================================================================

export const refinarContratoEntradaSchema = z
  .object({
    clausulas_atuais: z.array(clausulaContratoSchema).min(1, 'Informe ao menos uma cláusula atual'),
    clausula_alvo_id: z.string().trim().min(1).nullable().optional(),
    instrucao: z
      .string()
      .trim()
      .min(3, 'Instrução de refinamento é obrigatória')
      .max(4000),
    contrato_markdown: z
      .string()
      .max(
        LIMITE_CONTRATO_MARKDOWN_CHARS,
        `contrato_markdown excede o limite de ${LIMITE_CONTRATO_MARKDOWN_CHARS} caracteres`
      )
      .optional(),
    historico: z
      .array(turnoHistoricoSchema)
      .max(LIMITE_HISTORICO_TURNOS, `Histórico excede o limite de ${LIMITE_HISTORICO_TURNOS} turnos`)
      .optional(),
  })
  .refine(
    (dados) => {
      const tamanhoTotalClausulas = dados.clausulas_atuais.reduce(
        (acc, c) => acc + c.conteudo_markdown.length,
        0
      );
      return tamanhoTotalClausulas <= LIMITE_CONTRATO_MARKDOWN_CHARS;
    },
    {
      message: `Tamanho combinado das cláusulas excede o limite de ${LIMITE_CONTRATO_MARKDOWN_CHARS} caracteres`,
      path: ['clausulas_atuais'],
    }
  );

export const clausulaRefinadaSchema = clausulaContratoSchema.extend({
  foi_alterada: z.boolean(),
});

export const refinarContratoSaidaSchema = z.object({
  clausulas_atualizadas: z.array(clausulaRefinadaSchema).min(1),
  resumo_alteracoes: z.string().min(1),
  alerta_risco: z.string().nullable(),
});

// ============================================================================
// JSON Schemas para Gemini Structured Outputs (`responseJsonSchema`)
// ============================================================================

function paraJsonSchemaGemini(schema: z.ZodType): Record<string, unknown> {
  const jsonSchema = z.toJSONSchema(schema) as Record<string, unknown>;
  const { $schema: _ignorado, ...limpo } = jsonSchema;
  return limpo;
}

export const planejarProjetoJsonSchema = paraJsonSchemaGemini(planejarProjetoSaidaSchema);
export const entrevistaContratoJsonSchema = paraJsonSchemaGemini(entrevistaContratoSaidaSchema);
export const explicarClausulaJsonSchema = paraJsonSchemaGemini(explicarClausulaSaidaSchema);
export const gerarContratoJsonSchema = paraJsonSchemaGemini(gerarContratoSaidaSchema);
export const refinarContratoJsonSchema = paraJsonSchemaGemini(refinarContratoSaidaSchema);

// Tipos inferidos
export type PlanejarProjetoEntrada = z.infer<typeof planejarProjetoEntradaSchema>;
export type PlanejarProjetoSaida = z.infer<typeof planejarProjetoSaidaSchema>;
export type EntrevistaContratoEntrada = z.infer<typeof entrevistaContratoEntradaSchema>;
export type EntrevistaContratoSaida = z.infer<typeof entrevistaContratoSaidaSchema>;
export type ExplicarClausulaEntrada = z.infer<typeof explicarClausulaEntradaSchema>;
export type ExplicarClausulaSaida = z.infer<typeof explicarClausulaSaidaSchema>;
export type GerarContratoEntrada = z.infer<typeof gerarContratoEntradaSchema>;
export type GerarContratoSaida = z.infer<typeof gerarContratoSaidaSchema>;
export type RefinarContratoEntrada = z.infer<typeof refinarContratoEntradaSchema>;
export type RefinarContratoSaida = z.infer<typeof refinarContratoSaidaSchema>;
export type ClausulaContrato = z.infer<typeof clausulaContratoSchema>;
