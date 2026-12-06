import { useMemo, useState } from 'react';
import { IconPhoto, IconShieldCheck } from '@tabler/icons-react';
import { Button } from '@/componentes/base/botao';
import { gerarDocumentoIframeEmail } from '@/lib/sanitizador-email';

export interface LeitorEmailSeguroProps {
  html: string;
  textoAlternativo?: string;
  titulo?: string;
  alturaMinima?: number;
}

function escaparHtmlTextoSimples(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br />');
}

/**
 * Renderiza o corpo HTML de um e-mail com defesa em profundidade contra XSS:
 * 1. Sanitização client-side com DOMPurify (`gerarDocumentoIframeEmail`).
 * 2. Bloqueio de imagens externas/tracking pixels por padrão.
 * 3. Isolamento em `<iframe sandbox="allow-popups allow-popups-to-escape-sandbox">`
 *    (sem `allow-scripts` e sem `allow-same-origin`).
 */
export function LeitorEmailSeguro({
  html,
  textoAlternativo,
  titulo = 'Conteúdo do e-mail',
  alturaMinima = 220,
}: LeitorEmailSeguroProps) {
  const [permitirImagensExternas, setPermitirImagensExternas] = useState(false);

  const conteudoFonte = useMemo(() => {
    if (html && html.trim()) return html;
    if (textoAlternativo && textoAlternativo.trim()) {
      return `<p>${escaparHtmlTextoSimples(textoAlternativo)}</p>`;
    }
    return '<p><em>(Mensagem sem conteúdo)</em></p>';
  }, [html, textoAlternativo]);

  const { srcDoc, possuiImagensExternasBloqueadas } = useMemo(
    () =>
      gerarDocumentoIframeEmail(conteudoFonte, {
        permitirImagensExternas,
      }),
    [conteudoFonte, permitirImagensExternas]
  );

  return (
    <div className="space-y-2">
      {possuiImagensExternasBloqueadas && !permitirImagensExternas && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200">
          <span className="inline-flex items-center gap-1.5">
            <IconShieldCheck className="size-3.5 shrink-0" />
            Imagens externas foram bloqueadas para proteger sua privacidade.
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2 text-xs gap-1"
            onClick={() => setPermitirImagensExternas(true)}
          >
            <IconPhoto className="size-3.5" />
            Exibir imagens externas
          </Button>
        </div>
      )}

      <div className="overflow-hidden rounded-md border border-border bg-white">
        <iframe
          title={titulo}
          srcDoc={srcDoc}
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          referrerPolicy="no-referrer"
          className="w-full border-0 block"
          style={{ minHeight: `${alturaMinima}px` }}
        />
      </div>
    </div>
  );
}
