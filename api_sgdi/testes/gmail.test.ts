import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import * as firebaseServico from '../src/servicos/firebase.servico.js';
import { formatadorJson } from '../src/middlewares/formatador-json.js';
import { criarGmailRotas } from '../src/rotas/gmail.rotas.js';
import { criarServicoGmail, type DependenciasGmail } from '../src/servicos/gmail.servico.js';
import {
  codificarBase64Url,
  decodificarArvoreMime,
  decodificarBase64Url,
  montarHeaderReferences,
  montarMensagemRfc2822,
  normalizarAssuntoResposta,
  sanitizarHtmlEmail,
} from '../src/servicos/mime.servico.js';
import { criptografarSegredo } from '../src/servicos/criptografia.servico.js';

const CHAVE_MESTRA_TESTE = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const UID_TESTE = 'uid-freelancer-gmail-01';

function criarRespostaJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function criarAppGmailTeste(deps: DependenciasGmail) {
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api', formatadorJson);
  const servico = criarServicoGmail({
    usarMemoria: true,
    ...deps,
  });
  app.use('/api/integracoes/gmail', criarGmailRotas(servico));
  return { app, servico };
}

describe('Integração Gmail — Etapa 4 (mime.servico + gmail.servico + rotas)', () => {
  const envOriginal = { ...process.env };

  beforeEach(() => {
    process.env.INTEGRACOES_MASTER_KEY = CHAVE_MESTRA_TESTE;
    process.env.GOOGLE_CLIENT_ID = 'google-client-id-teste.apps.googleusercontent.com';
    process.env.GOOGLE_CLIENT_SECRET = 'google-client-secret-teste';
    process.env.GOOGLE_REDIRECT_URI = 'http://localhost:3001/api/integracoes/gmail/callback';
    process.env.FRONTEND_URL = 'http://localhost:8080';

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
    process.env = { ...envOriginal };
  });

  describe('mime.servico (sanitização XSS, decodificação MIME e RFC 2822/2047)', () => {
    it('remove <script>, <iframe>, onerror e javascript: preservando <p>, <b>, <table> e links https://', () => {
      const htmlMalicioso = `
        <p>Olá <b>Cliente</b></p>
        <script>alert('xss')</script>
        <iframe src="https://evil.example"></iframe>
        <img src="https://cdn.example/logo.png" onerror="alert(1)" />
        <a href="javascript:alert(2)">Clique malicioso</a>
        <a href="https://appiary.dev/proposta">Ver proposta</a>
        <table><tr><td>Item 1</td></tr></table>
      `;

      const limpo = sanitizarHtmlEmail(htmlMalicioso);

      expect(limpo).not.toContain('<script');
      expect(limpo).not.toContain('<iframe');
      expect(limpo).not.toContain('onerror');
      expect(limpo).not.toContain('javascript:');
      expect(limpo).toContain('<p>Olá <b>Cliente</b></p>');
      expect(limpo).toContain('<table>');
      expect(limpo).toContain('https://appiary.dev/proposta');
    });

    it('normaliza Subject de resposta sem duplicar Re: e concatena References', () => {
      expect(normalizarAssuntoResposta('Proposta Comercial')).toBe('Re: Proposta Comercial');
      expect(normalizarAssuntoResposta('Re: Proposta Comercial')).toBe('Re: Proposta Comercial');
      expect(normalizarAssuntoResposta('RE:   Proposta Comercial')).toBe('RE:   Proposta Comercial');

      expect(montarHeaderReferences('<m1@mail.com>', '<m2@mail.com>')).toBe(
        '<m1@mail.com> <m2@mail.com>'
      );
      expect(montarHeaderReferences('<m1@mail.com> <m2@mail.com>', '<m2@mail.com>')).toBe(
        '<m1@mail.com> <m2@mail.com>'
      );
    });

    it('monta RFC 2822 multipart/mixed com RFC 2047 UTF-8 no Subject e filename', () => {
      const rfc = montarMensagemRfc2822({
        de: 'freela@appiary.dev',
        para: 'cliente@empresa.com',
        assunto: 'Contrato de Prestação — Aprovação',
        corpoHtml: '<p>Segue contrato em anexo.</p>',
        inReplyTo: '<msg-01@gmail.com>',
        references: '<msg-00@gmail.com> <msg-01@gmail.com>',
        anexos: [
          {
            filename: 'Contrato_Prestação.pdf',
            mimeType: 'application/pdf',
            content: Buffer.from('%PDF-1.4 mock'),
          },
        ],
      });

      expect(rfc).toContain('Content-Type: multipart/mixed; boundary=');
      expect(rfc).toContain('Subject: =?UTF-8?B?');
      expect(rfc).toContain('In-Reply-To: <msg-01@gmail.com>');
      expect(rfc).toContain('References: <msg-00@gmail.com> <msg-01@gmail.com>');
      expect(rfc).toContain('Content-Disposition: attachment; filename="=?UTF-8?B?');
    });

    it('decodifica árvore MIME recursivamente extraindo HTML sanitizado, texto e anexos', () => {
      const htmlCodificado = codificarBase64Url('<p>Corpo <b>OK</b><script>bad()</script></p>');
      const textoCodificado = codificarBase64Url('Corpo OK');

      const decodificado = decodificarArvoreMime({
        mimeType: 'multipart/mixed',
        parts: [
          {
            mimeType: 'multipart/alternative',
            parts: [
              { mimeType: 'text/plain', body: { data: textoCodificado } },
              { mimeType: 'text/html', body: { data: htmlCodificado } },
            ],
          },
          {
            mimeType: 'application/pdf',
            filename: 'proposta.pdf',
            body: { attachmentId: 'att-123', size: 2048 },
          },
        ],
      });

      expect(decodificado.texto).toBe('Corpo OK');
      expect(decodificado.html).toContain('<p>Corpo <b>OK</b></p>');
      expect(decodificado.html).not.toContain('<script');
      expect(decodificado.anexos).toEqual([
        {
          attachmentId: 'att-123',
          filename: 'proposta.pdf',
          mimeType: 'application/pdf',
          size: 2048,
        },
      ]);
    });
  });

  describe('OAuth 2.0 (auth-url, callback, state HMAC e expiração)', () => {
    it('GET /auth-url gera URL com access_type=offline, prompt=consent e os 3 escopos Gmail', async () => {
      const { app } = criarAppGmailTeste({ fetchImpl: vi.fn() });

      const res = await request(app)
        .get('/api/integracoes/gmail/auth-url')
        .set('Authorization', 'Bearer token-valido');

      expect(res.status).toBe(200);
      expect(res.body.sucesso).toBe(true);

      const url = new URL(res.body.dados.url);
      expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
      expect(url.searchParams.get('access_type')).toBe('offline');
      expect(url.searchParams.get('prompt')).toBe('consent');
      expect(url.searchParams.get('include_granted_scopes')).toBe('true');
      const scope = url.searchParams.get('scope') ?? '';
      expect(scope).toContain('https://www.googleapis.com/auth/gmail.readonly');
      expect(scope).toContain('https://www.googleapis.com/auth/gmail.send');
      expect(scope).toContain('https://www.googleapis.com/auth/gmail.modify');
      expect(scope).toContain('openid');
      expect(scope).toContain('email');
      expect(url.searchParams.get('state')).toBeTruthy();
    });

    it('GET /callback troca code, criptografa tokens e redireciona 302 para /settings', async () => {
      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('oauth2.googleapis.com/token')) {
          return criarRespostaJson({
            access_token: 'ya29.novo-access-token',
            refresh_token: '1//novo-refresh-token',
            expires_in: 3600,
          });
        }
        if (url.includes('/gmail/v1/users/me/profile')) {
          return criarRespostaJson({ emailAddress: 'freela@gmail.com' });
        }
        return criarRespostaJson({}, 404);
      });

      const { app, servico } = criarAppGmailTeste({ fetchImpl: fetchMock as unknown as typeof fetch });
      const { state } = await servico.gerarUrlAuthGmail(UID_TESTE);

      const res = await request(app).get(
        `/api/integracoes/gmail/callback?code=auth-code-123&state=${encodeURIComponent(state)}`
      );

      expect(res.status).toBe(302);
      expect(res.headers.location).toBe(
        'http://localhost:8080/settings?aba=integracoes&gmail=conectado'
      );

      const salvo = servico._memoria.integracoes.get(`${UID_TESTE}_gmail`);
      expect(salvo).toBeDefined();
      expect(salvo?.conta_externa).toBe('freela@gmail.com');
      expect(salvo?.status).toBe('ativo');
      expect(salvo?.access_token_enc).toMatch(/^v1:/);
      expect(salvo?.refresh_token_enc).toMatch(/^v1:/);
    });

    it('GET /callback rejeita state adulterado (400) e state expirado (400)', async () => {
      let relogio = 1_700_000_000_000;
      const { app, servico } = criarAppGmailTeste({
        fetchImpl: vi.fn(),
        agora: () => relogio,
      });

      const { state } = await servico.gerarUrlAuthGmail(UID_TESTE);

      // State adulterado
      const resAdulterado = await request(app).get(
        `/api/integracoes/gmail/callback?code=abc&state=${encodeURIComponent(`${state}x`)}`
      );
      expect(resAdulterado.status).toBe(400);
      expect(resAdulterado.body.codigo_erro).toBe('STATE_OAUTH_INVALIDO');

      // State expirado (+11 minutos)
      relogio += 11 * 60 * 1000;
      const resExpirado = await request(app).get(
        `/api/integracoes/gmail/callback?code=abc&state=${encodeURIComponent(state)}`
      );
      expect(resExpirado.status).toBe(400);
      expect(resExpirado.body.codigo_erro).toBe('STATE_OAUTH_EXPIRADO');
    });
  });

  describe('Renovação automática com lock e tratamento de invalid_grant', () => {
    it('executa apenas 1 chamada a oauth2.googleapis.com/token em requisições simultâneas', async () => {
      let chamadasRefresh = 0;
      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('oauth2.googleapis.com/token')) {
          chamadasRefresh += 1;
          await new Promise((r) => setTimeout(r, 25));
          return criarRespostaJson({
            access_token: 'ya29.renovado-com-lock',
            expires_in: 3600,
          });
        }
        return criarRespostaJson({}, 404);
      });

      const { servico } = criarAppGmailTeste({ fetchImpl: fetchMock as unknown as typeof fetch });
      servico._memoria.integracoes.set(`${UID_TESTE}_gmail`, {
        id_usuario: UID_TESTE,
        provedor: 'gmail',
        tipo_credencial: 'oauth',
        access_token_enc: criptografarSegredo('ya29.expirando', UID_TESTE, 'gmail'),
        refresh_token_enc: criptografarSegredo('1//refresh-valido', UID_TESTE, 'gmail'),
        token_expira_em: new Date(Date.now() + 60 * 1000).toISOString(), // < 5 min
        refresh_emitido_em: new Date().toISOString(),
        conta_externa: 'freela@gmail.com',
        status: 'ativo',
        atualizado_em: new Date().toISOString(),
      });

      const [t1, t2, t3] = await Promise.all([
        servico.obterAccessTokenGmailValido(UID_TESTE),
        servico.obterAccessTokenGmailValido(UID_TESTE),
        servico.obterAccessTokenGmailValido(UID_TESTE),
      ]);

      expect(t1).toBe('ya29.renovado-com-lock');
      expect(t2).toBe('ya29.renovado-com-lock');
      expect(t3).toBe('ya29.renovado-com-lock');
      expect(chamadasRefresh).toBe(1);
    });

    it('marca status=expirado e retorna 401 GMAIL_REAUTH_NECESSARIA quando Google responde 400 invalid_grant', async () => {
      const fetchMock = vi.fn(async () =>
        criarRespostaJson({ error: 'invalid_grant', error_description: 'Token has been expired' }, 400)
      );

      const { app, servico } = criarAppGmailTeste({ fetchImpl: fetchMock as unknown as typeof fetch });
      servico._memoria.integracoes.set(`${UID_TESTE}_gmail`, {
        id_usuario: UID_TESTE,
        provedor: 'gmail',
        tipo_credencial: 'oauth',
        access_token_enc: criptografarSegredo('ya29.antigo', UID_TESTE, 'gmail'),
        refresh_token_enc: criptografarSegredo('1//refresh-expirado', UID_TESTE, 'gmail'),
        token_expira_em: new Date(Date.now() - 1000).toISOString(),
        refresh_emitido_em: new Date(Date.now() - 8 * 86400_000).toISOString(),
        conta_externa: 'freela@gmail.com',
        status: 'ativo',
        atualizado_em: new Date().toISOString(),
      });

      const res = await request(app)
        .get('/api/integracoes/gmail/threads')
        .set('Authorization', 'Bearer token-valido');

      expect(res.status).toBe(401);
      expect(res.body.codigo_erro).toBe('GMAIL_REAUTH_NECESSARIA');
      expect(servico._memoria.integracoes.get(`${UID_TESTE}_gmail`)?.status).toBe('expirado');
    });
  });

  describe('Envio, resposta em thread, leitura e download binário de anexo', () => {
    function semearCredencialAtiva(servico: ReturnType<typeof criarServicoGmail>) {
      servico._memoria.integracoes.set(`${UID_TESTE}_gmail`, {
        id_usuario: UID_TESTE,
        provedor: 'gmail',
        tipo_credencial: 'oauth',
        access_token_enc: criptografarSegredo('ya29.token-ativo', UID_TESTE, 'gmail'),
        refresh_token_enc: criptografarSegredo('1//refresh-ativo', UID_TESTE, 'gmail'),
        token_expira_em: new Date(Date.now() + 3600_000).toISOString(),
        refresh_emitido_em: new Date().toISOString(),
        conta_externa: 'freela@gmail.com',
        status: 'ativo',
        atualizado_em: new Date().toISOString(),
      });
    }

    it('POST /enviar gera MIME multipart/mixed com PDF do contrato, salva vínculo e audita', async () => {
      let rawRecebido = '';
      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith('/messages/send')) {
          const parsed = JSON.parse(String(init?.body)) as { raw: string };
          rawRecebido = parsed.raw;
          return criarRespostaJson({ id: 'msg-sent-01', threadId: 'thr-01' });
        }
        return criarRespostaJson({}, 404);
      });

      const { app, servico } = criarAppGmailTeste({
        fetchImpl: fetchMock as unknown as typeof fetch,
        baixarArquivoStorage: async () => Buffer.from('%PDF-1.4 contrato-fms'),
      });
      semearCredencialAtiva(servico);
      servico._memoria.contratos.set('ctr-42', {
        id_usuario: UID_TESTE,
        titulo: 'Contrato Website Corporativo',
        arquivo_pdf_path: `contratos-pdf/${UID_TESTE}/ctr-42/contrato-v1.pdf`,
      });

      const res = await request(app)
        .post('/api/integracoes/gmail/enviar')
        .set('Authorization', 'Bearer token-valido')
        .send({
          para: 'cliente@empresa.com',
          assunto: 'Envio de Contrato — Revisão Final',
          corpo_html: '<p>Segue contrato para assinatura.</p>',
          projeto_id: 'proj-10',
          cliente_id: 'cli-10',
          contrato_id: 'ctr-42',
        });

      expect(res.status).toBe(201);
      expect(res.body.dados.thread_id).toBe('thr-01');
      expect(res.body.dados.anexos_enviados).toContain('Contrato_Website_Corporativo.pdf');

      const mimeDecodificado = decodificarBase64Url(rawRecebido);
      expect(mimeDecodificado).toContain('Content-Type: multipart/mixed');
      expect(mimeDecodificado).toContain('Subject: =?UTF-8?B?');
      expect(mimeDecodificado).toContain('Content-Type: application/pdf');

      expect(servico._memoria.vinculos.get(`${UID_TESTE}_thr-01`)).toBeDefined();
      expect(servico._memoria.logs.some((l) => l.acao === 'ENVIO_EMAIL' && l.entidade === 'Email')).toBe(
        true
      );
    });

    it('POST /threads/:threadId/responder preenche In-Reply-To, References, Subject: Re: e threadId', async () => {
      let bodyEnviado: { raw?: string; threadId?: string } = {};
      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes('/threads/thr-99?format=full')) {
          return criarRespostaJson({
            id: 'thr-99',
            messages: [
              {
                id: 'msg-1',
                threadId: 'thr-99',
                labelIds: ['INBOX'],
                payload: {
                  mimeType: 'text/plain',
                  headers: [
                    { name: 'Subject', value: 'Re: Alinhamento de Escopo' },
                    { name: 'From', value: 'cliente@empresa.com' },
                    { name: 'To', value: 'freela@gmail.com' },
                    { name: 'Message-ID', value: '<msg-1@empresa.com>' },
                    { name: 'References', value: '<msg-0@empresa.com>' },
                  ],
                  body: { data: codificarBase64Url('Podemos avançar?') },
                },
              },
            ],
          });
        }
        if (url.endsWith('/messages/send')) {
          bodyEnviado = JSON.parse(String(init?.body)) as { raw?: string; threadId?: string };
          return criarRespostaJson({ id: 'msg-2', threadId: 'thr-99' });
        }
        return criarRespostaJson({}, 404);
      });

      const { app, servico } = criarAppGmailTeste({ fetchImpl: fetchMock as unknown as typeof fetch });
      semearCredencialAtiva(servico);

      const res = await request(app)
        .post('/api/integracoes/gmail/threads/thr-99/responder')
        .set('Authorization', 'Bearer token-valido')
        .send({ corpo_html: '<p>Sim, iniciamos hoje!</p>' });

      expect(res.status).toBe(201);
      expect(res.body.dados.thread_id).toBe('thr-99');
      expect(res.body.dados.assunto).toBe('Re: Alinhamento de Escopo');
      expect(bodyEnviado.threadId).toBe('thr-99');

      const mime = decodificarBase64Url(bodyEnviado.raw);
      expect(mime).toContain('In-Reply-To: <msg-1@empresa.com>');
      expect(mime).toContain('References: <msg-0@empresa.com> <msg-1@empresa.com>');
    });

    it('PATCH /threads/:threadId/leitura alterna removeLabelIds e addLabelIds para UNREAD', async () => {
      const chamadasModify: unknown[] = [];
      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).includes('/threads/thr-55/modify')) {
          chamadasModify.push(JSON.parse(String(init?.body)));
          return criarRespostaJson({ id: 'thr-55' });
        }
        return criarRespostaJson({}, 404);
      });

      const { app, servico } = criarAppGmailTeste({ fetchImpl: fetchMock as unknown as typeof fetch });
      semearCredencialAtiva(servico);

      const resLida = await request(app)
        .patch('/api/integracoes/gmail/threads/thr-55/leitura')
        .set('Authorization', 'Bearer token-valido')
        .send({ lida: true });
      expect(resLida.status).toBe(200);

      const resNaoLida = await request(app)
        .patch('/api/integracoes/gmail/threads/thr-55/leitura')
        .set('Authorization', 'Bearer token-valido')
        .send({ lida: false });
      expect(resNaoLida.status).toBe(200);

      expect(chamadasModify).toEqual([
        { removeLabelIds: ['UNREAD'] },
        { addLabelIds: ['UNREAD'] },
      ]);
    });

    it('GET /mensagens/:messageId/anexos/:attachmentId retorna binário com Content-Disposition e nosniff', async () => {
      const conteudoPdf = Buffer.from('%PDF-1.4 binario-anexo');
      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).includes('/messages/m1/attachments/a1')) {
          return criarRespostaJson({
            data: codificarBase64Url(conteudoPdf),
            size: conteudoPdf.length,
          });
        }
        return criarRespostaJson({}, 404);
      });

      const { app, servico } = criarAppGmailTeste({ fetchImpl: fetchMock as unknown as typeof fetch });
      semearCredencialAtiva(servico);

      const res = await request(app)
        .get('/api/integracoes/gmail/mensagens/m1/anexos/a1?filename=contrato.pdf&mime_type=application/pdf')
        .set('Authorization', 'Bearer token-valido');

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('application/pdf');
      expect(res.headers['content-disposition']).toBe('attachment; filename="contrato.pdf"');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(Buffer.compare(res.body as Buffer, conteudoPdf)).toBe(0);
    });
  });
});
