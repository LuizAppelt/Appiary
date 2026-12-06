import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  IconAlertTriangle,
  IconCheck,
  IconChevronDown,
  IconChevronUp,
  IconHistory,
  IconLoader2,
  IconMail,
  IconPlugConnected,
  IconSettings,
} from '@tabler/icons-react';
import { toast } from 'sonner';
import { Button } from '@/componentes/base/botao';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/componentes/ui/cartao';
import { useDataProvider } from '@/lib/provedor-dados';
import { useStatusIntegracoes } from '@/lib/integracoes/hooks/use-github';
import {
  useEnviarEmailGmail,
  useIniciarAuthGmail,
} from '@/lib/integracoes/hooks/use-gmail';
import {
  calcularDiasRestantesRefreshGmail,
  ehErroReauthGmail,
} from '@/lib/integracoes/cliente-gmail';
import type { ContextoInterpolacaoTemplate } from '@/lib/interpolador-template';
import type { Cliente, Contrato, Projeto } from '@/lib/provedor-dados/tipos';
import {
  CompositorGmailDireto,
  type DadosEnvioGmailDireto,
} from './CompositorGmailDireto';

export interface CentralEmailsProps {
  clienteId?: string;
  projetoId?: string;
  emailCliente?: string | null;
  cliente?: Cliente | null;
  projeto?: Projeto | null;
  contratosProjeto?: Contrato[];
}

interface RegistroEnvioLocal {
  id: string;
  para: string;
  assunto: string;
  enviadoEm: string;
  totalAnexos: number;
}

function chaveHistoricoLocal(clienteId?: string, projetoId?: string): string {
  return `appiary-gmail-enviados-v1:${clienteId ?? 'sem-cliente'}:${projetoId ?? 'geral'}`;
}

function carregarHistoricoLocal(chave: string): RegistroEnvioLocal[] {
  try {
    const bruto = localStorage.getItem(chave);
    if (!bruto) return [];
    const parsed = JSON.parse(bruto);
    return Array.isArray(parsed) ? (parsed as RegistroEnvioLocal[]) : [];
  } catch {
    return [];
  }
}

function salvarHistoricoLocal(chave: string, itens: RegistroEnvioLocal[]): void {
  try {
    localStorage.setItem(chave, JSON.stringify(itens.slice(0, 15)));
  } catch {
    // Ignorar erros de quota
  }
}

function formatarDataEnvio(iso: string): string {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return '';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(parsed));
}

export function CentralEmails({
  clienteId,
  projetoId,
  emailCliente,
  cliente,
  projeto,
  contratosProjeto = [],
}: CentralEmailsProps) {
  const { useTemplates, useCurrentUser } = useDataProvider();
  const { data: templates = [] } = useTemplates({ tipo: 'email' });
  const { data: perfil } = useCurrentUser();

  const { data: statusIntegracoes, isLoading: carregandoStatus } =
    useStatusIntegracoes();
  const { mutateAsync: iniciarAuthGmail, isPending: iniciandoAuth } =
    useIniciarAuthGmail();
  const { mutateAsync: enviarEmail, isPending: enviando } =
    useEnviarEmailGmail();

  const gmailStatus = statusIntegracoes?.gmail as
    | (NonNullable<typeof statusIntegracoes>['gmail'] & {
        conta_externa?: string | null;
        refresh_emitido_em?: string | null;
      })
    | undefined;

  const gmailConectado = Boolean(gmailStatus?.conectado);
  const gmailExpirado = gmailStatus?.status === 'expirado';
  const contaGmail = gmailStatus?.conta_externa || gmailStatus?.email || null;
  const diasRestantesRefresh = calcularDiasRestantesRefreshGmail(gmailStatus);

  const [reauthNecessaria, setReauthNecessaria] = useState(false);
  const [historicoAberto, setHistoricoAberto] = useState(false);

  const chaveHist = useMemo(
    () => chaveHistoricoLocal(clienteId, projetoId),
    [clienteId, projetoId]
  );
  const [enviadosLocais, setEnviadosLocais] = useState<RegistroEnvioLocal[]>(() =>
    carregarHistoricoLocal(chaveHist)
  );

  const contextoInterpolacao = useMemo<ContextoInterpolacaoTemplate>(
    () => ({
      cliente: cliente ?? undefined,
      projeto: projeto ?? undefined,
      prestador: perfil
        ? {
            nome: perfil.nome_completo || perfil.full_name || undefined,
            email: perfil.email || undefined,
            razao_social: perfil.razao_social || undefined,
            documento: perfil.documento || undefined,
            telefone: perfil.telefone || undefined,
            endereco: perfil.endereco || undefined,
            chave_pix: perfil.chave_pix || undefined,
          }
        : undefined,
    }),
    [cliente, projeto, perfil]
  );

  const lidarComConectarGmail = async () => {
    try {
      const { url } = await iniciarAuthGmail();
      window.location.href = url;
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Não foi possível iniciar a conexão com o Gmail.'
      );
    }
  };

  const lidarComEnviar = async (dados: DadosEnvioGmailDireto) => {
    try {
      await enviarEmail({
        para: dados.para,
        cc: dados.cc,
        bcc: dados.bcc,
        assunto: dados.assunto,
        corpo_html: dados.corpoHtml,
        cliente_id: clienteId,
        projeto_id: projetoId,
        contrato_id: dados.contratoId,
        anexos: dados.anexos,
      });

      const novoRegistro: RegistroEnvioLocal = {
        id: `${Date.now()}`,
        para: dados.para,
        assunto: dados.assunto,
        enviadoEm: new Date().toISOString(),
        totalAnexos: dados.anexos.length + (dados.contratoId ? 1 : 0),
      };
      setEnviadosLocais((anteriores) => {
        const atualizados = [novoRegistro, ...anteriores].slice(0, 15);
        salvarHistoricoLocal(chaveHist, atualizados);
        return atualizados;
      });

      setReauthNecessaria(false);
      toast.success(`E-mail enviado para ${dados.para}!`);
    } catch (err) {
      if (ehErroReauthGmail(err)) {
        setReauthNecessaria(true);
        toast.error(
          'Sua autorização do Gmail expirou. Seu rascunho foi preservado — clique em Renovar conexão.'
        );
        return;
      }
      toast.error(
        err instanceof Error ? err.message : 'Erro ao enviar o e-mail.'
      );
      throw err;
    }
  };

  if (carregandoStatus) {
    return (
      <div className="rounded-lg border border-border bg-card p-6 flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <IconLoader2 className="size-4 animate-spin" />
        Verificando conexão com o Gmail...
      </div>
    );
  }

  if (!gmailConectado) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <IconMail className="size-5" />
            </div>
            <div>
              <CardTitle className="text-base">
                Envio direto de e-mail pelo Gmail
              </CardTitle>
              <CardDescription>
                Conecte sua conta Gmail para enviar mensagens, templates e contratos em PDF direto para o cliente sem exibir sua caixa de entrada pessoal.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            onClick={lidarComConectarGmail}
            disabled={iniciandoAuth}
            className="gap-2"
          >
            {iniciandoAuth ? (
              <IconLoader2 className="size-4 animate-spin" />
            ) : (
              <IconPlugConnected className="size-4" />
            )}
            Conectar Gmail
          </Button>
          <Link to="/configuracoes">
            <Button type="button" variant="outline" className="gap-1.5">
              <IconSettings className="size-4" />
              Ir para Configurações
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  const precisaRenovar = gmailExpirado || reauthNecessaria;
  const alertaExpiracaoProxima =
    !precisaRenovar &&
    diasRestantesRefresh !== null &&
    diasRestantesRefresh <= 2;

  const chaveRascunho = `appiary-rascunho-mail:${clienteId ?? 'sem-cliente'}:${projetoId ?? 'geral'}`;

  return (
    <div className="space-y-4">
      {(precisaRenovar || alertaExpiracaoProxima) && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <IconAlertTriangle className="size-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-foreground">
                {precisaRenovar
                  ? 'Autorização do Gmail expirada'
                  : `Autorização do Gmail vence em ${diasRestantesRefresh} dia(s)`}
              </p>
              <p className="text-muted-foreground mt-0.5">
                {precisaRenovar
                  ? 'Seu rascunho está salvo. Renove a conexão com 1 clique para enviar.'
                  : 'Renove agora para manter o envio direto funcionando sem interrupções.'}
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant={precisaRenovar ? 'default' : 'outline'}
            onClick={lidarComConectarGmail}
            disabled={iniciandoAuth}
            className="gap-1.5 shrink-0"
          >
            {iniciandoAuth ? (
              <IconLoader2 className="size-3.5 animate-spin" />
            ) : (
              <IconPlugConnected className="size-3.5" />
            )}
            Renovar conexão
          </Button>
        </div>
      )}

      {/* Compositor Direto no estilo Appiary */}
      <CompositorGmailDireto
        chaveRascunho={chaveRascunho}
        contaRemetente={contaGmail}
        paraInicial={emailCliente?.trim() || cliente?.email || ''}
        nomeCliente={cliente?.nome}
        templatesEmail={templates}
        contextoInterpolacao={contextoInterpolacao}
        contratosDisponiveis={contratosProjeto}
        enviando={enviando}
        aoEnviar={lidarComEnviar}
      />

      {/* Histórico discreto apenas dos e-mails enviados por dentro do Appiary */}
      {enviadosLocais.length > 0 && (
        <div className="rounded-lg border border-border bg-card overflow-hidden">
          <button
            type="button"
            onClick={() => setHistoricoAberto((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <IconHistory className="size-4 text-primary" />
              <span>
                Enviados pelo Appiary ({enviadosLocais.length})
              </span>
            </span>
            {historicoAberto ? (
              <IconChevronUp className="size-4" />
            ) : (
              <IconChevronDown className="size-4" />
            )}
          </button>

          {historicoAberto && (
            <div className="border-t border-border divide-y divide-border">
              {enviadosLocais.map((item) => (
                <div
                  key={item.id}
                  className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <IconCheck className="size-3.5 text-emerald-500 shrink-0" />
                    <span className="font-medium text-foreground truncate">
                      {item.assunto}
                    </span>
                    <span className="text-muted-foreground truncate">
                      → {item.para}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground shrink-0">
                    {item.totalAnexos > 0 && (
                      <span>{item.totalAnexos} anexo(s)</span>
                    )}
                    <span>{formatarDataEnvio(item.enviadoEm)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
