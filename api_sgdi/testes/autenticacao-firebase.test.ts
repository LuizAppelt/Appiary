import { describe, it, expect, vi, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import * as firebaseServico from '../src/servicos/firebase.servico.js';
import { autenticarJwtFirebase } from '../src/middlewares/autenticacao.js';
import { criarApp } from '../src/app.js';
import { config } from '../src/config/env.js';
import { demandasServico } from '../src/servicos/demandas.servico.js';
import { usuariosServico } from '../src/servicos/usuarios.servico.js';

function criarAppComRotaProtegidaJwt() {
  const appTeste = express();
  appTeste.use(
    express.json({
      limit: '5mb',
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    })
  );

  appTeste.get('/api/privada', autenticarJwtFirebase, (req, res) => {
    res.status(200).json({
      sucesso: true,
      usuarioId: req.usuarioId,
      usuarioEmail: req.usuarioEmail ?? null,
    });
  });

  appTeste.post('/api/webhook-teste', (req, res) => {
    res.status(200).json({
      sucesso: true,
      possuiRawBody: Buffer.isBuffer(req.rawBody),
      rawBodyTexto: req.rawBody?.toString('utf8') ?? '',
    });
  });

  return appTeste;
}

describe('🔐 Middleware autenticarJwtFirebase & Hardening Express', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Deve retornar 401 com codigo_erro NAO_AUTORIZADO quando o header Authorization estiver ausente', async () => {
    const appTeste = criarAppComRotaProtegidaJwt();

    const res = await request(appTeste).get('/api/privada');

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      sucesso: false,
      erro: 'Não autorizado',
      codigo_erro: 'NAO_AUTORIZADO',
      codigo_status: 401,
    });
    expect(typeof res.body.mensagem).toBe('string');
  });

  it('Deve retornar 401 quando o header Authorization não usar formato Bearer ou token vazio', async () => {
    const appTeste = criarAppComRotaProtegidaJwt();

    const resSemBearer = await request(appTeste)
      .get('/api/privada')
      .set('Authorization', 'Basic dXNlcjpwYXNz');

    expect(resSemBearer.status).toBe(401);
    expect(resSemBearer.body.codigo_erro).toBe('NAO_AUTORIZADO');

    const resTokenVazio = await request(appTeste)
      .get('/api/privada')
      .set('Authorization', 'Bearer    ');

    expect(resTokenVazio.status).toBe(401);
    expect(resTokenVazio.body.codigo_erro).toBe('NAO_AUTORIZADO');
  });

  it('Deve retornar 401 com envelope padrão quando Firebase Auth Admin não estiver configurado', async () => {
    vi.spyOn(firebaseServico, 'obterAuthAdmin').mockReturnValue(null);
    const appTeste = criarAppComRotaProtegidaJwt();

    const res = await request(appTeste)
      .get('/api/privada')
      .set('Authorization', 'Bearer token-qualquer');

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      sucesso: false,
      erro: 'Não autorizado',
      codigo_erro: 'NAO_AUTORIZADO',
      codigo_status: 401,
    });
  });

  it('Deve retornar 401 quando verifyIdToken rejeitar um token inválido ou expirado', async () => {
    const verifyIdTokenMock = vi.fn().mockRejectedValue(new Error('auth/id-token-expired'));
    vi.spyOn(firebaseServico, 'obterAuthAdmin').mockReturnValue({
      verifyIdToken: verifyIdTokenMock,
    } as unknown as ReturnType<typeof firebaseServico.obterAuthAdmin>);

    const appTeste = criarAppComRotaProtegidaJwt();

    const res = await request(appTeste)
      .get('/api/privada')
      .set('Authorization', 'Bearer token-invalido-123');

    expect(verifyIdTokenMock).toHaveBeenCalledWith('token-invalido-123');
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      sucesso: false,
      erro: 'Não autorizado',
      codigo_erro: 'NAO_AUTORIZADO',
      codigo_status: 401,
    });
  });

  it('Deve autenticar e injetar req.usuarioId e req.usuarioEmail quando verifyIdToken validar o token', async () => {
    const verifyIdTokenMock = vi.fn().mockResolvedValue({
      uid: 'uid-firebase-abc-123',
      email: 'freela@sgdi.dev',
    });
    vi.spyOn(firebaseServico, 'obterAuthAdmin').mockReturnValue({
      verifyIdToken: verifyIdTokenMock,
    } as unknown as ReturnType<typeof firebaseServico.obterAuthAdmin>);

    const appTeste = criarAppComRotaProtegidaJwt();

    const res = await request(appTeste)
      .get('/api/privada')
      .set('Authorization', 'Bearer token-valido-xyz');

    expect(verifyIdTokenMock).toHaveBeenCalledWith('token-valido-xyz');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      sucesso: true,
      usuarioId: 'uid-firebase-abc-123',
      usuarioEmail: 'freela@sgdi.dev',
    });
  });

  it('Deve permitir CORS para origens na allowlist e bloquear origens não autorizadas no app principal', async () => {
    const appPrincipal = criarApp();

    const resPermitida = await request(appPrincipal)
      .get('/api/status')
      .set('Origin', 'http://localhost:8080');

    expect(resPermitida.status).toBe(200);
    expect(resPermitida.headers['access-control-allow-origin']).toBe('http://localhost:8080');

    const resBloqueada = await request(appPrincipal)
      .get('/api/status')
      .set('Origin', 'https://origem-nao-autorizada.exemplo');

    expect(resBloqueada.status).toBe(200);
    expect(resBloqueada.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('Deve preservar req.rawBody ao receber payloads JSON', async () => {
    const appTeste = criarAppComRotaProtegidaJwt();
    const payload = JSON.stringify({ evento: 'issues', acao: 'opened' });

    const res = await request(appTeste)
      .post('/api/webhook-teste')
      .set('Content-Type', 'application/json')
      .send(payload);

    expect(res.status).toBe(200);
    expect(res.body.possuiRawBody).toBe(true);
    expect(res.body.rawBodyTexto).toBe(payload);
  });

  it('Deve manter fallback seguro (null/false) quando Firebase Admin não está configurado', () => {
    expect(firebaseServico.firebaseConfigurado()).toBe(false);
    expect(firebaseServico.obterFirestoreAdmin()).toBeNull();
    expect(firebaseServico.obterAuthAdmin()).toBeNull();
    expect(firebaseServico.obterStorageAdmin()).toBeNull();
    expect(config.corsOrigensPermitidas).toContain('http://localhost:8080');
    expect(config.frontendUrl).toBeTruthy();
    expect(config.apiBaseUrl).toBeTruthy();
  });

  it('Deve persistir demandas e usuários no Cloud Firestore conforme contrato #9 quando Firestore Admin está ativo', async () => {
    const addCartaoMock = vi.fn().mockResolvedValue({ id: 'card-firestore-01' });
    const addUsuarioMock = vi.fn().mockResolvedValue({ id: 'user-firestore-01' });

    const firestoreMock = {
      collection: vi.fn((nome: string) => {
        if (nome === 'cartoes') return { add: addCartaoMock };
        if (nome === 'usuarios') return { add: addUsuarioMock };
        throw new Error(`Coleção inesperada: ${nome}`);
      }),
    };

    vi.spyOn(firebaseServico, 'obterFirestoreAdmin').mockReturnValue(
      firestoreMock as unknown as ReturnType<typeof firebaseServico.obterFirestoreAdmin>
    );

    const demanda = await demandasServico.criarDemanda({
      titulo: 'Integrar Firestore Admin',
      descricao: 'Teste de contrato',
      id_usuario: 'uid-dono-1',
    });

    expect(demanda.id).toBe('card-firestore-01');
    expect(addCartaoMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id_usuario: 'uid-dono-1',
        titulo: 'Integrar Firestore Admin',
        coluna: 'todo',
        prioridade: 'medium',
        ids_responsaveis: [],
        criado_em: expect.any(String),
        atualizado_em: expect.any(String),
      })
    );

    const usuario = await usuariosServico.criarUsuario({
      nome_completo: 'Ana Costa',
      email: 'ana.costa@sgdi.dev',
    });

    expect(usuario.id).toBe('user-firestore-01');
    expect(addUsuarioMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id_usuario: null,
        nome_completo: 'Ana Costa',
        iniciais: 'AC',
        email: 'ana.costa@sgdi.dev',
        funcao: 'Membro',
        status: 'active',
        tema: 'dark',
        url_avatar: null,
        convidado_em: null,
        criado_em: expect.any(String),
      })
    );
  });
});
