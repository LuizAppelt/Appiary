import DOMPurify from 'dompurify';

export interface OpcoesSanitizacaoEmail {
  /**
   * Quando `false` (padrão), imagens externas (`http://` / `https://`) são
   * bloqueadas para evitar tracking pixels e carregamento remoto indesejado.
   */
  permitirImagensExternas?: boolean;
}

export interface ResultadoSanitizacaoEmail {
  htmlSeguro: string;
  possuiImagensExternasBloqueadas: boolean;
}

const TAGS_PERMITIDAS = [
  'a',
  'abbr',
  'b',
  'blockquote',
  'br',
  'caption',
  'code',
  'col',
  'colgroup',
  'dd',
  'del',
  'div',
  'dl',
  'dt',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'img',
  'ins',
  'li',
  'mark',
  'ol',
  'p',
  'pre',
  'q',
  's',
  'small',
  'span',
  'strong',
  'sub',
  'sup',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'tr',
  'u',
  'ul',
];

const ATRIBUTOS_PERMITIDOS = [
  'alt',
  'border',
  'cellpadding',
  'cellspacing',
  'colspan',
  'dir',
  'height',
  'href',
  'lang',
  'rel',
  'rowspan',
  'src',
  'target',
  'title',
  'width',
];

const TAGS_PROIBIDAS = [
  'script',
  'iframe',
  'object',
  'embed',
  'applet',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'option',
  'style',
  'link',
  'meta',
  'base',
  'svg',
  'math',
  'audio',
  'video',
  'source',
];

const REGEX_URL_SEGURA = /^(?:https?:|mailto:|tel:|#|\/)/i;
const REGEX_URL_IMAGEM_EXTERNA = /^https?:\/\//i;
const REGEX_URL_IMAGEM_DATA = /^data:image\/(?:png|jpe?g|gif|webp);base64,/i;

/**
 * Sanitiza HTML de e-mail com DOMPurify em defesa em profundidade:
 * - Remove `<script>`, `<iframe>`, `<object>`, `<embed>`, `<form>`, `<style>`, `on*`, `javascript:`.
 * - Força `target="_blank"` e `rel="noopener noreferrer"` em links seguros.
 * - Bloqueia imagens remotas (`http://` / `https://`) por padrão para impedir tracking pixels.
 */
export function sanitizarHtmlEmail(
  htmlBruto: string,
  opcoes: OpcoesSanitizacaoEmail = {}
): ResultadoSanitizacaoEmail {
  const { permitirImagensExternas = false } = opcoes;

  if (!htmlBruto || !htmlBruto.trim()) {
    return {
      htmlSeguro: '',
      possuiImagensExternasBloqueadas: false,
    };
  }

  let possuiImagensExternasBloqueadas = false;

  const limpoInicial = DOMPurify.sanitize(htmlBruto, {
    ALLOWED_TAGS: TAGS_PERMITIDAS,
    ALLOWED_ATTR: ATRIBUTOS_PERMITIDOS,
    FORBID_TAGS: TAGS_PROIBIDAS,
    FORBID_ATTR: ['style', 'srcdoc', 'formaction'],
    ALLOW_DATA_ATTR: false,
    ALLOW_UNKNOWN_PROTOCOLS: false,
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel):|data:image\/(?:png|jpe?g|gif|webp);base64,|#)/i,
  });

  if (typeof DOMParser === 'undefined') {
    return {
      htmlSeguro: limpoInicial,
      possuiImagensExternasBloqueadas,
    };
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(limpoInicial, 'text/html');

  // Garantir segurança em links
  const links = doc.querySelectorAll('a');
  links.forEach((link) => {
    const href = (link.getAttribute('href') ?? '').trim();
    if (!href || !REGEX_URL_SEGURA.test(href)) {
      link.removeAttribute('href');
    } else if (/^https?:/i.test(href)) {
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
    }
  });

  // Controlar imagens externas (tracking pixels)
  const imagens = doc.querySelectorAll('img');
  imagens.forEach((img) => {
    const src = (img.getAttribute('src') ?? '').trim();
    if (!src) {
      img.remove();
      return;
    }

    if (REGEX_URL_IMAGEM_EXTERNA.test(src)) {
      if (!permitirImagensExternas) {
        possuiImagensExternasBloqueadas = true;
        img.remove();
      } else {
        img.setAttribute('referrerpolicy', 'no-referrer');
        img.setAttribute('loading', 'lazy');
      }
      return;
    }

    if (!REGEX_URL_IMAGEM_DATA.test(src)) {
      img.remove();
    }
  });

  return {
    htmlSeguro: doc.body.innerHTML,
    possuiImagensExternasBloqueadas,
  };
}

/**
 * Gera um documento HTML completo e isolado para renderização em
 * `<iframe sandbox="allow-popups allow-popups-to-escape-sandbox">`.
 */
export function gerarDocumentoIframeEmail(
  htmlBruto: string,
  opcoes: OpcoesSanitizacaoEmail = {}
): {
  srcDoc: string;
  htmlSeguro: string;
  possuiImagensExternasBloqueadas: boolean;
} {
  const { htmlSeguro, possuiImagensExternasBloqueadas } = sanitizarHtmlEmail(
    htmlBruto,
    opcoes
  );

  const cspImgSrc = opcoes.permitirImagensExternas
    ? 'img-src https: http: data:;'
    : 'img-src data:;';

  const srcDoc = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; ${cspImgSrc} style-src 'unsafe-inline'; base-uri 'none'; form-action 'none';" />
  <base target="_blank" />
  <style>
    :root {
      color-scheme: light;
    }
    html, body {
      margin: 0;
      padding: 12px 14px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 14px;
      line-height: 1.55;
      color: #18181b;
      background-color: #ffffff;
      word-wrap: break-word;
      overflow-wrap: anywhere;
    }
    a {
      color: #2563eb;
      text-decoration: underline;
    }
    img {
      max-width: 100%;
      height: auto;
    }
    blockquote {
      margin: 8px 0;
      padding-left: 12px;
      border-left: 3px solid #d4d4d8;
      color: #52525b;
    }
    pre, code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 13px;
      background: #f4f4f5;
      border-radius: 4px;
    }
    pre {
      padding: 8px 10px;
      overflow-x: auto;
    }
    table {
      border-collapse: collapse;
      max-width: 100%;
    }
    th, td {
      border: 1px solid #e4e4e7;
      padding: 6px 8px;
      text-align: left;
    }
  </style>
</head>
<body>${htmlSeguro}</body>
</html>`;

  return {
    srcDoc,
    htmlSeguro,
    possuiImagensExternasBloqueadas,
  };
}
