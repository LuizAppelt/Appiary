import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import crypto from 'node:crypto';
import express from 'express';
import request from 'supertest';
import * as firebaseServico from '../src/servicos/firebase.servico.js';
import { formatadorJson } from '../src/middlewares/formatador-json.js';
import { criarGithubRotas } from '../src/rotas/github.rotas.js';
import {
  criarArmazenamentoMemoria,
  criarServicoGithub,
  converterChecklistsParaMarkdown,
  type ArmazenamentoMemoriaGithub,
} from '../src/servicos/github.servico.js';
import { criptografarSegredo } from '../src/servicos/criptografia.servico.js';

const CHAVE_MESTRA_TESTE = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const UID_TESTE = 'uid-freelancer-01';

function criarRespostaJson(
  body: unknown,
  status = 200,
  headersExtra: Record<string, string> = {}
): Response {
  const headers = new Headers({
    'content-type': 'application/json',
    'x-ratelimit-limit': '5000',
    'x-ratelimit-remaining': '4990',
    'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 3600),
    ...headersExtra,
  });
  return new Response(status === 304 ? null : JSON.stringify(body), { status, headers });
}

function criarAppTeste(fetchFn: typeof fetch, memoria: ArmazenamentoMemoriaGithub) {
  const app = express();
  app.use(
    express.json({
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    })
  );
  app.use('/api', formatadorJson);
  const servico = criarServicoGithub({
    fetchFn,
    chaveMestraHex: CHAVE_MESTRA_TESTE,
    memoria,
  });
  app.use('/api/integracoes', criarGithubRotas(servico));
  return { app, servico };
}

function assinarWebhook(payloadStr: string, segredo: string): string {
  return `sha256=${crypto.createHmac('sha256', segredo).update(payloadStr).digest('hex')}`;
}

describe('Integração GitHub — Etapa 3 (github.servico + rotas + webhooks)', () => {
  let memoria: ArmazenamentoMemoriaGithub;

  beforeEach(() => {
    memoria = criarArmazenamentoMemoria();
    vi.spyOn(firebaseServico, 'obterFirestore').mockReturnValue(null);
    vi.spyOn(firebaseServico, 'obterAuthAdmin').mockReturnValue({
      verifyIdToken: vi.fn().mockResolvedValue({
        uid: UID_TESTE,
        email: 'freela@appiary.dev',
      }),
    } as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('bloqueia endpoints protegidos sem JWT (401) e retorna status seguro com JWT', async () => {
    const fetchMock = vi.fn();
    const { app } = criarAppTeste(fetchMock as unknown as typeof fetch, memoria);

    const semAuth = await request(app).get('/api/integracoes/status');
    expect(semAuth.status).toBe(401);

    const comAuth = await request(app)
      .get('/api/integracoes/status')
      .set('Authorization', 'Bearer token-firebase-valido');
    expect(comAuth.status).toBe(200);
    expect(comAuth.body.dados.github.conectado).toBe(false);
    expect(comAuth.body.dados.gmail.conectado).toBe(false);
    expect(JSON.stringify(comAuth.body)).not.toContain('token_enc');
  });

  it('POST /conectar valida PAT válido (200) e rejeita PAT inválido (401)', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const auth = new Headers(init?.headers).get('Authorization');
      expect(new Headers(init?.headers).get('X-GitHub-Api-Version')).toBe('2022-11-28');
      if (String(url).endsWith('/user') && auth === 'Bearer ghp_valido') {
        return criarRespostaJson({ login: 'octocat-freela' }, 200);
      }
      return criarRespostaJson({ message: 'Bad credentials' }, 401);
    });

    const { app } = criarAppTeste(fetchMock as unknown as typeof fetch, memoria);

    const invalido = await request(app)
      .post('/api/integracoes/github/conectar')
      .set('Authorization', 'Bearer token-firebase-valido')
      .send({ token: 'ghp_invalido' });
    expect(invalido.status).toBe(401);

    const valido = await request(app)
      .post('/api/integracoes/github/conectar')
      .set('Authorization', 'Bearer token-firebase-valido')
      .send({ token: 'ghp_valido', tipo: 'pat' });
    expect(valido.status).toBe(200);
    expect(valido.body.dados.conectado).toBe(true);
    expect(valido.body.dados.conta_externa).toBe('octocat-freela');

    const status = await request(app)
      .get('/api/integracoes/status')
      .set('Authorization', 'Bearer token-firebase-valido');
    expect(status.body.dados.github.conectado).toBe(true);
    expect(status.body.dados.github.conta_externa).toBe('octocat-freela');
  });

  it('sincroniza Issues descartando PRs em /issues, mapeia colunas/prioridade/milestone, preserva origem local e trata 304 Not Modified', async () => {
    const etagEsperado = '"etag-issues-v1"';
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const urlStr = String(url);
      const headers = new Headers(init?.headers);

      if (urlStr.endsWith('/user')) {
        return criarRespostaJson({ login: 'dev-freela' });
      }
      if (urlStr.endsWith('/repos/dev-freela/app-cliente')) {
        return criarRespostaJson({ default_branch: 'main' });
      }
      if (urlStr.includes('/issues?')) {
        if (headers.get('If-None-Match') === etagEsperado) {
          return criarRespostaJson(null, 304, { etag: etagEsperado });
        }
        return criarRespostaJson(
          [
            {
              number: 10,
              title: 'Corrigir autenticação OAuth',
              body: 'Detalhes da correção',
              state: 'open',
              html_url: 'https://github.com/dev-freela/app-cliente/issues/10',
              labels: [{ name: 'bug' }, { name: 'in-progress' }],
              milestone: { title: 'Sprint 1', due_on: '2026-07-01T00:00:00Z' },
              updated_at: '2026-06-10T10:00:00Z',
            },
            {
              number: 11,
              title: 'PR que veio no endpoint issues e deve ser descartado',
              state: 'open',
              html_url: 'https://github.com/dev-freela/app-cliente/pull/11',
              pull_request: { url: 'https://api.github.com/repos/dev-freela/app-cliente/pulls/11' },
            },
            {
              number: 12,
              title: 'Criar página de faturas',
              body: 'Implementação concluída',
              state: 'closed',
              html_url: 'https://github.com/dev-freela/app-cliente/issues/12',
              labels: [{ name: 'priority:low' }],
              updated_at: '2026-06-10T11:00:00Z',
            },
            {
              number: 13,
              title: 'Tarefa vinculada a PR aberto',
              body: 'Deve ir para in-progress via PR',
              state: 'open',
              html_url: 'https://github.com/dev-freela/app-cliente/issues/13',
              labels: [],
              updated_at: '2026-06-10T12:00:00Z',
            },
          ],
          200,
          { etag: etagEsperado }
        );
      }
      if (urlStr.includes('/pulls?')) {
        return criarRespostaJson([
          {
            number: 55,
            title: 'feat: implementa tarefa',
            body: 'Fixes #13',
            state: 'open',
            merged_at: null,
            html_url: 'https://github.com/dev-freela/app-cliente/pull/55',
            user: { login: 'dev-freela' },
            updated_at: '2026-06-10T12:00:00Z',
          },
        ]);
      }
      if (urlStr.includes('/commits?')) {
        return criarRespostaJson([
          {
            sha: 'abc1234',
            html_url: 'https://github.com/dev-freela/app-cliente/commit/abc1234',
            commit: {
              message: 'feat: inicial\n\ndetalhes',
              author: { name: 'Dev', date: '2026-06-10T09:00:00Z' },
            },
            author: { login: 'dev-freela' },
          },
        ]);
      }
      return criarRespostaJson({}, 404);
    });

    const { app } = criarAppTeste(fetchMock as unknown as typeof fetch, memoria);

    // Pré-cadastra cartão existente com origem 'ia' para validar preservação de origem
    memoria.cartoes.set('card-ia-10', {
      id: 'card-ia-10',
      id_usuario: UID_TESTE,
      id_projeto: 'proj-1',
      titulo: 'Corrigir autenticação OAuth',
      descricao: 'Detalhes da correção',
      coluna: 'todo',
      prioridade: 'medium',
      origem: 'ia',
      github_issue_number: 10,
      github_synced_at: '2026-06-09T00:00:00Z',
      criado_em: '2026-06-01T00:00:00Z',
      atualizado_em: '2026-06-09T00:00:00Z',
    });

    await request(app)
      .post('/api/integracoes/github/conectar')
      .set('Authorization', 'Bearer token-firebase-valido')
      .send({ token: 'ghp_ok' });

    await request(app)
      .put('/api/integracoes/github/projetos/proj-1/vincular')
      .set('Authorization', 'Bearer token-firebase-valido')
      .send({ owner: 'dev-freela', repo: 'app-cliente' });

    const sync1 = await request(app)
      .post('/api/integracoes/github/projetos/proj-1/sincronizar')
      .set('Authorization', 'Bearer token-firebase-valido')
      .send({});

    expect(sync1.status).toBe(200);
    expect(sync1.body.dados.criadas).toBe(2); // #12 e #13 (#11 PR foi descartado, #10 atualizado)
    expect(sync1.body.dados.atualizadas).toBe(1);
    expect(sync1.body.dados.movidas).toBe(1);

    const card10 = memoria.cartoes.get('card-ia-10')!;
    expect(card10.origem).toBe('ia');
    expect(card10.coluna).toBe('in-progress');
    expect(card10.prioridade).toBe('high');
    expect(card10.github_milestone).toBe('Sprint 1');
    expect(card10.data_vencimento).toBe('2026-07-01T00:00:00Z');

    const card12 = memoria.cartoes.get('gh-proj-1-12')!;
    expect(card12.coluna).toBe('done');
    expect(card12.prioridade).toBe('low');

    const card13 = memoria.cartoes.get('gh-proj-1-13')!;
    expect(card13.coluna).toBe('in-progress');
    expect(card13.github_pr_number).toBe(55);

    // Segunda sincronização envia If-None-Match e recebe 304 Not Modified
    const sync304 = await request(app)
      .post('/api/integracoes/github/projetos/proj-1/sincronizar')
      .set('Authorization', 'Bearer token-firebase-valido')
      .send({});
    expect(sync304.status).toBe(200);
    expect(sync304.body.dados.nao_modificado).toBe(true);

    // Progresso consolidado
    const progresso = await request(app)
      .get('/api/integracoes/github/projetos/proj-1/progresso')
      .set('Authorization', 'Bearer token-firebase-valido');
    expect(progresso.status).toBe(200);
    expect(progresso.body.dados.total_issues).toBe(3);
    expect(progresso.body.dados.concluidas).toBe(1);
    expect(progresso.body.dados.em_andamento).toBe(2);
    expect(progresso.body.dados.ultimos_commits).toHaveLength(1);
  });

  it('retorna 429 com reset_em quando X-RateLimit-Remaining < 50', async () => {
    const resetEpoch = Math.floor(Date.now() / 1000) + 1800;
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const urlStr = String(url);
      if (urlStr.endsWith('/user')) return criarRespostaJson({ login: 'dev' });
      if (urlStr.endsWith('/repos/dev/repo')) return criarRespostaJson({ default_branch: 'main' });
      if (urlStr.includes('/issues?')) {
        return criarRespostaJson([], 200, {
          'x-ratelimit-remaining': '12',
          'x-ratelimit-reset': String(resetEpoch),
        });
      }
      return criarRespostaJson([]);
    });

    const { app } = criarAppTeste(fetchMock as unknown as typeof fetch, memoria);

    await request(app)
      .post('/api/integracoes/github/conectar')
      .set('Authorization', 'Bearer token-firebase-valido')
      .send({ token: 'ghp_ok' });

    await request(app)
      .put('/api/integracoes/github/projetos/proj-rl/vincular')
      .set('Authorization', 'Bearer token-firebase-valido')
      .send({ owner: 'dev', repo: 'repo' });

    const resp = await request(app)
      .post('/api/integracoes/github/projetos/proj-rl/sincronizar')
      .set('Authorization', 'Bearer token-firebase-valido')
      .send({});

    expect(resp.status).toBe(429);
    expect(resp.body.codigo_erro).toBe('GITHUB_RATE_LIMIT');
    expect(resp.body.reset_em).toBe(new Date(resetEpoch * 1000).toISOString());
  });

  it('converte checklists em Markdown Task Lists e publica cartão como Issue', async () => {
    let bodyEnviado: { title?: string; body?: string } | null = null;
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.endsWith('/user')) return criarRespostaJson({ login: 'dev' });
      if (urlStr.endsWith('/repos/dev/repo')) return criarRespostaJson({ default_branch: 'main' });
      if (urlStr.endsWith('/repos/dev/repo/issues') && init?.method === 'POST') {
        bodyEnviado = JSON.parse(String(init.body));
        return criarRespostaJson(
          { number: 42, html_url: 'https://github.com/dev/repo/issues/42', state: 'open' },
          201
        );
      }
      return criarRespostaJson({});
    });

    const { app } = criarAppTeste(fetchMock as unknown as typeof fetch, memoria);

    memoria.cartoes.set('card-1', {
      id: 'card-1',
      id_usuario: UID_TESTE,
      id_projeto: 'proj-pub',
      titulo: 'Implementar checkout PIX',
      descricao: 'Gerar QR Code dinâmico',
      coluna: 'todo',
      prioridade: 'high',
      origem: 'ia',
      criado_em: '2026-06-01T00:00:00Z',
      atualizado_em: '2026-06-01T00:00:00Z',
    });
    memoria.checklists.set('card-1', [
      {
        id: 'cl-1',
        id_cartao: 'card-1',
        titulo: 'Critérios de Aceite',
        itens: [
          { titulo: 'Gerar payload EMV', concluido: true },
          { titulo: 'Validar webhook de confirmação', concluido: false },
        ],
      },
    ]);

    const md = converterChecklistsParaMarkdown(
      'Gerar QR Code dinâmico',
      memoria.checklists.get('card-1')!,
      'card-1'
    );
    expect(md).toContain('- [x] Gerar payload EMV');
    expect(md).toContain('- [ ] Validar webhook de confirmação');
    expect(md).toContain('<!-- sgdi-card-id: card-1 -->');

    await request(app)
      .post('/api/integracoes/github/conectar')
      .set('Authorization', 'Bearer token-firebase-valido')
      .send({ token: 'ghp_ok' });

    await request(app)
      .put('/api/integracoes/github/projetos/proj-pub/vincular')
      .set('Authorization', 'Bearer token-firebase-valido')
      .send({ owner: 'dev', repo: 'repo' });

    const resp = await request(app)
      .post('/api/integracoes/github/projetos/proj-pub/cartoes/card-1/publicar-issue')
      .set('Authorization', 'Bearer token-firebase-valido');

    expect(resp.status).toBe(201);
    expect(resp.body.dados.github_issue_number).toBe(42);
    expect(bodyEnviado?.body).toContain('- [x] Gerar payload EMV');
    expect(bodyEnviado?.body).toContain('- [ ] Validar webhook de confirmação');
    expect(bodyEnviado?.body).toContain('<!-- sgdi-card-id: card-1 -->');
  });

  it('webhook rejeita HMAC inválido (401), processa push com Closes #12 e ignora X-GitHub-Delivery duplicado', async () => {
    const segredoWebhook = 'segredo_webhook_super_forte_123';
    const { app } = criarAppTeste(vi.fn() as unknown as typeof fetch, memoria);

    memoria.projetoIntegracaoGithub.set('proj-wh', {
      id_projeto: 'proj-wh',
      id_usuario: UID_TESTE,
      owner: 'dev',
      repo: 'repo',
      branch_padrao: 'main',
      webhook_id: 99,
      webhook_secret_enc: criptografarSegredo(
        segredoWebhook,
        UID_TESTE,
        'github_webhook:proj-wh',
        CHAVE_MESTRA_TESTE
      ),
      sincronizar_status_reverso: false,
      atualizado_em: '2026-06-01T00:00:00Z',
    });

    memoria.cartoes.set('card-12', {
      id: 'card-12',
      id_usuario: UID_TESTE,
      id_projeto: 'proj-wh',
      titulo: 'Issue 12',
      descricao: '',
      coluna: 'in-progress',
      prioridade: 'medium',
      origem: 'github',
      github_issue_number: 12,
      criado_em: '2026-06-01T00:00:00Z',
      atualizado_em: '2026-06-01T00:00:00Z',
    });

    const payloadPush = {
      ref: 'refs/heads/main',
      commits: [
        {
          id: 'deadbeef',
          message: 'feat: finaliza entrega\n\nCloses #12',
          timestamp: '2026-06-12T10:00:00Z',
          url: 'https://github.com/dev/repo/commit/deadbeef',
          author: { username: 'dev' },
        },
      ],
    };
    const payloadStr = JSON.stringify(payloadPush);

    // 1. Assinatura inválida -> 401
    const invalido = await request(app)
      .post('/api/integracoes/github/webhook/proj-wh')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'push')
      .set('X-GitHub-Delivery', 'deliv-001')
      .set('X-Hub-Signature-256', 'sha256=assinatura_invalida')
      .send(payloadStr);
    expect(invalido.status).toBe(401);

    // 2. Assinatura válida -> processa push e move cartão #12 para done + auditoria SYNC_GITHUB
    const assinaturaValida = assinarWebhook(payloadStr, segredoWebhook);
    const valido = await request(app)
      .post('/api/integracoes/github/webhook/proj-wh')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'push')
      .set('X-GitHub-Delivery', 'deliv-001')
      .set('X-Hub-Signature-256', assinaturaValida)
      .send(payloadStr);
    expect(valido.status).toBe(200);
    expect(memoria.cartoes.get('card-12')?.coluna).toBe('done');
    expect(memoria.logsAuditoria.some((l) => l.acao === 'SYNC_GITHUB')).toBe(true);

    // 3. Mesmo X-GitHub-Delivery -> idempotente (200 { sucesso: true, duplicado: true })
    const duplicado = await request(app)
      .post('/api/integracoes/github/webhook/proj-wh')
      .set('Content-Type', 'application/json')
      .set('X-GitHub-Event', 'push')
      .set('X-GitHub-Delivery', 'deliv-001')
      .set('X-Hub-Signature-256', assinaturaValida)
      .send(payloadStr);
    expect(duplicado.status).toBe(200);
    expect(duplicado.body).toEqual({ sucesso: true, duplicado: true });
  });
});
