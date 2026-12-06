import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  IconFileDescription,
  IconLoader2,
  IconPaperclip,
  IconSend,
  IconTemplate,
  IconX,
} from '@tabler/icons-react';
import { Button } from '@/componentes/base/botao';
import { Input } from '@/componentes/ui/campo-texto';
import { Label } from '@/componentes/ui/rotulo';
import { Textarea } from '@/componentes/ui/area-texto';
import {
  interpolarTemplate,
  PRESETS_TEMPLATES_FMS,
  type ContextoInterpolacaoTemplate,
} from '@/lib/interpolador-template';
import type { Contrato, Template } from '@/lib/provedor-dados/tipos';

export interface RascunhoEmail {
  para: string;
  cc: string;
  assunto: string;
  corpoTexto: string;
  contratoId: string;
}

export interface CompositorEmailProps {
  modo: 'novo' | 'resposta';
  chaveRascunho: string;
  paraInicial?: string;
  assuntoInicial?: string;
  templatesEmail?: Template[];
  contextoInterpolacao?: ContextoInterpolacaoTemplate;
  contratosDisponiveis?: Contrato[];
  enviando?: boolean;
  aoEnviar: (dados: {
    para: string;
    cc?: string;
    assunto: string;
    corpoHtml: string;
    contratoId?: string;
    anexos: File[];
  }) => Promise<void>;
  aoCancelar?: () => void;
}

function textoParaHtmlSimples(texto: string): string {
  const escapado = texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const paragrafos = escapado
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/\n/g, '<br />')}</p>`);
  return paragrafos.join('\n');
}

function carregarRascunhoSession(chave: string): RascunhoEmail | null {
  try {
    const bruto = sessionStorage.getItem(chave);
    if (!bruto) return null;
    return JSON.parse(bruto) as RascunhoEmail;
  } catch {
    return null;
  }
}

function salvarRascunhoSession(chave: string, rascunho: RascunhoEmail): void {
  try {
    sessionStorage.setItem(chave, JSON.stringify(rascunho));
  } catch {
    // Ignorar erros de quota do sessionStorage
  }
}

function limparRascunhoSession(chave: string): void {
  try {
    sessionStorage.removeItem(chave);
  } catch {
    // Ignorar
  }
}

export function CompositorEmail({
  modo,
  chaveRascunho,
  paraInicial = '',
  assuntoInicial = '',
  templatesEmail = [],
  contextoInterpolacao,
  contratosDisponiveis = [],
  enviando = false,
  aoEnviar,
  aoCancelar,
}: CompositorEmailProps) {
  const rascunhoSalvo = useMemo(
    () => carregarRascunhoSession(chaveRascunho),
    [chaveRascunho]
  );

  const [para, setPara] = useState(rascunhoSalvo?.para ?? paraInicial);
  const [cc, setCc] = useState(rascunhoSalvo?.cc ?? '');
  const [assunto, setAssunto] = useState(rascunhoSalvo?.assunto ?? assuntoInicial);
  const [corpoTexto, setCorpoTexto] = useState(rascunhoSalvo?.corpoTexto ?? '');
  const [contratoId, setContratoId] = useState(rascunhoSalvo?.contratoId ?? '');
  const [anexos, setAnexos] = useState<File[]>([]);
  const inputArquivoRef = useRef<HTMLInputElement | null>(null);

  // Sincronizar destinatário inicial se não houver rascunho
  useEffect(() => {
    if (!rascunhoSalvo && paraInicial && !para) {
      setPara(paraInicial);
    }
  }, [paraInicial, para, rascunhoSalvo]);

  // Persistir rascunho automaticamente em sessionStorage (proteção contra GMAIL_REAUTH_NECESSARIA)
  useEffect(() => {
    if (!corpoTexto.trim() && !assunto.trim() && !contratoId) {
      return;
    }
    salvarRascunhoSession(chaveRascunho, {
      para,
      cc,
      assunto,
      corpoTexto,
      contratoId,
    });
  }, [chaveRascunho, para, cc, assunto, corpoTexto, contratoId]);

  const opcoesTemplates = useMemo(() => {
    const presets = PRESETS_TEMPLATES_FMS.filter((p) => p.tipo === 'email').map(
      (p) => ({
        id: p.id,
        titulo: `${p.titulo} (Preset)`,
        conteudo: p.conteudo_texto,
        assuntoSugerido:
          typeof p.estrutura_json?.assunto === 'string'
            ? p.estrutura_json.assunto
            : '',
      })
    );

    const personalizados = templatesEmail
      .filter((t) => t.tipo === 'email')
      .map((t) => ({
        id: t.id,
        titulo: t.titulo,
        conteudo: t.conteudo_texto,
        assuntoSugerido:
          typeof t.estrutura_json?.assunto === 'string'
            ? String(t.estrutura_json.assunto)
            : '',
      }));

    return [...personalizados, ...presets];
  }, [templatesEmail]);

  const contratosComPdf = useMemo(
    () => contratosDisponiveis.filter((c) => Boolean(c.id)),
    [contratosDisponiveis]
  );

  const aplicarTemplate = (templateId: string) => {
    const encontrado = opcoesTemplates.find((t) => t.id === templateId);
    if (!encontrado) return;

    const { textoRenderizado } = interpolarTemplate(
      encontrado.conteudo,
      contextoInterpolacao ?? {}
    );
    setCorpoTexto(textoRenderizado);

    if (modo === 'novo' && encontrado.assuntoSugerido && !assunto.trim()) {
      const assuntoInterp = interpolarTemplate(
        encontrado.assuntoSugerido,
        contextoInterpolacao ?? {}
      ).textoRenderizado;
      setAssunto(assuntoInterp);
    }
  };

  const adicionarArquivos = (lista: FileList | null) => {
    if (!lista || lista.length === 0) return;
    const novos = Array.from(lista);
    setAnexos((prev) => [...prev, ...novos]);
    if (inputArquivoRef.current) {
      inputArquivoRef.current.value = '';
    }
  };

  const removerAnexo = (index: number) => {
    setAnexos((prev) => prev.filter((_, i) => i !== index));
  };

  const lidarComSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (modo === 'novo' && !para.trim()) return;
    if (modo === 'novo' && !assunto.trim()) return;
    if (!corpoTexto.trim()) return;

    await aoEnviar({
      para: para.trim(),
      cc: cc.trim() || undefined,
      assunto: assunto.trim(),
      corpoHtml: textoParaHtmlSimples(corpoTexto.trim()),
      contratoId: contratoId || undefined,
      anexos,
    });

    limparRascunhoSession(chaveRascunho);
    setCorpoTexto('');
    setAnexos([]);
    setContratoId('');
    if (modo === 'novo') {
      setAssunto('');
      setCc('');
    }
  };

  const contratoSelecionado = contratosComPdf.find((c) => c.id === contratoId);

  return (
    <form onSubmit={lidarComSubmit} className="space-y-3">
      {modo === 'novo' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <Label htmlFor={`${chaveRascunho}-para`} className="text-xs">
              Para *
            </Label>
            <Input
              id={`${chaveRascunho}-para`}
              type="email"
              value={para}
              onChange={(e) => setPara(e.target.value)}
              placeholder="cliente@empresa.com"
              className="h-8 text-xs"
              required
              disabled={enviando}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`${chaveRascunho}-cc`} className="text-xs">
              Cc (opcional)
            </Label>
            <Input
              id={`${chaveRascunho}-cc`}
              type="text"
              value={cc}
              onChange={(e) => setCc(e.target.value)}
              placeholder="copia@empresa.com"
              className="h-8 text-xs"
              disabled={enviando}
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor={`${chaveRascunho}-assunto`} className="text-xs">
              Assunto *
            </Label>
            <Input
              id={`${chaveRascunho}-assunto`}
              type="text"
              value={assunto}
              onChange={(e) => setAssunto(e.target.value)}
              placeholder="Assunto do e-mail..."
              className="h-8 text-xs"
              required
              disabled={enviando}
            />
          </div>
        </div>
      )}

      {/* Barra de ferramentas: Template + Anexar PDF do Contrato + Anexo local */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-1.5">
          <IconTemplate className="size-3.5 text-muted-foreground" />
          <select
            aria-label="Aplicar template de e-mail"
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) {
                aplicarTemplate(e.target.value);
                e.target.value = '';
              }
            }}
            disabled={enviando}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground"
          >
            <option value="">Aplicar template de e-mail...</option>
            {opcoesTemplates.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.titulo}
              </option>
            ))}
          </select>
        </div>

        {contratosComPdf.length > 0 && (
          <div className="inline-flex items-center gap-1.5">
            <IconFileDescription className="size-3.5 text-primary" />
            <select
              aria-label="Anexar PDF do Contrato"
              value={contratoId}
              onChange={(e) => setContratoId(e.target.value)}
              disabled={enviando}
              className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground"
            >
              <option value="">Anexar PDF do Contrato...</option>
              {contratosComPdf.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.titulo}
                  {c.arquivo_pdf_path ? ' (PDF salvo)' : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        <input
          ref={inputArquivoRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => adicionarArquivos(e.target.files)}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 px-2.5 text-xs gap-1"
          onClick={() => inputArquivoRef.current?.click()}
          disabled={enviando}
        >
          <IconPaperclip className="size-3.5" />
          Anexar arquivo
        </Button>
      </div>

      {/* Chips de anexos selecionados */}
      {(contratoSelecionado || anexos.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {contratoSelecionado && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">
              <IconFileDescription className="size-3" />
              Contrato PDF: {contratoSelecionado.titulo}
              <button
                type="button"
                onClick={() => setContratoId('')}
                className="hover:opacity-75 cursor-pointer"
                aria-label="Remover contrato anexado"
              >
                <IconX className="size-3" />
              </button>
            </span>
          )}
          {anexos.map((arq, idx) => (
            <span
              key={`${arq.name}-${idx}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] text-foreground"
            >
              <IconPaperclip className="size-3 text-muted-foreground" />
              {arq.name} ({Math.max(1, Math.round(arq.size / 1024))} KB)
              <button
                type="button"
                onClick={() => removerAnexo(idx)}
                className="hover:opacity-75 cursor-pointer"
                aria-label={`Remover anexo ${arq.name}`}
              >
                <IconX className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <Textarea
        value={corpoTexto}
        onChange={(e) => setCorpoTexto(e.target.value)}
        rows={modo === 'novo' ? 7 : 4}
        placeholder={
          modo === 'novo'
            ? 'Escreva sua mensagem ou selecione um template acima...'
            : 'Escreva sua resposta nesta thread...'
        }
        className="text-sm"
        required
        disabled={enviando}
      />

      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">
          Rascunho protegido automaticamente nesta sessão.
        </span>
        <div className="flex items-center gap-2">
          {aoCancelar && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={aoCancelar}
              disabled={enviando}
            >
              Cancelar
            </Button>
          )}
          <Button
            type="submit"
            size="sm"
            className="gap-1.5"
            disabled={enviando || !corpoTexto.trim()}
          >
            {enviando ? (
              <IconLoader2 className="size-3.5 animate-spin" />
            ) : (
              <IconSend className="size-3.5" />
            )}
            {modo === 'novo' ? 'Enviar E-mail' : 'Responder na Thread'}
          </Button>
        </div>
      </div>
    </form>
  );
}
