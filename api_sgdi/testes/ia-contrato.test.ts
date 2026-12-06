import { describe, it, expect, vi, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import * as firebaseServico from '../src/servicos/firebase.servico.js';
import { criarApp } from '../src/app.js';
import { formatadorJson } from '../src/middlewares/formatador-json.js';
import { criarRateLimiterIa } from '../src/middlewares/rate-limit-ia.js';
import { criarIaRotas } from '../src/rotas/ia.rotas.js';
import {
  criarServicoGemini,
  type ClienteGeminiInjetavel,
} from '../src/servicos/gemini.servico.js';
import { criarServicoIaContrato } from '../src/servicos/ia-contrato.servico.js';
import { AVISO_LEGAL_CONTRATO_DETERMINISTICO } from '../src/prompts/contrato.prompt.js';
import type {
  EntrevistaContratoSaida,
  ExplicarClausulaSaida,
  GerarContratoSaida,
  RefinarContratoSaida,
} from '../src/esquemas/ia.esquemas.js';

const RESPOSTA_ENTREVISTA_MOCK: EntrevistaContratoSaida = {
  bloco: 'objeto_entregaveis',
  progresso_atual: 1,
  progresso_total: 9,
  entrevista_concluida: false,
  pergunta: 'Quais entregáveis principais fazem parte deste projeto e como saberemos que está pronto?',
  entenda_essa_clausula: {
    por_que_importa: 'Define exatamente o que você se compromete a entregar.',
    risco_se_omitir: 'O cliente pode cobrar funcionalidades extras sem pagar a mais.',
    dica_pratica: 'Liste telas, módulos e critérios objetivos de aprovação.',
  },
  opcoes_rapidas: [
    {
      id: 'prot',
      rotulo: 'Escopo fechado com lista detalhada',
      perfil: 'protetivo',
      recomendada: false,
      valor_resposta: 'Escopo fechado conforme lista exata de entregáveis aprovados.',
    },
    {
      id: 'eq',
      rotulo: 'Entregáveis claros com pequenas adaptações',
      perfil: 'equilibrado',
      recomendada: true,
      valor_resposta: 'Entregáveis principais definidos com margem para pequenos ajustes.',
    },
    {
      id: 'flex',
      rotulo: 'Escopo aberto por horas trabalhadas',
      perfil: 'flexivel',
      recomendada: false,
      valor_resposta: 'Demandas definidas continuamente conforme horas contratadas.',
    },
  ],
  resumo_parcial_clausula: null,
};

const RESPOSTA_EXPLICAR_MOCK: ExplicarClausulaSaida = {
  traducao_simples: 'O cliente só se torna dono do código depois que pagar 100% do valor combinado.',
  como_te_protege: 'Impede que o cliente use seu trabalho sem concluir o pagamento.',
  pontos_de_atencao: ['Defina também se você pode exibir o projeto no seu portfólio.'],
  nivel_protecao_freelancer: 'alto',
  sugestoes_ajuste: ['Adicionar autorização expressa de exibição em portfólio após o lançamento.'],
};

const RESPOSTA_CONTRATO_MOCK: GerarContratoSaida = {
  titulo_sugerido: 'Contrato de Prestação de Serviços — {{projeto.titulo}}',
  preambulo_markdown:
    'Pelo presente instrumento, **{{cliente.nome}}** (CPF/CNPJ {{cliente.documento}}) e **{{prestador.nome}}** celebram este contrato.',
  clausulas: [
    {
      id: 'clausula-1',
      numero: 1,
      titulo: 'Objeto e Entregáveis',
      conteudo_markdown: 'O CONTRATADO entregará o projeto **{{projeto.titulo}}** conforme escopo acordado.',
      resumo_leigo: 'Descreve o que será desenvolvido e entregue.',
    },
    {
      id: 'clausula-2',
      numero: 2,
      titulo: 'Revisões e Alterações',
      conteudo_markdown: 'Estão incluídas até 2 rodadas de revisão por entregável.',
      resumo_leigo: 'Limita alterações sem custo extra a duas rodadas.',
    },
    {
      id: 'clausula-3',
      numero: 3,
      titulo: 'Propriedade Intelectual',
      conteudo_markdown:
        'A cessão de direitos ocorre somente após a quitação integral do valor de {{contrato.valor}}.',
      resumo_leigo: 'Você só transfere o código após receber todo o pagamento.',
    },
  ],
  bloco_assinaturas_markdown:
    '{{contrato.cidade_foro}}, {{contrato.data_atual}}.\n\n_______________________\n{{cliente.nome}}\n\n_______________________\n{{prestador.nome}}',
  variaveis_utilizadas: ['{{cliente.nome}}'],
  checklist_revisao_humana: ['Conferir CPF/CNPJ das partes', 'Validar chave PIX e vencimentos'],
  aviso_legal: 'Texto genérico sem menção.', // deve ser substituído pelo aviso determinístico
};

function mockarAuthFirebaseValido(uid = 'uid-freela-contrato') {
  vi.spyOn(firebaseServico, 'obterAuthAdmin').mockReturnValue({
    verifyIdToken: vi.fn().mockResolvedValue({
      uid,
      email: 'freela@sgdi.dev',
    }),
  } as unknown as ReturnType<typeof firebaseServico.obterAuthAdmin>);
}

function criarAppTesteContrato(clienteMock: ClienteGeminiInjetavel) {
  const servicoGemini = criarServicoGemini(clienteMock, {
    atrasosRetryMs: [0, 0],
    timeoutMs: 5000,
  });
  const contratoServico = criarServicoIaContrato(servicoGemini);

  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api', formatadorJson);
  app.use(
    '/api/ia',
    criarIaRotas({
      contratoServico,
      rateLimitIteracao: criarRateLimiterIa({
        janelaMs: 60000,
        maximo: 50,
        tipo: 'iteracao',
      }),
      rateLimitGeracao: criarRateLimiterIa({
        janelaMs: 60000,
        maximo: 50,
        tipo: 'geracao',
      }),
    })
  );
  return app;
}

describe('📜 Etapa 2 — IA Assistente de Contratos (/api/ia/contrato/*)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Deve exigir JWT Firebase nos endpoints de contrato e expor os 5 endpoints no OpenAPI', async () => {
    const appPrincipal = criarApp();

    const res401 = await request(appPrincipal)
      .post('/api/ia/contrato/entrevista')
      .send({});
    expect(res401.status).toBe(401);
    expect(res401.body.codigo_erro).toBe('NAO_AUTORIZADO');

    const resSpec = await request(appPrincipal).get('/api/docs/openapi.json');
    expect(resSpec.status).toBe(200);
    expect(resSpec.body.paths['/api/ia/planejar-projeto']).toBeDefined();
    expect(resSpec.body.paths['/api/ia/contrato/entrevista']).toBeDefined();
    expect(resSpec.body.paths['/api/ia/contrato/explicar-clausula']).toBeDefined();
    expect(resSpec.body.paths['/api/ia/contrato/gerar']).toBeDefined();
    expect(resSpec.body.paths['/api/ia/contrato/refinar']).toBeDefined();
  });

  it('POST /api/ia/contrato/entrevista deve retornar próximo bloco dos 9 blocos e validar limite de 20 turnos', async () => {
    mockarAuthFirebaseValido();
    const app = criarAppTesteContrato({
      models: {
        generateContent: vi.fn().mockResolvedValue({
          text: JSON.stringify(RESPOSTA_ENTREVISTA_MOCK),
          usageMetadata: { totalTokenCount: 320 },
        }),
        generateContentStream: vi.fn(),
      },
    });

    const resExcedido = await request(app)
      .post('/api/ia/contrato/entrevista')
      .set('Authorization', 'Bearer token-ok')
      .send({
        historico: Array.from({ length: 21 }, (_, idx) => ({
          papel: idx % 2 === 0 ? 'assistente' : 'usuario',
          conteudo: `Turno ${idx}`,
        })),
      });
    expect(resExcedido.status).toBe(400);
    expect(resExcedido.body.codigo_erro).toBe('PAYLOAD_INVALIDO');

    const resOk = await request(app)
      .post('/api/ia/contrato/entrevista')
      .set('Authorization', 'Bearer token-ok')
      .send({
        historico: [],
        respostas_parciais: {},
        contexto_projeto: {
          titulo: 'Site Institucional',
          valor_total: 4500,
        },
      });

    expect(resOk.status).toBe(200);
    expect(resOk.body.dados).toMatchObject({
      bloco: 'objeto_entregaveis',
      progresso_atual: 1,
      progresso_total: 9,
      entrevista_concluida: false,
    });
    expect(resOk.body.dados.opcoes_rapidas).toHaveLength(3);
  });

  it('POST /api/ia/contrato/explicar-clausula deve retornar explicação leiga e nível de proteção', async () => {
    mockarAuthFirebaseValido();
    const app = criarAppTesteContrato({
      models: {
        generateContent: vi.fn().mockResolvedValue({
          text: JSON.stringify(RESPOSTA_EXPLICAR_MOCK),
          usageMetadata: { totalTokenCount: 280 },
        }),
        generateContentStream: vi.fn(),
      },
    });

    const res = await request(app)
      .post('/api/ia/contrato/explicar-clausula')
      .set('Authorization', 'Bearer token-ok')
      .send({
        titulo_clausula: 'Propriedade Intelectual',
        texto_clausula: 'A cessão definitiva dos direitos patrimoniais fica condicionada à quitação integral.',
      });

    expect(res.status).toBe(200);
    expect(res.body.dados).toMatchObject({
      nivel_protecao_freelancer: 'alto',
      traducao_simples: expect.any(String),
      como_te_protege: expect.any(String),
    });
  });

  it('POST /api/ia/contrato/gerar (JSON) deve preservar {{cliente.nome}} e aplicar aviso_legal determinístico', async () => {
    mockarAuthFirebaseValido();
    const app = criarAppTesteContrato({
      models: {
        generateContent: vi.fn().mockResolvedValue({
          text: JSON.stringify(RESPOSTA_CONTRATO_MOCK),
          usageMetadata: { promptTokenCount: 500, candidatesTokenCount: 900, totalTokenCount: 1400 },
        }),
        generateContentStream: vi.fn(),
      },
    });

    const res = await request(app)
      .post('/api/ia/contrato/gerar')
      .set('Authorization', 'Bearer token-ok')
      .send({
        respostas_entrevista: {
          objeto_entregaveis: 'Landing page e portal',
          valor_pagamento: 'R$ 6.000 em 50/50 via PIX',
        },
        tom: 'equilibrado',
        incluir_variaveis_template: true,
      });

    expect(res.status).toBe(200);
    expect(res.body.dados.preambulo_markdown).toContain('{{cliente.nome}}');
    expect(res.body.dados.variaveis_utilizadas).toEqual(
      expect.arrayContaining(['{{cliente.nome}}', '{{projeto.titulo}}', '{{contrato.valor}}'])
    );
    expect(res.body.dados.aviso_legal).toBe(AVISO_LEGAL_CONTRATO_DETERMINISTICO);
    expect(res.body.metadados_ia.tokens_total).toBe(1400);
  });

  it('POST /api/ia/contrato/gerar?stream=true (SSE) deve emitir eventos status, delta e concluido preservando {{cliente.nome}} e aviso_legal', async () => {
    mockarAuthFirebaseValido();
    const jsonCompleto = JSON.stringify(RESPOSTA_CONTRATO_MOCK);
    const metade = Math.floor(jsonCompleto.length / 2);

    const app = criarAppTesteContrato({
      models: {
        generateContent: vi.fn(),
        generateContentStream: vi.fn().mockImplementation(async () => {
          async function* gerador() {
            yield { text: jsonCompleto.slice(0, metade) };
            yield {
              text: jsonCompleto.slice(metade),
              usageMetadata: {
                promptTokenCount: 400,
                candidatesTokenCount: 800,
                totalTokenCount: 1200,
              },
            };
          }
          return gerador();
        }),
      },
    });

    const res = await request(app)
      .post('/api/ia/contrato/gerar?stream=true')
      .set('Authorization', 'Bearer token-ok')
      .send({
        respostas_entrevista: {
          objeto_entregaveis: 'Portal web responsivo',
        },
        tom: 'protetivo',
        incluir_variaveis_template: true,
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/event-stream');
    expect(res.text).toContain('event: status');
    expect(res.text).toContain('event: delta');
    expect(res.text).toContain('event: concluido');

    // Extrai payload do evento `concluido`
    const blocosEventos = res.text.trim().split('\n\n');
    const blocoConcluido = blocosEventos.find((bloco) => bloco.startsWith('event: concluido'));
    expect(blocoConcluido).toBeDefined();

    const linhaData = blocoConcluido!
      .split('\n')
      .find((linha) => linha.startsWith('data: '))!
      .replace(/^data:\s*/, '');
    const payloadConcluido = JSON.parse(linhaData);

    expect(payloadConcluido.sucesso).toBe(true);
    expect(payloadConcluido.dados.preambulo_markdown).toContain('{{cliente.nome}}');
    expect(payloadConcluido.dados.aviso_legal).toBe(AVISO_LEGAL_CONTRATO_DETERMINISTICO);
    expect(payloadConcluido.usage.tokens_total).toBe(1200);
  });

  it('POST /api/ia/contrato/refinar deve preservar cláusulas não afetadas, emitir alerta_risco e validar limite de 30000 chars', async () => {
    mockarAuthFirebaseValido();

    // Simula IA devolvendo apenas a cláusula alterada sem alerta_risco (testa preservação + salvaguarda Guardião)
    const respostaRefinoMock: RefinarContratoSaida = {
      clausulas_atualizadas: [
        {
          id: 'clausula-2',
          numero: 2,
          titulo: 'Revisões e Alterações',
          conteudo_markdown: 'O cliente terá direito a revisões ilimitadas sem custo adicional.',
          resumo_leigo: 'Permite quantas rodadas de revisão o cliente solicitar.',
          foi_alterada: true,
        },
      ],
      resumo_alteracoes: 'Cláusula 2 alterada para prever revisões ilimitadas conforme solicitado.',
      alerta_risco: null,
    };

    const app = criarAppTesteContrato({
      models: {
        generateContent: vi.fn().mockResolvedValue({
          text: JSON.stringify(respostaRefinoMock),
          usageMetadata: { totalTokenCount: 650 },
        }),
        generateContentStream: vi.fn(),
      },
    });

    const res = await request(app)
      .post('/api/ia/contrato/refinar')
      .set('Authorization', 'Bearer token-ok')
      .send({
        clausulas_atuais: RESPOSTA_CONTRATO_MOCK.clausulas,
        clausula_alvo_id: 'clausula-2',
        instrucao: 'Alterar para permitir revisões ilimitadas sem custo adicional',
      });

    expect(res.status).toBe(200);
    const clausulas = res.body.dados.clausulas_atualizadas;
    expect(clausulas).toHaveLength(3);
    expect(clausulas[0]).toMatchObject({ id: 'clausula-1', foi_alterada: false });
    expect(clausulas[1]).toMatchObject({ id: 'clausula-2', foi_alterada: true });
    expect(clausulas[2]).toMatchObject({ id: 'clausula-3', foi_alterada: false });
    expect(res.body.dados.alerta_risco).toBeTruthy();
    expect(res.body.dados.alerta_risco).toMatch(/revisões ilimitadas|scope creep/i);

    // Valida limite de 30000 caracteres em contrato_markdown
    const resExcedido = await request(app)
      .post('/api/ia/contrato/refinar')
      .set('Authorization', 'Bearer token-ok')
      .send({
        clausulas_atuais: RESPOSTA_CONTRATO_MOCK.clausulas,
        instrucao: 'Deixar mais formal',
        contrato_markdown: 'a'.repeat(30001),
      });

    expect(resExcedido.status).toBe(400);
    expect(resExcedido.body.codigo_erro).toBe('PAYLOAD_INVALIDO');
  });
});
