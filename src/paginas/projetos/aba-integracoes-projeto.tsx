import { IconBrandGithub, IconMail, IconSparkles } from '@tabler/icons-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/componentes/ui/cartao';
import { Badge } from '@/componentes/ui/emblema';

export function AbaIntegracoesProjeto() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* Slot GitHub — Etapa 3 */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base flex items-center gap-2">
              <IconBrandGithub className="size-5 text-foreground" />
              Integração GitHub
            </CardTitle>
            <Badge variant="secondary">Etapa 3</Badge>
          </div>
          <CardDescription>
            Sincronização bidirecional de issues, Pull Requests e commits com o Kanban do projeto.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="fms-slot-futuro" style={{ padding: '1.75rem 1.25rem' }}>
            <IconSparkles className="size-7 text-primary opacity-80" />
            <p className="text-xs text-muted-foreground">
              Em breve você poderá vincular um repositório GitHub a este projeto,
              acompanhar PRs em tempo real e atualizar cards automaticamente via webhook.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Slot E-mails Gmail — Etapa 4 */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base flex items-center gap-2">
              <IconMail className="size-5 text-primary" />
              Central de E-mails Gmail
            </CardTitle>
            <Badge variant="secondary">Etapa 4</Badge>
          </div>
          <CardDescription>
            Threads do cliente vinculadas ao contexto do projeto e envio de contratos em PDF com 1 clique.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="fms-slot-futuro" style={{ padding: '1.75rem 1.25rem' }}>
            <IconSparkles className="size-7 text-primary opacity-80" />
            <p className="text-xs text-muted-foreground">
              Em breve você poderá ler, responder e anexar contratos gerados em PDF
              diretamente no Hub do Projeto sem sair do SGDI Freela.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
