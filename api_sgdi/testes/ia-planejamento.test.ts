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
import {
  criarServicoIaPlanejamento,
  posProcessarPlanejamento,
} from '../src/servicos/ia-planejamento.servico.js';
import type {
  PlanejarProjetoEntrada,
  PlanejarProjetoSaida,
} from '../src/esquemas/ia.esquemas.js';

const PAYLOAD_PLANEJAMENTO_VALIDO: PlanejarProjetoEntrada = {
  projeto: {
    id: 'proj-fms-01',
    titulo: 'Landing Page e Portal do Cliente',
    descricao:
      'Desenvolvimento de landing page institucional e área autenticada para acompanhamento de entregas de clientes.',
    tipo_cobranca: 'fixo',
    valor_total: 6000,
    valor_hora_meta: 150,
    data_inicio: '2026-06-01',
    data_entrega: '2026-06-20',
    horas_disponiveis_dia: 6,
  },
  cliente: {
    nome: 'Carla Mendes',
    empresa: 'Mendes Studio Ltda',
  },
  colunas_disponiveis: ['todo', 'in-progress', 'done'],
};

const SAIDA_PLANEJAMENTO_MOCK: PlanejarProjetoSaida = {
  resumo_executivo: 'Plano dividido em descoberta, implementação e entrega assistida.',
  horas_totais_estimadas: 999, // propositalmente errado para validar recálculo determinístico
  viabilidade_prazo: {
    status: 'confortavel',
    justificativa: 'A carga estimada de 14h cabe confortavelmente na janela informada.',
  },
  fases: [
    {
      ordem: 2,
      nome: 'Implementação & QA',
      objetivo: 'Construir telas principais e validar critérios de aceite',
      data_marco_sugerida: '2026-07-15', // fora do limite superior (2026-06-20)
      tarefas: [
        {
          titulo: 'Implementar área autenticada do cliente',
          descricao: 'Criar tela de acompanhamento de entregas com filtros.',
          prioridade: 'high',
          complexidade: 'high',
          horas_estimadas: 8,
          data_vencimento: '2026-07-10', // fora do limite superior
          coluna_inicial: 'coluna-inexistente', // deve cair para 'todo'
          checklist_titulo: 'Critérios de Entrega',
          subtarefas: ['Autenticação funcionando', 'Listagem responsiva'],
        },
      ],
    },
    {
      ordem: 1,
      nome: 'Descoberta & Arquitetura',
      objetivo: 'Definir fluxos, wireframe e contrato de dados',
      data_marco_sugerida: '2026-05-10', // fora do limite inferior (2026-06-01)
      tarefas: [
        {
          titulo: 'Mapear requisitos e arquitetura inicial',
          descricao: 'Documentar rotas, componentes e integrações.',
          prioridade: 'medium',
          complexidade: 'medium',
          horas_estimadas: 4,
          data_vencimento: '2026-05-15', // fora do limite inferior
          coluna_inicial: 'todo',
          checklist_titulo: 'Critérios de Entrega',
          subtarefas: ['Wireframe aprovado', 'Modelo de dados revisado'],
        },
        {
          titulo: 'Configurar ambiente e design system',
          descricao: 'Preparar tema base e componentes reutilizáveis.',
          prioridade: 'low',
          complexidade: 'low',
          horas_estimadas: 2,
          data_vencimento: '2026-06-05',
          coluna_inicial: 'todo',
          checklist_titulo: 'Critérios de Entrega',
          subtarefas: ['Tokens configurados'],
        },
      ],
    },
  ],
  riscos_e_premissas: ['Atraso no envio da identidade visual pode impactar o cronograma.'],
};

function mockarAuthFirebaseValido(uid = 'uid-freela-01') {
  vi.spyOn(firebaseServico, 'obterAuthAdmin').mockReturnValue({
    verifyIdToken: vi.fn().mockResolvedValue({
      uid,
      email: 'freela@sgdi.dev',
    }),
  } as unknown as ReturnType<typeof firebaseServico.obterAuthAdmin>);
}

function criarAppTestePlanejamento(
  clienteMock: ClienteGeminiInjetavel,
  opcoes?: { maximoRateLimit?: number; atrasosRetryMs?: number[]; timeoutMs?: number }
) {
  const servicoGemini = criarServicoGemini(clienteMock, {
    atrasosRetryMs: opcoes?.atrasosRetryMs ?? [0, 0],
    timeoutMs: opcoes?.timeoutMs ?? 5000,
  });
  const planejamentoServico = criarServicoIaPlanejamento(servicoGemini);

  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api', formatadorJson);
  app.use(
    '/api/ia',
    criarIaRotas({
      planejamentoServico,
      rateLimitGeracao: criarRateLimiterIa({
        janelaMs: 60000,
        maximo: opcoes?.maximoRateLimit ?? 20,
        tipo: 'geracao',
      }),
    })
  );
  return app;
}

describe('🤖 Etapa 2 — IA Planejamento de Projeto (/api/ia/planejar-projeto)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Deve retornar 401 NAO_AUTORIZADO quando chamado sem JWT Firebase no app principal', async () => {
    const appPrincipal = criarApp();

    const res = await request(appPrincipal)
      .post('/api/ia/planejar-projeto')
      .send(PAYLOAD_PLANEJAMENTO_VALIDO);

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      sucesso: false,
      codigo_erro: 'NAO_AUTORIZADO',
      codigo_status: 401,
    });
  });

  it('Deve retornar 400 PAYLOAD_INVALIDO quando payload for inválido ou descricao exceder 8000 chars', async () => {
    mockarAuthFirebaseValido();
    const clienteMock: ClienteGeminiInjetavel = {
      models: {
        generateContent: vi.fn(),
        generateContentStream: vi.fn(),
      },
    };
    const app = criarAppTestePlanejamento(clienteMock);

    const resCurto = await request(app)
      .post('/api/ia/planejar-projeto')
      .set('Authorization', 'Bearer token-ok')
      .send({
        projeto: { titulo: 'A', descricao: 'curta' },
      });

    expect(resCurto.status).toBe(400);
    expect(resCurto.body.codigo_erro).toBe('PAYLOAD_INVALIDO');
    expect(clienteMock.models.generateContent).not.toHaveBeenCalled();

    const resLongo = await request(app)
      .post('/api/ia/planejar-projeto')
      .set('Authorization', 'Bearer token-ok')
      .send({
        ...PAYLOAD_PLANEJAMENTO_VALIDO,
        projeto: {
          ...PAYLOAD_PLANEJAMENTO_VALIDO.projeto,
          descricao: 'x'.repeat(8001),
        },
      });

    expect(resLongo.status).toBe(400);
    expect(resLongo.body.codigo_erro).toBe('PAYLOAD_INVALIDO');
  });

  it('Deve retornar 200 com mock Gemini, aplicar pós-processador determinístico e registrar telemetria sem PII', async () => {
    mockarAuthFirebaseValido('uid-freela-telemetria');
    const addLogMock = vi.fn().mockResolvedValue({ id: 'log-ia-01' });
    vi.spyOn(firebaseServico, 'obterFirestoreAdmin').mockReturnValue({
      collection: vi.fn(() => ({ add: addLogMock })),
    } as unknown as ReturnType<typeof firebaseServico.obterFirestoreAdmin>);

    const generateContentMock = vi.fn().mockResolvedValue({
      text: JSON.stringify(SAIDA_PLANEJAMENTO_MOCK),
      usageMetadata: {
        promptTokenCount: 450,
        candidatesTokenCount: 620,
        totalTokenCount: 1070,
      },
    });

    const app = criarAppTestePlanejamento({
      models: {
        generateContent: generateContentMock,
        generateContentStream: vi.fn(),
      },
    });

    const res = await request(app)
      .post('/api/ia/planejar-projeto')
      .set('Authorization', 'Bearer token-ok')
      .send(PAYLOAD_PLANEJAMENTO_VALIDO);

    expect(res.status).toBe(200);
    expect(res.body.sucesso).toBe(true);

    // Verifica delimitadores anti-injection no prompt enviado ao Gemini
    const chamada = generateContentMock.mock.calls[0][0] as { contents: string };
    expect(chamada.contents).toContain('<dados_projeto_usuario>');
    expect(chamada.contents).toContain('</dados_projeto_usuario>');

    // Verifica pós-processamento determinístico: soma exata (4 + 2 + 8 = 14) e clamp de datas
    const dados = res.body.dados as PlanejarProjetoSaida;
    expect(dados.horas_totais_estimadas).toBe(14);
    expect(dados.fases[0].ordem).toBe(1);
    expect(dados.fases[0].data_marco_sugerida).toBe('2026-06-01');
    expect(dados.fases[0].tarefas[0].data_vencimento).toBe('2026-06-01');
    expect(dados.fases[1].ordem).toBe(2);
    expect(dados.fases[1].data_marco_sugerida).toBe('2026-06-20');
    expect(dados.fases[1].tarefas[0].data_vencimento).toBe('2026-06-20');
    expect(dados.fases[1].tarefas[0].coluna_inicial).toBe('todo');

    // Verifica telemetria sem PII em logs_auditoria
    expect(addLogMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id_usuario: 'uid-freela-telemetria',
        entidade: 'IA',
        acao: 'IA_PLANEJAMENTO',
        detalhes: expect.objectContaining({
          endpoint: '/api/ia/planejar-projeto',
          tokens_total: 1070,
          sucesso: true,
        }),
      })
    );
    const logGravado = JSON.stringify(addLogMock.mock.calls[0][0]);
    expect(logGravado).not.toContain('Carla Mendes');
  });

  it('Deve garantir ordem cronológica das fases no pós-processador determinístico', () => {
    const processado = posProcessarPlanejamento(
      {
        ...SAIDA_PLANEJAMENTO_MOCK,
        fases: [
          {
            ...SAIDA_PLANEJAMENTO_MOCK.fases[1],
            ordem: 1,
            data_marco_sugerida: '2026-06-15',
          },
          {
            ...SAIDA_PLANEJAMENTO_MOCK.fases[0],
            ordem: 2,
            data_marco_sugerida: '2026-06-05', // anterior à fase 1
          },
        ],
      },
      PAYLOAD_PLANEJAMENTO_VALIDO
    );

    expect(processado.fases[0].data_marco_sugerida).toBe('2026-06-15');
    expect(processado.fases[1].data_marco_sugerida).toBe('2026-06-15');
    expect(processado.horas_totais_estimadas).toBe(14);
  });

  it('Deve realizar retry automático em erro 503 transitório e concluir com 200', async () => {
    mockarAuthFirebaseValido();
    const erro503 = Object.assign(new Error('Service Unavailable'), { status: 503 });

    const generateContentMock = vi
      .fn()
      .mockRejectedValueOnce(erro503)
      .mockResolvedValueOnce({
        text: JSON.stringify(SAIDA_PLANEJAMENTO_MOCK),
        usageMetadata: { totalTokenCount: 500 },
      });

    const app = criarAppTestePlanejamento({
      models: {
        generateContent: generateContentMock,
        generateContentStream: vi.fn(),
      },
    });

    const res = await request(app)
      .post('/api/ia/planejar-projeto')
      .set('Authorization', 'Bearer token-ok')
      .send(PAYLOAD_PLANEJAMENTO_VALIDO);

    expect(res.status).toBe(200);
    expect(generateContentMock).toHaveBeenCalledTimes(2);
    expect(res.body.dados.horas_totais_estimadas).toBe(14);
  });

  it('Deve retornar 422 IA_SCHEMA_INVALIDO quando a resposta da IA não aderir ao schema', async () => {
    mockarAuthFirebaseValido();
    const app = criarAppTestePlanejamento({
      models: {
        generateContent: vi.fn().mockResolvedValue({
          text: JSON.stringify({ resumo_executivo: 'Incompleto sem fases' }),
        }),
        generateContentStream: vi.fn(),
      },
    });

    const res = await request(app)
      .post('/api/ia/planejar-projeto')
      .set('Authorization', 'Bearer token-ok')
      .send(PAYLOAD_PLANEJAMENTO_VALIDO);

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({
      sucesso: false,
      codigo_erro: 'IA_SCHEMA_INVALIDO',
      codigo_status: 422,
    });
  });

  it('Deve retornar 422 IA_RESPOSTA_BLOQUEADA quando Gemini sinalizar finishReason SAFETY', async () => {
    mockarAuthFirebaseValido();
    const app = criarAppTestePlanejamento({
      models: {
        generateContent: vi.fn().mockResolvedValue({
          candidates: [{ finishReason: 'SAFETY' }],
        }),
        generateContentStream: vi.fn(),
      },
    });

    const res = await request(app)
      .post('/api/ia/planejar-projeto')
      .set('Authorization', 'Bearer token-ok')
      .send(PAYLOAD_PLANEJAMENTO_VALIDO);

    expect(res.status).toBe(422);
    expect(res.body.codigo_erro).toBe('IA_RESPOSTA_BLOQUEADA');
  });

  it('Deve retornar 504 GEMINI_TIMEOUT quando ocorrer timeout na chamada ao Gemini', async () => {
    mockarAuthFirebaseValido();
    const erroTimeout = new DOMException('The operation was aborted due to timeout', 'TimeoutError');

    const app = criarAppTestePlanejamento({
      models: {
        generateContent: vi.fn().mockRejectedValue(erroTimeout),
        generateContentStream: vi.fn(),
      },
    });

    const res = await request(app)
      .post('/api/ia/planejar-projeto')
      .set('Authorization', 'Bearer token-ok')
      .send(PAYLOAD_PLANEJAMENTO_VALIDO);

    expect(res.status).toBe(504);
    expect(res.body).toMatchObject({
      sucesso: false,
      codigo_erro: 'GEMINI_TIMEOUT',
      codigo_status: 504,
    });
  });

  it('Deve retornar 429 LIMITE_REQUISICOES_EXCEDIDO com header Retry-After ao estourar rate limit', async () => {
    mockarAuthFirebaseValido('uid-rate-limit-teste');
    const app = criarAppTestePlanejamento(
      {
        models: {
          generateContent: vi.fn().mockResolvedValue({
            text: JSON.stringify(SAIDA_PLANEJAMENTO_MOCK),
          }),
          generateContentStream: vi.fn(),
        },
      },
      { maximoRateLimit: 2 }
    );

    const req1 = await request(app)
      .post('/api/ia/planejar-projeto')
      .set('Authorization', 'Bearer token-ok')
      .send(PAYLOAD_PLANEJAMENTO_VALIDO);
    expect(req1.status).toBe(200);

    const req2 = await request(app)
      .post('/api/ia/planejar-projeto')
      .set('Authorization', 'Bearer token-ok')
      .send(PAYLOAD_PLANEJAMENTO_VALIDO);
    expect(req2.status).toBe(200);

    const req3 = await request(app)
      .post('/api/ia/planejar-projeto')
      .set('Authorization', 'Bearer token-ok')
      .send(PAYLOAD_PLANEJAMENTO_VALIDO);

    expect(req3.status).toBe(429);
    expect(req3.headers['retry-after']).toBeDefined();
    expect(Number(req3.headers['retry-after'])).toBeGreaterThan(0);
    expect(req3.body).toMatchObject({
      sucesso: false,
      codigo_erro: 'LIMITE_REQUISICOES_EXCEDIDO',
      codigo_status: 429,
    });
  });
});
