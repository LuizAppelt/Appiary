import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  IconAlertTriangle,
  IconBrandGithub,
  IconCheck,
  IconChevronDown,
  IconChevronUp,
  IconClock,
  IconExternalLink,
  IconKey,
  IconLoader2,
  IconMail,
  IconPlugConnected,
  IconPlugConnectedX,
  IconShieldLock,
} from '@tabler/icons-react';
import { toast } from 'sonner';
import { Button } from '@/componentes/base/botao';
import { Input } from '@/componentes/ui/campo-texto';
import { Label } from '@/componentes/ui/rotulo';
import {
  useConectarGithub,
  useDesconectarGithub,
  useStatusIntegracoes,
} from '@/lib/integracoes/hooks/use-github';
import {
  useDesconectarGmail,
  useIniciarAuthGmail,
} from '@/lib/integracoes/hooks/use-gmail';
import { calcularDiasRestantesRefreshGmail } from '@/lib/integracoes/cliente-gmail';

const PERMISSOES_MINIMAS_PAT = [
  { escopo: 'Issues', nivel: 'Read and write' },
  { escopo: 'Pull requests', nivel: 'Read-only' },
  { escopo: 'Contents', nivel: 'Read-only' },
  { escopo: 'Metadata', nivel: 'Read-only (obrigatório)' },
  { escopo: 'Webhooks', nivel: 'Read and write' },
];

function CartaoIntegracaoGmail() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: status, isLoading: carregandoStatus, refetch } =
    useStatusIntegracoes();
  const { mutateAsync: iniciarAuth, isPending: conectando } =
    useIniciarAuthGmail();
  const { mutateAsync: desconectar, isPending: desconectando } =
    useDesconectarGmail();

  const gmail = status?.gmail as
    | (NonNullable<typeof status>['gmail'] & {
        conta_externa?: string | null;
        refresh_emitido_em?: string | null;
      })
    | undefined;
  const conectado = Boolean(gmail?.conectado);
  const expirado = gmail?.status === 'expirado';
  const contaGmail = gmail?.conta_externa || gmail?.email || null;
  const diasRestantes = calcularDiasRestantesRefreshGmail(gmail);

  useEffect(() => {
    const retornoGmail = searchParams.get('gmail');
    if (retornoGmail === 'conectado') {
      toast.success('Conta Gmail conectada com sucesso via Google OAuth 2.0.');
      void refetch();
      const proximo = new URLSearchParams(searchParams);
      proximo.delete('gmail');
      setSearchParams(proximo, { replace: true });
    }
  }, [searchParams, setSearchParams, refetch]);

  const lidarComConectar = async () => {
    try {
      const { url } = await iniciarAuth();
      window.location.href = url;
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Não foi possível iniciar a autenticação com o Google.'
      );
    }
  };

  const lidarComDesconectar = async () => {
    try {
      await desconectar();
      toast.success('Conta Gmail desconectada.');
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Erro ao desconectar a conta Gmail.'
      );
    }
  };

  return (
    <div className="rounded-lg border border-border bg-card p-5 flex flex-col justify-between gap-4">
      <div className="space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-lg bg-muted flex items-center justify-center text-foreground shrink-0">
              <IconMail className="size-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">Gmail</h3>
              <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                Envio Direto ao Cliente
              </span>
            </div>
          </div>

          {carregandoStatus ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              <IconLoader2 className="size-3 animate-spin" />
              Verificando
            </span>
          ) : expirado ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
              <IconAlertTriangle className="size-3" />
              Expirado
            </span>
          ) : conectado ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              <IconCheck className="size-3" />
              Conectado{contaGmail ? ` · ${contaGmail}` : ''}
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              Desconectado
            </span>
          )}
        </div>

        <p className="text-xs text-muted-foreground leading-relaxed">
          Envie e-mails, templates personalizados e contratos em PDF com 1 clique
          direto das páginas de Cliente e Projeto, sem sair do Appiary e sem expor
          sua caixa de entrada pessoal.
        </p>

        <ul className="space-y-1 text-xs text-muted-foreground">
          <li className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-primary/70 shrink-0" />
            <span>OAuth 2.0 server-side com renovação automática de tokens</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-primary/70 shrink-0" />
            <span>Privacidade: sua caixa de entrada pessoal não é listada no app</span>
          </li>
          <li className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-primary/70 shrink-0" />
            <span>Templates de e-mail interpolados e anexo de contrato em PDF</span>
          </li>
        </ul>

        {/* Contador da janela de 7 dias (Modo Testing do Google Cloud) */}
        <div className="rounded-md border border-border/80 bg-muted/25 px-3 py-2 text-[11px] text-muted-foreground flex items-start gap-2">
          <IconClock className="size-3.5 text-primary shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-foreground">
              Google OAuth — Modo Testing (janela de 7 dias)
            </p>
            <p className="mt-0.5">
              {conectado && diasRestantes !== null
                ? diasRestantes <= 1
                  ? 'Sua autorização vence em menos de 1 dia. Clique em Renovar conexão para continuar sem interrupções.'
                  : `Janela atual do refresh token: aproximadamente ${diasRestantes} dia(s) restante(s).`
                : 'Apps em modo Testing (R$ 0, sem auditoria CASA) renovam a autorização a cada 7 dias com 1 clique.'}
            </p>
          </div>
        </div>
      </div>

      <div className="pt-2 border-t border-border/60 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">
          {conectado
            ? `Status: Conectado${contaGmail ? ` (${contaGmail})` : ''}`
            : 'Status: Desconectado'}
        </span>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant={conectado && !expirado ? 'outline' : 'default'}
            size="sm"
            onClick={lidarComConectar}
            disabled={conectando}
            className="gap-1.5"
          >
            {conectando ? (
              <IconLoader2 className="size-3.5 animate-spin" />
            ) : (
              <IconPlugConnected className="size-3.5" />
            )}
            {expirado
              ? 'Renovar conexão'
              : conectado
                ? 'Reconectar'
                : 'Conectar Gmail'}
          </Button>

          {conectado && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={lidarComDesconectar}
              disabled={desconectando}
              className="gap-1.5 text-destructive hover:text-destructive"
            >
              {desconectando ? (
                <IconLoader2 className="size-3.5 animate-spin" />
              ) : (
                <IconPlugConnectedX className="size-3.5" />
              )}
              Desconectar
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function CartaoIntegracaoGithub() {
  const { data: status, isLoading: carregandoStatus } = useStatusIntegracoes();
  const { mutateAsync: conectar, isPending: conectando } = useConectarGithub();
  const { mutateAsync: desconectar, isPending: desconectando } =
    useDesconectarGithub();

  const [tokenPat, setTokenPat] = useState('');
  const [guiaAberto, setGuiaAberto] = useState(false);

  const github = status?.github;
  const conectado = Boolean(github?.conectado);
  const usuarioGithub =
    github?.conta_externa || github?.usuario || github?.login || null;

  const lidarComConectar = async (e: FormEvent) => {
    e.preventDefault();
    const limpo = tokenPat.trim();
    if (!limpo) {
      toast.error('Cole seu Fine-grained Personal Access Token do GitHub.');
      return;
    }

    try {
      const resp = await conectar({ token: limpo, tipo: 'pat' });
      setTokenPat('');
      const loginConectado = resp.conta_externa || resp.usuario;
      toast.success(
        loginConectado
          ? `GitHub conectado como @${loginConectado}.`
          : 'GitHub conectado com sucesso.'
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Não foi possível validar o token no GitHub.'
      );
    }
  };

  const lidarComDesconectar = async () => {
    try {
      await desconectar();
      toast.success('Conta GitHub desconectada.');
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Erro ao desconectar a conta GitHub.'
      );
    }
  };

  return (
    <div className="rounded-lg border border-border bg-card p-5 flex flex-col justify-between gap-4">
      <div className="space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-lg bg-muted flex items-center justify-center text-foreground shrink-0">
              <IconBrandGithub className="size-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">GitHub</h3>
              <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                Etapa 3 · Sincronização de Código
              </span>
            </div>
          </div>

          {carregandoStatus ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              <IconLoader2 className="size-3 animate-spin" />
              Verificando
            </span>
          ) : conectado ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              <IconCheck className="size-3" />
              Conectado{usuarioGithub ? ` como @${usuarioGithub}` : ''}
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              Desconectado
            </span>
          )}
        </div>

        <p className="text-xs text-muted-foreground leading-relaxed">
          Sincronize repositórios com seus projetos FMS para acompanhar Issues,
          Pull Requests, commits e atualizar tarefas automaticamente via webhooks.
        </p>

        <form onSubmit={lidarComConectar} className="space-y-2.5">
          <div className="space-y-1.5">
            <Label htmlFor="github-pat-input" className="text-xs flex items-center gap-1.5">
              <IconKey className="size-3.5 text-primary" />
              Fine-grained Personal Access Token (PAT)
            </Label>
            <div className="flex gap-2">
              <Input
                id="github-pat-input"
                type="password"
                value={tokenPat}
                onChange={(e) => setTokenPat(e.target.value)}
                placeholder={
                  conectado
                    ? 'Cole um novo token para substituir o atual...'
                    : 'github_pat_...'
                }
                autoComplete="off"
                className="h-9 text-xs font-mono"
                disabled={conectando}
              />
              <Button
                type="submit"
                size="sm"
                className="h-9 shrink-0 gap-1.5"
                disabled={conectando || !tokenPat.trim()}
              >
                {conectando ? (
                  <IconLoader2 className="size-3.5 animate-spin" />
                ) : (
                  <IconPlugConnected className="size-3.5" />
                )}
                {conectado ? 'Atualizar' : 'Conectar'}
              </Button>
            </div>
          </div>
        </form>

        {/* Guia colapsável de permissões mínimas */}
        <div className="rounded-md border border-border/80 bg-muted/25">
          <button
            type="button"
            onClick={() => setGuiaAberto((prev) => !prev)}
            className="w-full px-3 py-2 flex items-center justify-between text-xs font-medium text-foreground hover:bg-muted/40 transition-colors cursor-pointer"
          >
            <span>Permissões mínimas do Fine-grained PAT</span>
            {guiaAberto ? (
              <IconChevronUp className="size-3.5 text-muted-foreground" />
            ) : (
              <IconChevronDown className="size-3.5 text-muted-foreground" />
            )}
          </button>

          {guiaAberto && (
            <div className="px-3 pb-3 pt-1 space-y-2 border-t border-border/60 text-xs text-muted-foreground">
              <p>
                No GitHub, acesse{' '}
                <a
                  href="https://github.com/settings/personal-access-tokens/new"
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary hover:underline inline-flex items-center gap-0.5 font-medium"
                >
                  Settings → Developer settings → Fine-grained tokens
                  <IconExternalLink className="size-3" />
                </a>{' '}
                e conceda em <strong>Repository permissions</strong>:
              </p>
              <ul className="space-y-1">
                {PERMISSOES_MINIMAS_PAT.map((item) => (
                  <li
                    key={item.escopo}
                    className="flex items-center justify-between gap-2 rounded bg-background/70 px-2 py-1 border border-border/50"
                  >
                    <span className="font-medium text-foreground">
                      {item.escopo}
                    </span>
                    <span className="text-[11px] font-mono text-muted-foreground">
                      {item.nivel}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">
          {conectado
            ? `Status: Conectado como @${usuarioGithub ?? 'github'}`
            : 'Status: Desconectado'}
        </span>
        {conectado && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={lidarComDesconectar}
            disabled={desconectando}
            className="gap-1.5 text-destructive hover:text-destructive"
          >
            {desconectando ? (
              <IconLoader2 className="size-3.5 animate-spin" />
            ) : (
              <IconPlugConnectedX className="size-3.5" />
            )}
            Desconectar
          </Button>
        )}
      </div>
    </div>
  );
}

export function AbaIntegracoes() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <IconPlugConnected className="size-5 text-primary" />
          Integrações Externas
        </h2>
        <p className="text-xs text-muted-foreground">
          Conecte suas ferramentas de desenvolvimento e comunicação para centralizar projetos,
          código e e-mails de clientes no SGDI Freela.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <CartaoIntegracaoGithub />

        <CartaoIntegracaoGmail />
      </div>

      <div className="rounded-lg border border-border bg-muted/30 p-3.5 flex items-start gap-2.5 text-xs text-muted-foreground">
        <IconShieldLock className="size-4 text-primary shrink-0 mt-0.5" />
        <p>
          Todas as credenciais de integrações são armazenadas exclusivamente no servidor
          (<code className="text-foreground">api_sgdi/</code>) cifradas em repouso com{' '}
          <strong className="text-foreground">AES-256-GCM</strong> e isoladas por usuário autenticado.
        </p>
      </div>
    </div>
  );
}
