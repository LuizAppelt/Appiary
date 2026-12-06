import crypto from 'node:crypto';
import sanitizeHtml from 'sanitize-html';

export interface GmailHeader {
  name: string;
  value: string;
}

export interface GmailMessagePartBody {
  attachmentId?: string;
  size?: number;
  data?: string;
}

export interface GmailMessagePart {
  partId?: string;
  mimeType?: string;
  filename?: string;
  headers?: GmailHeader[];
  body?: GmailMessagePartBody;
  parts?: GmailMessagePart[];
}

export interface AnexoEmailMetadado {
  attachmentId: string;
  filename: string;
  mimeType: string;
  size: number;
}

export interface ConteudoMimeDecodificado {
  html: string;
  texto: string;
  anexos: AnexoEmailMetadado[];
}

export interface AnexoParaEnvio {
  filename: string;
  mimeType: string;
  content: Buffer;
}

export interface ParametrosMensagemRfc2822 {
  de?: string;
  para: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  assunto: string;
  corpoHtml: string;
  corpoTexto?: string;
  inReplyTo?: string;
  references?: string;
  anexos?: AnexoParaEnvio[];
}

const OPCOES_SANITIZE_HTML: sanitizeHtml.IOptions = {
  allowedTags: [
    'p',
    'br',
    'b',
    'strong',
    'i',
    'em',
    'u',
    's',
    'strike',
    'div',
    'span',
    'a',
    'ul',
    'ol',
    'li',
    'table',
    'thead',
    'tbody',
    'tfoot',
    'tr',
    'th',
    'td',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'blockquote',
    'pre',
    'code',
    'hr',
    'img',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height'],
    table: ['border', 'cellpadding', 'cellspacing', 'width'],
    td: ['colspan', 'rowspan', 'align', 'valign'],
    th: ['colspan', 'rowspan', 'align', 'valign'],
    '*': ['class'],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: {
    a: ['http', 'https', 'mailto'],
    img: ['http', 'https', 'cid'],
  },
  allowedSchemesAppliedToAttributes: ['href', 'src'],
  disallowedTagsMode: 'discard',
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer', target: '_blank' }),
  },
};

/**
 * Codifica Buffer ou string UTF-8 em base64url (sem padding `=`), padrão da Gmail API.
 */
export function codificarBase64Url(entrada: string | Buffer): string {
  const buf = typeof entrada === 'string' ? Buffer.from(entrada, 'utf8') : entrada;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Decodifica string base64url (ou base64 padrão) para Buffer.
 */
export function decodificarBase64UrlParaBuffer(dados: string): Buffer {
  const normalizado = dados.replace(/-/g, '+').replace(/_/g, '/');
  const padding = normalizado.length % 4 === 0 ? '' : '='.repeat(4 - (normalizado.length % 4));
  return Buffer.from(normalizado + padding, 'base64');
}

/**
 * Decodifica string base64url para texto UTF-8.
 */
export function decodificarBase64Url(dados?: string): string {
  if (!dados) return '';
  return decodificarBase64UrlParaBuffer(dados).toString('utf8');
}

/**
 * Sanitiza HTML de e-mail server-side via `sanitize-html`, removendo `<script>`, `<iframe>`,
 * event handlers (`on*`) e URLs `javascript:`.
 */
export function sanitizarHtmlEmail(html: string): string {
  if (!html) return '';
  return sanitizeHtml(html, OPCOES_SANITIZE_HTML);
}

/**
 * Obtém o valor de um header MIME (case-insensitive).
 */
export function obterHeaderMime(headers: GmailHeader[] | undefined, nome: string): string {
  if (!headers || headers.length === 0) return '';
  const alvo = nome.toLowerCase();
  const encontrado = headers.find((h) => h.name.toLowerCase() === alvo);
  return encontrado?.value?.trim() ?? '';
}

/**
 * Decodifica recursivamente a árvore MIME retornada pela Gmail API (`format=full`).
 */
export function decodificarArvoreMime(payload?: GmailMessagePart): ConteudoMimeDecodificado {
  const resultado: ConteudoMimeDecodificado = {
    html: '',
    texto: '',
    anexos: [],
  };

  if (!payload) {
    return resultado;
  }

  function percorrer(parte: GmailMessagePart): void {
    const mimeType = (parte.mimeType || '').toLowerCase();
    const filename = (parte.filename || '').trim();
    const body = parte.body;

    if (body?.attachmentId && filename) {
      resultado.anexos.push({
        attachmentId: body.attachmentId,
        filename,
        mimeType: parte.mimeType || 'application/octet-stream',
        size: body.size ?? 0,
      });
    } else if (mimeType === 'text/html' && body?.data) {
      const decodificado = decodificarBase64Url(body.data);
      if (decodificado) {
        resultado.html = resultado.html ? `${resultado.html}\n${decodificado}` : decodificado;
      }
    } else if (mimeType === 'text/plain' && body?.data) {
      const decodificado = decodificarBase64Url(body.data);
      if (decodificado) {
        resultado.texto = resultado.texto ? `${resultado.texto}\n${decodificado}` : decodificado;
      }
    }

    if (Array.isArray(parte.parts) && parte.parts.length > 0) {
      for (const filha of parte.parts) {
        percorrer(filha);
      }
    }
  }

  percorrer(payload);

  if (resultado.html) {
    resultado.html = sanitizarHtmlEmail(resultado.html);
  }

  return resultado;
}

/**
 * Codifica valor de cabeçalho em RFC 2047 UTF-8 (`=?UTF-8?B?...?=`) sempre que necessário
 * (ou quando contém caracteres não-ASCII / quebras de linha).
 */
export function codificarRfc2047Utf8(texto: string): string {
  const limpo = texto.replace(/[\r\n]+/g, ' ').trim();
  if (!limpo) return '';
  const b64 = Buffer.from(limpo, 'utf8').toString('base64');
  return `=?UTF-8?B?${b64}?=`;
}

/**
 * Garante prefixo `Re: ` sem duplicação (ex.: `Re: Proposta` permanece `Re: Proposta`).
 */
export function normalizarAssuntoResposta(assuntoOriginal: string): string {
  const limpo = assuntoOriginal.replace(/[\r\n]+/g, ' ').trim();
  if (!limpo) return 'Re: (Sem assunto)';
  if (/^re\s*:/i.test(limpo)) {
    return limpo;
  }
  return `Re: ${limpo}`;
}

/**
 * Constrói o valor do header `References` concatenando referências anteriores com `messageId`.
 */
export function montarHeaderReferences(referencesAtual?: string, messageIdAnterior?: string): string {
  const tokens: string[] = [];
  if (referencesAtual) {
    for (const part of referencesAtual.trim().split(/\s+/)) {
      if (part && !tokens.includes(part)) {
        tokens.push(part);
      }
    }
  }
  if (messageIdAnterior) {
    const idLimpo = messageIdAnterior.trim();
    if (idLimpo && !tokens.includes(idLimpo)) {
      tokens.push(idLimpo);
    }
  }
  return tokens.join(' ');
}

function normalizarListaEnderecos(valor?: string | string[]): string {
  if (!valor) return '';
  if (Array.isArray(valor)) {
    return valor
      .map((item) => item.replace(/[\r\n]+/g, '').trim())
      .filter(Boolean)
      .join(', ');
  }
  return valor.replace(/[\r\n]+/g, '').trim();
}

function quebrarBase64Linhas(b64: string, largura = 76): string {
  const linhas: string[] = [];
  for (let i = 0; i < b64.length; i += largura) {
    linhas.push(b64.slice(i, i + largura));
  }
  return linhas.join('\r\n');
}

/**
 * Monta uma mensagem RFC 2822 completa (simples ou `multipart/mixed` com anexos),
 * com `Subject` e `filename` codificados em RFC 2047 UTF-8.
 */
export function montarMensagemRfc2822(params: ParametrosMensagemRfc2822): string {
  const para = normalizarListaEnderecos(params.para);
  const cc = normalizarListaEnderecos(params.cc);
  const bcc = normalizarListaEnderecos(params.bcc);
  const de = params.de ? params.de.replace(/[\r\n]+/g, '').trim() : '';

  const headers: string[] = [];
  if (de) headers.push(`From: ${de}`);
  headers.push(`To: ${para}`);
  if (cc) headers.push(`Cc: ${cc}`);
  if (bcc) headers.push(`Bcc: ${bcc}`);
  headers.push(`Subject: ${codificarRfc2047Utf8(params.assunto)}`);
  headers.push('MIME-Version: 1.0');

  if (params.inReplyTo) {
    headers.push(`In-Reply-To: ${params.inReplyTo.replace(/[\r\n]+/g, '').trim()}`);
  }
  if (params.references) {
    headers.push(`References: ${params.references.replace(/[\r\n]+/g, ' ').trim()}`);
  }

  const anexos = params.anexos ?? [];
  const corpoHtml = params.corpoHtml || '';

  if (anexos.length === 0) {
    headers.push('Content-Type: text/html; charset="UTF-8"');
    headers.push('Content-Transfer-Encoding: base64');
    const corpoBase64 = quebrarBase64Linhas(Buffer.from(corpoHtml, 'utf8').toString('base64'));
    return `${headers.join('\r\n')}\r\n\r\n${corpoBase64}`;
  }

  const boundary = `----=_SGDI_MIXED_${crypto.randomBytes(12).toString('hex')}`;
  headers.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);

  const partes: string[] = [];

  // Parte principal HTML
  const corpoBase64 = quebrarBase64Linhas(Buffer.from(corpoHtml, 'utf8').toString('base64'));
  partes.push(
    [
      `--${boundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      corpoBase64,
    ].join('\r\n')
  );

  // Partes de anexos
  for (const anexo of anexos) {
    const nomeCodificado = codificarRfc2047Utf8(anexo.filename || 'anexo.bin');
    const mimeType = (anexo.mimeType || 'application/octet-stream').replace(/[\r\n]+/g, '').trim();
    const conteudoBase64 = quebrarBase64Linhas(anexo.content.toString('base64'));

    partes.push(
      [
        `--${boundary}`,
        `Content-Type: ${mimeType}; name="${nomeCodificado}"`,
        'Content-Transfer-Encoding: base64',
        `Content-Disposition: attachment; filename="${nomeCodificado}"`,
        '',
        conteudoBase64,
      ].join('\r\n')
    );
  }

  partes.push(`--${boundary}--`);

  return `${headers.join('\r\n')}\r\n\r\n${partes.join('\r\n')}`;
}

/**
 * Monta a mensagem RFC 2822 e já retorna no formato `raw` base64url exigido pela Gmail API.
 */
export function montarMensagemRawGmail(params: ParametrosMensagemRfc2822): string {
  const rfc2822 = montarMensagemRfc2822(params);
  return codificarBase64Url(rfc2822);
}
