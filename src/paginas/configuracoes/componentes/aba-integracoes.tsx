import {
  IconBrandGithub,
  IconMail,
  IconPlugConnected,
  IconShieldLock,
} from '@tabler/icons-react';
import { Button } from '@/componentes/base/botao';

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
        <CartaoIntegracaoPlaceholder
          titulo="GitHub"
          etapa="Etapa 3 · Sincronização de Código"
          descricao="Sincronize repositórios com seus projetos FMS para acompanhar Issues, Pull Requests, commits e atualizar tarefas automaticamente via webhooks."
          recursos={[
            'Conexão segura via Fine-grained PAT ou OAuth',
            'Sync bidirecional de Issues e tarefas do Kanban',
            'Webhooks assinados (HMAC-SHA256) com fechamento automático',
          ]}
          icone={<IconBrandGithub className="size-5" />}
        />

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
