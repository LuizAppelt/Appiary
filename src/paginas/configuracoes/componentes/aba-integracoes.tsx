import { useState, type FormEvent } from 'react';
import {
  IconBrandGithub,
  IconCheck,
  IconChevronDown,
  IconChevronUp,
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

const PERMISSOES_MINIMAS_PAT = [
  { escopo: 'Issues', nivel: 'Read and write' },
  { escopo: 'Pull requests', nivel: 'Read-only' },
  { escopo: 'Contents', nivel: 'Read-only' },
  { escopo: 'Metadata', nivel: 'Read-only (obrigatório)' },
  { escopo: 'Webhooks', nivel: 'Read and write' },
];

interface CartaoIntegracaoProps {
  titulo: string;
  etapa: string;
  descricao: string;
  recursos: string[];
  icone: React.ReactNode;
}

function CartaoIntegracaoPlaceholder({
  titulo,
  etapa,
  descricao,
  recursos,
  icone,
}: CartaoIntegracaoProps) {
  return (
    <div className="rounded-lg border border-border bg-card p-5 flex flex-col justify-between gap-4">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-lg bg-muted flex items-center justify-center text-foreground shrink-0">
              {icone}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">{titulo}</h3>
              <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {etapa}
              </span>
            </div>
          </div>
          <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
            Em breve
          </span>
        </div>

        <p className="text-xs text-muted-foreground leading-relaxed">{descricao}</p>

        <ul className="space-y-1 text-xs text-muted-foreground">
          {recursos.map((recurso) => (
            <li key={recurso} className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-primary/70 shrink-0" />
              <span>{recurso}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">Status: Desconectado</span>
        <Button variant="outline" size="sm" disabled>
          Conectar em breve
        </Button>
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

        <CartaoIntegracaoPlaceholder
          titulo="Gmail"
          etapa="Etapa 4 · Central de E-mails"
          descricao="Vincule threads de e-mail diretamente a clientes e projetos e envie contratos em PDF com 1 clique sem sair do workspace."
          recursos={[
            'Autenticação OAuth 2.0 server-side com renovação automática',
            'Central de e-mails embutida por Cliente e Projeto',
            'Envio de contratos em PDF direto do editor',
          ]}
          icone={<IconMail className="size-5" />}
        />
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
