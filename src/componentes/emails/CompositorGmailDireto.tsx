import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  IconFileDescription,
  IconLoader2,
  IconMailForward,
  IconPaperclip,
  IconSend,
  IconTemplate,
  IconTrash,
  IconX,
} from '@tabler/icons-react';
import { Button } from '@/componentes/base/botao';
import {
  interpolarTemplate,
  PRESETS_TEMPLATES_FMS,
  type ContextoInterpolacaoTemplate,
} from '@/lib/interpolador-template';
import type { Contrato, Template } from '@/lib/provedor-dados/tipos';
import './compositor-gmail-direto.css';

export interface DadosEnvioGmailDireto {
  para: string;
  cc?: string;
  bcc?: string;
  assunto: string;
  corpoHtml: string;
  corpoTexto: string;
  contratoId?: string;
  anexos: File[];
}

export interface CompositorGmailDiretoProps {
  chaveRascunho: string;
  contaRemetente?: string | null;
  paraInicial?: string;
  assuntoInicial?: string;
  nomeCliente?: string;
  templatesEmail?: Template[];
  contextoInterpolacao?: ContextoInterpolacaoTemplate;
  contratosDisponiveis?: Contrato[];
  enviando?: boolean;
  aoEnviar: (dados: DadosEnvioGmailDireto) => Promise<void>;
}

interface RascunhoDireto {
  para: string;
  cc: string;
  bcc: string;
  assunto: string;
  corpoTexto: string;
  contratoId: string;
}

function textoParaHtml(texto: string): string {
  const escapado = texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return escapado
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/\n/g, '<br />')}</p>`)
    .join('\n');
}

function carregarRascunho(chave: string): RascunhoDireto | null {
  try {
    const bruto = sessionStorage.getItem(chave);
    if (!bruto) return null;
    return JSON.parse(bruto) as RascunhoDireto;
  } catch {
    return null;
  }
}

function salvarRascunho(chave: string, rascunho: RascunhoDireto): void {
  try {
    sessionStorage.setItem(chave, JSON.stringify(rascunho));
  } catch {
    // Ignorar erros de quota
  }
}

function limparRascunho(chave: string): void {
  try {
    sessionStorage.removeItem(chave);
  } catch {
    // Ignorar
  }
}

export function CompositorGmailDireto({
  chaveRascunho,
  contaRemetente,
  paraInicial = '',
  assuntoInicial = '',
  nomeCliente,
  templatesEmail = [],
  contextoInterpolacao,
  contratosDisponiveis = [],
  enviando = false,
  aoEnviar,
}: CompositorGmailDiretoProps) {
  const rascunhoSalvo = useMemo(
    () => carregarRascunho(chaveRascunho),
    [chaveRascunho]
  );

  const [para, setPara] = useState(rascunhoSalvo?.para ?? paraInicial);
  const [cc, setCc] = useState(rascunhoSalvo?.cc ?? '');
  const [bcc, setBcc] = useState(rascunhoSalvo?.bcc ?? '');
  const [mostrarCc, setMostrarCc] = useState(Boolean(rascunhoSalvo?.cc));
  const [mostrarBcc, setMostrarBcc] = useState(Boolean(rascunhoSalvo?.bcc));
  const [assunto, setAssunto] = useState(rascunhoSalvo?.assunto ?? assuntoInicial);
  const [corpoTexto, setCorpoTexto] = useState(rascunhoSalvo?.corpoTexto ?? '');
  const [contratoId, setContratoId] = useState(rascunhoSalvo?.contratoId ?? '');
  const [anexos, setAnexos] = useState<File[]>([]);
  const [templateSelecionado, setTemplateSelecionado] = useState('');
  const inputArquivoRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!rascunhoSalvo && paraInicial && !para) {
      setPara(paraInicial);
    }
  }, [paraInicial, para, rascunhoSalvo]);

  useEffect(() => {
    if (!corpoTexto.trim() && !assunto.trim() && !contratoId && !cc.trim() && !bcc.trim()) {
      return;
    }
    salvarRascunho(chaveRascunho, {
      para,
      cc,
      bcc,
      assunto,
      corpoTexto,
      contratoId,
    });
  }, [chaveRascunho, para, cc, bcc, assunto, corpoTexto, contratoId]);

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
    () =>
      contratosDisponiveis.filter(
        (c) => Boolean(c.pdf_storage_path) || Boolean(c.pdf_url)
      ),
    [contratosDisponiveis]
  );

  const contratoSelecionadoObj = useMemo(
    () => contratosComPdf.find((c) => c.id === contratoId) ?? null,
    [contratosComPdf, contratoId]
  );

  const aplicarTemplate = (idTemplate: string) => {
    setTemplateSelecionado(idTemplate);
    if (!idTemplate) return;
    const encontrado = opcoesTemplates.find((t) => t.id === idTemplate);
    if (!encontrado) return;

    const contexto = contextoInterpolacao ?? {};
    const corpoInterpolado = interpolarTemplate(encontrado.conteudo, contexto);
    setCorpoTexto(corpoInterpolado);

    if (encontrado.assuntoSugerido) {
      const assuntoInterpolado = interpolarTemplate(
        encontrado.assuntoSugerido,
        contexto
      );
      if (!assunto.trim()) {
        setAssunto(assuntoInterpolado);
      }
    }
  };

  const lidarComArquivos = (lista: FileList | null) => {
    if (!lista || lista.length === 0) return;
    const novos = Array.from(lista);
    setAnexos((anteriores) => [...anteriores, ...novos]);
    if (inputArquivoRef.current) {
      inputArquivoRef.current.value = '';
    }
  };

  const removerAnexo = (indice: number) => {
    setAnexos((anteriores) => anteriores.filter((_, idx) => idx !== indice));
  };

  const descartarRascunho = () => {
    limparRascunho(chaveRascunho);
    setPara(paraInicial);
    setCc('');
    setBcc('');
    setMostrarCc(false);
    setMostrarBcc(false);
    setAssunto(assuntoInicial);
    setCorpoTexto('');
    setContratoId('');
    setTemplateSelecionado('');
    setAnexos([]);
  };

  const temConteudo =
    Boolean(assunto.trim()) ||
    Boolean(corpoTexto.trim()) ||
    Boolean(contratoId) ||
    anexos.length > 0;

  const podeEnviar =
    Boolean(para.trim()) &&
    Boolean(assunto.trim()) &&
    Boolean(corpoTexto.trim()) &&
    !enviando;

  const lidarComSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!podeEnviar) return;

    await aoEnviar({
      para: para.trim(),
      cc: cc.trim() || undefined,
      bcc: bcc.trim() || undefined,
      assunto: assunto.trim(),
      corpoHtml: textoParaHtml(corpoTexto.trim()),
      corpoTexto: corpoTexto.trim(),
      contratoId: contratoId || undefined,
      anexos,
    });

    limparRascunho(chaveRascunho);
    setAssunto('');
    setCorpoTexto('');
    setCc('');
    setBcc('');
    setMostrarCc(false);
    setMostrarBcc(false);
    setContratoId('');
    setTemplateSelecionado('');
    setAnexos([]);
  };

  return (
    <form onSubmit={lidarComSubmit} className="appiary-mail-window">
      {/* Cabeçalho da janela */}
      <div className="appiary-mail-header">
        <div className="appiary-mail-header-title">
          <span className="appiary-mail-header-icon" aria-hidden="true">
            <IconMailForward className="size-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground truncate">
              Nova mensagem{nomeCliente ? ` para ${nomeCliente}` : ''}
            </h3>
            <p className="text-[11px] text-muted-foreground truncate">
              Envio direto pelo Gmail sem sair do Appiary
            </p>
          </div>
        </div>

        {temConteudo && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={descartarRascunho}
            disabled={enviando}
            className="gap-1.5 text-xs text-muted-foreground hover:text-destructive shrink-0"
            title="Descartar rascunho"
          >
            <IconTrash className="size-3.5" />
            <span className="hidden sm:inline">Limpar</span>
          </Button>
        )}
      </div>

      {/* Campos Para / Cc / Cco / Assunto / De */}
      <div className="appiary-mail-fields">
        <div className="appiary-mail-row">
          <label htmlFor="mail-para" className="appiary-mail-row-label">
            Para
          </label>
          <input
            id="mail-para"
            type="email"
            required
            value={para}
            onChange={(e) => setPara(e.target.value)}
            placeholder="cliente@empresa.com"
            className="appiary-mail-row-input"
            disabled={enviando}
          />
          <div className="appiary-mail-cc-toggles">
            <button
              type="button"
              onClick={() => setMostrarCc((v) => !v)}
              className={`appiary-mail-cc-btn ${mostrarCc ? 'ativo' : ''}`}
            >
              Cc
            </button>
            <button
              type="button"
              onClick={() => setMostrarBcc((v) => !v)}
              className={`appiary-mail-cc-btn ${mostrarBcc ? 'ativo' : ''}`}
            >
              Cco
            </button>
          </div>
        </div>

        {mostrarCc && (
          <div className="appiary-mail-row">
            <label htmlFor="mail-cc" className="appiary-mail-row-label">
              Cc
            </label>
            <input
              id="mail-cc"
              type="text"
              value={cc}
              onChange={(e) => setCc(e.target.value)}
              placeholder="copia@empresa.com (separe múltiplos com vírgula)"
              className="appiary-mail-row-input"
              disabled={enviando}
            />
          </div>
        )}

        {mostrarBcc && (
          <div className="appiary-mail-row">
            <label htmlFor="mail-bcc" className="appiary-mail-row-label">
              Cco
            </label>
            <input
              id="mail-bcc"
              type="text"
              value={bcc}
              onChange={(e) => setBcc(e.target.value)}
              placeholder="copia.oculta@empresa.com"
              className="appiary-mail-row-input"
              disabled={enviando}
            />
          </div>
        )}

        <div className="appiary-mail-row">
          <label htmlFor="mail-assunto" className="appiary-mail-row-label">
            Assunto
          </label>
          <input
            id="mail-assunto"
            type="text"
            required
            value={assunto}
            onChange={(e) => setAssunto(e.target.value)}
            placeholder="Ex.: Atualização do projeto ou envio de contrato"
            className="appiary-mail-row-input font-medium"
            disabled={enviando}
          />
        </div>

        {contaRemetente && (
          <div className="appiary-mail-row">
            <span className="appiary-mail-row-label">De</span>
            <span className="text-xs text-muted-foreground truncate">
              {contaRemetente}
            </span>
          </div>
        )}
      </div>

      {/* Toolbar compacta: Templates, Contrato PDF e Anexos */}
      <div className="appiary-mail-toolbar">
        <div className="appiary-mail-toolbar-left">
          {opcoesTemplates.length > 0 && (
            <div className="inline-flex items-center gap-1.5">
              <IconTemplate className="size-3.5 text-muted-foreground shrink-0" />
              <select
                aria-label="Aplicar template de e-mail"
                value={templateSelecionado}
                onChange={(e) => aplicarTemplate(e.target.value)}
                disabled={enviando}
                className="appiary-mail-select"
              >
                <option value="">Usar template...</option>
                {opcoesTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.titulo}
                  </option>
                ))}
              </select>
            </div>
          )}

          {contratosComPdf.length > 0 && (
            <div className="inline-flex items-center gap-1.5">
              <IconFileDescription className="size-3.5 text-muted-foreground shrink-0" />
              <select
                aria-label="Anexar contrato em PDF"
                value={contratoId}
                onChange={(e) => setContratoId(e.target.value)}
                disabled={enviando}
                className="appiary-mail-select"
              >
                <option value="">Anexar contrato PDF...</option>
                {contratosComPdf.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.titulo || `Contrato #${c.id.slice(0, 6)}`}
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
            onChange={(e) => lidarComArquivos(e.target.files)}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => inputArquivoRef.current?.click()}
            disabled={enviando}
            className="h-8 gap-1.5 text-xs"
          >
            <IconPaperclip className="size-3.5" />
            Anexar arquivo
          </Button>
        </div>
      </div>

      {/* Corpo da mensagem + chips de anexos */}
      <div className="appiary-mail-body-wrap">
        <textarea
          value={corpoTexto}
          onChange={(e) => setCorpoTexto(e.target.value)}
          placeholder="Escreva sua mensagem para o cliente..."
          className="appiary-mail-textarea"
          disabled={enviando}
          required
        />

        {(contratoSelecionadoObj || anexos.length > 0) && (
          <div className="appiary-mail-attachments">
            {contratoSelecionadoObj && (
              <span className="appiary-mail-chip">
                <IconFileDescription className="size-3.5 text-primary" />
                <span>
                  PDF: {contratoSelecionadoObj.titulo || 'Contrato selecionado'}
                </span>
                <button
                  type="button"
                  onClick={() => setContratoId('')}
                  className="hover:text-destructive"
                  aria-label="Remover contrato PDF"
                >
                  <IconX className="size-3" />
                </button>
              </span>
            )}

            {anexos.map((arquivo, idx) => (
              <span key={`${arquivo.name}-${idx}`} className="appiary-mail-chip">
                <IconPaperclip className="size-3.5" />
                <span className="max-w-[14rem] truncate">{arquivo.name}</span>
                <button
                  type="button"
                  onClick={() => removerAnexo(idx)}
                  className="hover:text-destructive"
                  aria-label={`Remover anexo ${arquivo.name}`}
                >
                  <IconX className="size-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Rodapé com ação principal */}
      <div className="appiary-mail-footer">
        <span className="text-xs text-muted-foreground">
          {temConteudo
            ? 'Rascunho salvo automaticamente neste navegador'
            : 'Os e-mails da sua caixa de entrada permanecem privados'}
        </span>

        <Button
          type="submit"
          size="sm"
          disabled={!podeEnviar}
          className="gap-2 px-5"
        >
          {enviando ? (
            <>
              <IconLoader2 className="size-4 animate-spin" />
              Enviando...
            </>
          ) : (
            <>
              <IconSend className="size-4" />
              Enviar e-mail
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
