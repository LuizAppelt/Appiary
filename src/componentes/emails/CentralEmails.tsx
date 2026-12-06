import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  IconAlertTriangle,
  IconChevronDown,
  IconChevronUp,
  IconDownload,
  IconLoader2,
  IconMail,
  IconMailOpened,
  IconPaperclip,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconSettings,
} from '@tabler/icons-react';
import { toast } from 'sonner';
import { Button } from '@/componentes/base/botao';
import { Input } from '@/componentes/ui/campo-texto';
import { Badge } from '@/componentes/ui/emblema';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/componentes/ui/cartao';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/componentes/ui/dialogo';
import { useDataProvider } from '@/lib/provedor-dados';
import { useStatusIntegracoes } from '@/lib/integracoes/hooks/use-github';
import {
  useAlterarLeituraThreadGmail,
  useBaixarAnexoGmail,
  useEnviarEmailGmail,
  useIniciarAuthGmail,
  useResponderThreadGmail,
  useThreadGmail,
  useThreadsGmail,
} from '@/lib/integracoes/hooks/use-gmail';
import {
  calcularDiasRestantesRefreshGmail,
  ehErroReauthGmail,
  type AnexoEmailMetadados,
  type ResumoThreadGmail,
} from '@/lib/integracoes/cliente-gmail';
import type { ContextoInterpolacaoTemplate } from '@/lib/interpolador-template';
import type { Cliente, Contrato, Projeto } from '@/lib/provedor-dados/tipos';
import { cn } from '@/lib/utilitarios';
import { LeitorEmailSeguro } from './LeitorEmailSeguro';
import { CompositorEmail } from './CompositorEmail';

export interface CentralEmailsProps {
  clienteId?: string;
  projetoId?: string;
  emailCliente?: string | null;
  cliente?: Cliente | null;
  projeto?: Projeto | null;
  contratosProjeto?: Contrato[];
}

function formatarDataCurtaEmail(dataBruta: string): string {
  if (!dataBruta) return '';
  const parsed = Date.parse(dataBruta);
  if (!Number.isFinite(parsed)) return dataBruta;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(parsed));
}

function extrairNomeRemetente(de: string): string {
  const limpo = de.trim();
  const match = /^"?([^"<]+)"?\s*</.exec(limpo);
  if (match && match[1].trim()) return match[1].trim();
  return limpo;
}

export function CentralEmails({
  clienteId,
  projetoId,
  emailCliente,
  cliente,
  projeto,
  contratosProjeto = [],
}: CentralEmailsProps) {
  const { useTemplates, useProfile } = useDataProvider();
  const { data: templates = [] } = useTemplates({ tipo: 'email' });
  const { data: perfil } = useProfile();

  const { data: statusIntegracoes, isLoading: carregandoStatus } =
    useStatusIntegracoes();
  const { mutateAsync: iniciarAuthGmail, isPending: iniciandoAuth } =
    useIniciarAuthGmail();

  const gmailStatus = statusIntegracoes?.gmail as
    | (NonNullable<typeof statusIntegracoes>['gmail'] & {
        conta_externa?: string | null;
        refresh_emitido_em?: string | null;
      })
    | undefined;
  const gmailConectado = Boolean(gmailStatus?.conectado);
  const gmailExpirado = gmailStatus?.status === 'expirado';
  const diasRestantesRefresh = calcularDiasRestantesRefreshGmail(gmailStatus);

  const [busca, setBusca] = useState('');
  const [buscaAplicada, setBuscaAplicada] = useState('');
  const [apenasNaoLidas, setApenasNaoLidas] = useState(false);
  const [pageToken, setPageToken] = useState<string | undefined>(undefined);
  const [threadsAcumuladas, setThreadsAcumuladas] = useState<ResumoThreadGmail[]>([]);
  const [threadSelecionadaId, setThreadSelecionadaId] = useState<string | null>(null);
  const [mensagensExpandidas, setMensagensExpandidas] = useState<Record<string, boolean>>(
    {}
  );
  const [modalNovoAberto, setModalNovoAberto] = useState(false);
  const [reauthNecessaria, setReauthNecessaria] = useState(false);

  const parametrosLista = useMemo(
    () => ({
      cliente_id: clienteId,
      projeto_id: projetoId,
      email_cliente: emailCliente?.trim() || undefined,
      q: buscaAplicada || undefined,
      apenas_nao_lidas: apenasNaoLidas,
      limite: 20,
      page_token: pageToken,
    }),
    [clienteId, projetoId, emailCliente, buscaAplicada, apenasNaoLidas, pageToken]
  );

  const {
    data: respostaThreads,
    isLoading: carregandoThreads,
    isFetching: atualizandoThreads,
    error: erroThreads,
    refetch: recarregarThreads,
  } = useThreadsGmail(parametrosLista, gmailConectado && Boolean(emailCliente?.trim()));

  const {
    data: detalheThread,
    isLoading: carregandoDetalhe,
    error: erroDetalhe,
  } = useThreadGmail(threadSelecionadaId, gmailConectado);

  const { mutateAsync: enviarEmail, isPending: enviandoNovo } =
    useEnviarEmailGmail();
  const { mutateAsync: responderThread, isPending: enviandoResposta } =
    useResponderThreadGmail(threadSelecionadaId ?? '');
  const { mutateAsync: alterarLeitura, isPending: alterandoLeitura } =
    useAlterarLeituraThreadGmail();
  const { mutateAsync: baixarAnexo, isPending: baixandoAnexo } =
    useBaixarAnexoGmail();

  useEffect(() => {
    if (!respostaThreads) return;
    if (!pageToken) {
      setThreadsAcumuladas(respostaThreads.threads);
    } else {
      setThreadsAcumuladas((prev) => {
        const existentes = new Set(prev.map((t) => t.id));
        const novas = respostaThreads.threads.filter((t) => !existentes.has(t.id));
        return [...prev, ...novas];
      });
    }
  }, [respostaThreads, pageToken]);

  useEffect(() => {
    if (ehErroReauthGmail(erroThreads) || ehErroReauthGmail(erroDetalhe)) {
      setReauthNecessaria(true);
    }
  }, [erroThreads, erroDetalhe]);

  // Expandir automaticamente a última mensagem quando a thread carregar
  useEffect(() => {
    if (!detalheThread?.mensagens?.length) return;
    const ultima = detalheThread.mensagens[detalheThread.mensagens.length - 1];
    setMensagensExpandidas({ [ultima.id]: true });
  }, [detalheThread?.id, detalheThread?.mensagens]);

  const contextoInterpolacao = useMemo<ContextoInterpolacaoTemplate>(
    () => ({
      cliente: cliente
        ? {
            nome: cliente.nome,
            empresa: cliente.empresa,
            documento: cliente.documento,
            email: cliente.email,
            telefone: cliente.telefone,
            endereco: cliente.endereco,
          }
        : emailCliente
          ? { email: emailCliente }
          : undefined,
      projeto: projeto
        ? {
            titulo: projeto.titulo,
            descricao: projeto.descricao,
            valor_total: projeto.valor_total,
            data_inicio: projeto.data_inicio,
            data_entrega: projeto.data_entrega,
            horas_estimadas: projeto.horas_estimadas,
          }
        : undefined,
      prestador: perfil
        ? {
            nome: perfil.nome_completo,
            email: perfil.email,
            documento: perfil.documento_prestador,
            telefone: perfil.telefone_prestador,
            endereco: perfil.endereco_prestador,
            cidade: perfil.cidade_prestador,
            uf: perfil.uf_prestador,
          }
        : undefined,
    }),
    [cliente, emailCliente, projeto, perfil]
  );

  const lidarComReconectar = async () => {
    try {
      const { url } = await iniciarAuthGmail();
      window.location.href = url;
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Não foi possível iniciar a reconexão com o Gmail.'
      );
    }
  };

  const lidarComDownloadAnexo = async (
    messageId: string,
    anexo: AnexoEmailMetadados
  ) => {
    try {
      const blob = await baixarAnexo({
        messageId,
        attachmentId: anexo.attachmentId,
        filename: anexo.filename,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = anexo.filename || 'anexo';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      if (ehErroReauthGmail(err)) {
        setReauthNecessaria(true);
      }
      toast.error(
        err instanceof Error ? err.message : 'Erro ao baixar anexo do e-mail.'
      );
    }
  };

  const lidarComToggleLeitura = async () => {
    if (!detalheThread) return;
    try {
      const marcarComoLida = detalheThread.nao_lida;
      await alterarLeitura({ threadId: detalheThread.id, lida: marcarComoLida });
      toast.success(
        marcarComoLida
          ? 'Thread marcada como lida.'
          : 'Thread marcada como não lida.'
      );
    } catch (err) {
      if (ehErroReauthGmail(err)) {
        setReauthNecessaria(true);
      }
      toast.error(
        err instanceof Error
          ? err.message
          : 'Não foi possível atualizar o status de leitura.'
      );
    }
  };

  const chaveRascunhoNovo = `sgdi-gmail-rascunho-novo-${projetoId ?? clienteId ?? 'geral'}`;
  const chaveRascunhoResposta = `sgdi-gmail-rascunho-resp-${threadSelecionadaId ?? 'none'}`;

  if (carregandoStatus) {
    return (
      <Card>
        <CardContent className="py-8 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <IconLoader2 className="size-4 animate-spin" />
          Verificando conexão com o Gmail...
        </CardContent>
      </Card>
    );
  }

  if (!gmailConectado) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <IconMail className="size-5 text-primary" />
            Central de E-mails Gmail
          </CardTitle>
          <CardDescription>
            Leia threads, responda na mesma conversa e envie contratos em PDF direto
            desta página.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center text-center gap-3 py-6">
          <p className="text-sm text-muted-foreground max-w-md">
            Sua conta Gmail ainda não está conectada. Conecte via Google OAuth 2.0 nas
            configurações de integrações para ativar a central de e-mails.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              size="sm"
              className="gap-1.5"
              onClick={lidarComReconectar}
              disabled={iniciandoAuth}
            >
              {iniciandoAuth ? (
                <IconLoader2 className="size-4 animate-spin" />
              ) : (
                <IconMail className="size-4" />
              )}
              Conectar Gmail agora
            </Button>
            <Link to="/settings?aba=integracoes">
              <Button variant="outline" size="sm" className="gap-1.5">
                <IconSettings className="size-4" />
                Ir para Integrações
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!emailCliente?.trim()) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <IconMail className="size-5 text-primary" />
            Central de E-mails Gmail
          </CardTitle>
        </CardHeader>
        <CardContent className="py-6 text-center space-y-2">
          <p className="text-sm text-muted-foreground">
            Este cliente ainda não possui um endereço de e-mail cadastrado.
          </p>
          {clienteId && (
            <Link to={`/clientes/${clienteId}`}>
              <Button variant="outline" size="sm">
                Cadastrar e-mail do cliente
              </Button>
            </Link>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <IconMail className="size-5 text-primary" />
              Central de E-mails Gmail
              {gmailStatus?.conta_externa || gmailStatus?.email ? (
                <Badge variant="secondary" className="text-[11px] font-normal">
                  {gmailStatus.conta_externa || gmailStatus.email}
                </Badge>
              ) : null}
            </CardTitle>
            <CardDescription>
              Conversas filtradas por <strong>{emailCliente}</strong>
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            {diasRestantesRefresh !== null && diasRestantesRefresh <= 1 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={lidarComReconectar}
                disabled={iniciandoAuth}
                className="h-8 text-xs gap-1 border-amber-500/40 text-amber-700 dark:text-amber-300"
              >
                <IconAlertTriangle className="size-3.5" />
                Renovar conexão Gmail
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5"
              onClick={() => {
                setPageToken(undefined);
                void recarregarThreads();
              }}
              disabled={atualizandoThreads}
            >
              <IconRefresh
                className={cn('size-3.5', atualizandoThreads && 'animate-spin')}
              />
              Atualizar
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-8 gap-1.5"
              onClick={() => setModalNovoAberto(true)}
            >
              <IconPlus className="size-3.5" />
              Novo E-mail
            </Button>
          </div>
        </div>

        {/* Banner de reconexão em caso de GMAIL_REAUTH_NECESSARIA */}
        {(reauthNecessaria || gmailExpirado) && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
            <span className="inline-flex items-center gap-1.5">
              <IconAlertTriangle className="size-4 shrink-0" />
              Sua autorização Gmail (modo Testing · janela de 7 dias) expirou. Seu
              rascunho foi preservado nesta sessão.
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1"
              onClick={lidarComReconectar}
              disabled={iniciandoAuth}
            >
              {iniciandoAuth && <IconLoader2 className="size-3 animate-spin" />}
              Reconectar Gmail
            </Button>
          </div>
        )}

        {/* Aviso discreto sobre modo Testing */}
        {diasRestantesRefresh !== null && diasRestantesRefresh > 1 && (
          <p className="text-[11px] text-muted-foreground mt-1">
            Conexão OAuth (modo Testing): renovação recomendada em{' '}
            <strong>{diasRestantesRefresh} dias</strong>.
          </p>
        )}
      </CardHeader>

      <CardContent className="space-y-3">
        {/* Filtros */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <IconSearch className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  setPageToken(undefined);
                  setBuscaAplicada(busca.trim());
                }
              }}
              placeholder="Buscar nas conversas (pressione Enter)..."
              className="h-8 pl-8 text-xs"
            />
          </div>
          <Button
            type="button"
            variant={apenasNaoLidas ? 'default' : 'outline'}
            size="sm"
            className="h-8 text-xs"
            onClick={() => {
              setPageToken(undefined);
              setApenasNaoLidas((prev) => !prev);
            }}
          >
            Apenas não lidas
          </Button>
        </div>

        {/* Master-detail responsivo (38% lista / 62% visualizador) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Coluna Esquerda: Lista de Threads */}
          <div className="lg:col-span-5 rounded-md border border-border overflow-hidden flex flex-col max-h-[560px]">
            <div className="overflow-y-auto divide-y divide-border flex-1">
              {carregandoThreads && threadsAcumuladas.length === 0 ? (
                <div className="p-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                  <IconLoader2 className="size-4 animate-spin" />
                  Carregando conversas...
                </div>
              ) : threadsAcumuladas.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  Nenhuma conversa encontrada para {emailCliente}.
                </div>
              ) : (
                threadsAcumuladas.map((thread) => {
                  const selecionada = thread.id === threadSelecionadaId;
                  return (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => setThreadSelecionadaId(thread.id)}
                      className={cn(
                        'w-full text-left p-3 transition-colors hover:bg-muted/50 cursor-pointer space-y-1',
                        selecionada && 'bg-primary/10 hover:bg-primary/15',
                        thread.nao_lida && 'border-l-2 border-l-primary'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            'text-xs truncate',
                            thread.nao_lida
                              ? 'font-semibold text-foreground'
                              : 'font-medium text-muted-foreground'
                          )}
                        >
                          {extrairNomeRemetente(thread.de)}
                        </span>
                        <span className="text-[10px] text-muted-foreground shrink-0">
                          {formatarDataCurtaEmail(thread.data)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={cn(
                            'text-xs truncate',
                            thread.nao_lida
                              ? 'font-semibold text-foreground'
                              : 'text-foreground'
                          )}
                        >
                          {thread.assunto || '(Sem assunto)'}
                        </p>
                        {thread.tem_anexo && (
                          <IconPaperclip className="size-3.5 text-muted-foreground shrink-0" />
                        )}
                      </div>
                      {thread.snippet && (
                        <p className="text-[11px] text-muted-foreground line-clamp-2">
                          {thread.snippet}
                        </p>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {respostaThreads?.next_page_token && (
              <div className="p-2 border-t border-border bg-muted/20 text-center">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs w-full"
                  onClick={() =>
                    setPageToken(respostaThreads.next_page_token ?? undefined)
                  }
                  disabled={atualizandoThreads}
                >
                  Carregar mais
                </Button>
              </div>
            )}
          </div>

          {/* Coluna Direita: Visualizador da Thread + Resposta Inline */}
          <div className="lg:col-span-7 rounded-md border border-border p-4 space-y-4 min-h-[380px]">
            {!threadSelecionadaId ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 text-muted-foreground gap-2">
                <IconMailOpened className="size-8 opacity-50" />
                <p className="text-sm font-medium text-foreground">
                  Selecione uma conversa à esquerda
                </p>
                <p className="text-xs max-w-xs">
                  Ou clique em &ldquo;Novo E-mail&rdquo; para iniciar uma conversa com{' '}
                  {emailCliente}.
                </p>
              </div>
            ) : carregandoDetalhe ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <IconLoader2 className="size-4 animate-spin" />
                Carregando mensagens da thread...
              </div>
            ) : !detalheThread ? (
              <div className="py-12 text-center text-xs text-muted-foreground">
                Não foi possível carregar os detalhes desta thread.
              </div>
            ) : (
              <>
                {/* Cabeçalho da Thread */}
                <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-border">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-foreground break-words">
                      {detalheThread.assunto || '(Sem assunto)'}
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      {detalheThread.mensagens.length}{' '}
                      {detalheThread.mensagens.length === 1
                        ? 'mensagem'
                        : 'mensagens'}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs gap-1"
                    onClick={lidarComToggleLeitura}
                    disabled={alterandoLeitura}
                  >
                    {detalheThread.nao_lida ? (
                      <>
                        <IconMailOpened className="size-3.5" />
                        Marcar como lida
                      </>
                    ) : (
                      <>
                        <IconMail className="size-3.5" />
                        Marcar como não lida
                      </>
                    )}
                  </Button>
                </div>

                {/* Lista de Mensagens Colapsáveis */}
                <div className="space-y-3">
                  {detalheThread.mensagens.map((msg) => {
                    const aberta = Boolean(mensagensExpandidas[msg.id]);
                    return (
                      <div
                        key={msg.id}
                        className="rounded-md border border-border/80 bg-muted/15 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setMensagensExpandidas((prev) => ({
                              ...prev,
                              [msg.id]: !prev[msg.id],
                            }))
                          }
                          className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-muted/40 transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-foreground truncate">
                              {extrairNomeRemetente(msg.de)}
                            </p>
                            <p className="text-[11px] text-muted-foreground truncate">
                              Para: {msg.para}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[11px] text-muted-foreground">
                              {formatarDataCurtaEmail(msg.data)}
                            </span>
                            {aberta ? (
                              <IconChevronUp className="size-3.5 text-muted-foreground" />
                            ) : (
                              <IconChevronDown className="size-3.5 text-muted-foreground" />
                            )}
                          </div>
                        </button>

                        {aberta && (
                          <div className="px-3 pb-3 pt-1 space-y-3 border-t border-border/60">
                            <LeitorEmailSeguro
                              html={msg.corpo_html}
                              textoAlternativo={msg.corpo_texto}
                              titulo={`E-mail: ${msg.assunto || detalheThread.assunto}`}
                            />

                            {msg.anexos && msg.anexos.length > 0 && (
                              <div className="space-y-1.5">
                                <span className="text-[11px] font-medium text-muted-foreground block">
                                  Anexos ({msg.anexos.length})
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                  {msg.anexos.map((anexo) => (
                                    <Button
                                      key={anexo.attachmentId}
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      className="h-7 text-xs gap-1.5"
                                      disabled={baixandoAnexo}
                                      onClick={() =>
                                        lidarComDownloadAnexo(msg.id, anexo)
                                      }
                                    >
                                      <IconDownload className="size-3.5" />
                                      <span className="max-w-[180px] truncate">
                                        {anexo.filename}
                                      </span>
                                    </Button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Compositor de Resposta Inline */}
                <div className="pt-3 border-t border-border space-y-2">
                  <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    Responder na thread
                  </h4>
                  <CompositorEmail
                    modo="resposta"
                    chaveRascunho={chaveRascunhoResposta}
                    templatesEmail={templates}
                    contextoInterpolacao={contextoInterpolacao}
                    contratosDisponiveis={contratosProjeto}
                    enviando={enviandoResposta}
                    aoEnviar={async (dados) => {
                      try {
                        await responderThread({
                          corpo_html: dados.corpoHtml,
                          cc: dados.cc,
                          projeto_id: projetoId,
                          cliente_id: clienteId,
                          contrato_id: dados.contratoId,
                          anexos: dados.anexos,
                        });
                        toast.success('Resposta enviada na thread.');
                      } catch (err) {
                        if (ehErroReauthGmail(err)) {
                          setReauthNecessaria(true);
                        }
                        toast.error(
                          err instanceof Error
                            ? err.message
                            : 'Não foi possível enviar a resposta.'
                        );
                        throw err;
                      }
                    }}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </CardContent>

      {/* Modal Novo E-mail */}
      <Dialog open={modalNovoAberto} onOpenChange={setModalNovoAberto}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <IconMail className="size-5 text-primary" />
              Novo E-mail
            </DialogTitle>
            <DialogDescription>
              Envie um e-mail pelo seu Gmail conectado com suporte a templates e anexo
              do contrato em PDF.
            </DialogDescription>
          </DialogHeader>
          <CompositorEmail
            modo="novo"
            chaveRascunho={chaveRascunhoNovo}
            paraInicial={emailCliente}
            templatesEmail={templates}
            contextoInterpolacao={contextoInterpolacao}
            contratosDisponiveis={contratosProjeto}
            enviando={enviandoNovo}
            aoCancelar={() => setModalNovoAberto(false)}
            aoEnviar={async (dados) => {
              try {
                await enviarEmail({
                  para: dados.para,
                  cc: dados.cc,
                  assunto: dados.assunto,
                  corpo_html: dados.corpoHtml,
                  projeto_id: projetoId,
                  cliente_id: clienteId,
                  contrato_id: dados.contratoId,
                  anexos: dados.anexos,
                });
                toast.success('E-mail enviado com sucesso.');
                setModalNovoAberto(false);
              } catch (err) {
                if (ehErroReauthGmail(err)) {
                  setReauthNecessaria(true);
                }
                toast.error(
                  err instanceof Error
                    ? err.message
                    : 'Não foi possível enviar o e-mail.'
                );
                throw err;
              }
            }}
          />
        </DialogContent>
      </Dialog>
    </Card>
  );
}
