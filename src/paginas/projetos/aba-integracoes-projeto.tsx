import { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { IconMail, IconSparkles } from '@tabler/icons-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/componentes/ui/cartao';
import { Badge } from '@/componentes/ui/emblema';
import { useDataProvider } from '@/lib/provedor-dados';
import type { CartaoComResponsavel, Projeto } from '@/lib/provedor-dados/tipos';
import { PainelProgressoGithub } from './componentes/painel-progresso-github';

export interface AbaIntegracoesProjetoProps {
  projeto?: Projeto;
  cartoes?: CartaoComResponsavel[];
}

export function AbaIntegracoesProjeto({
  projeto: projetoProp,
  cartoes: cartoesProp,
}: AbaIntegracoesProjetoProps = {}) {
  const { projetoId = '' } = useParams<{ projetoId: string }>();
  const { useProjeto, useCards } = useDataProvider();

  const { data: projetoCarregado } = useProjeto(projetoProp ? '' : projetoId);
  const { data: todosCartoes = [] } = useCards();

  const projeto = projetoProp ?? projetoCarregado ?? null;
  const cartoes = useMemo(() => {
    if (cartoesProp) return cartoesProp;
    if (!projeto?.id) return [];
    return todosCartoes.filter((c) => c.id_projeto === projeto.id);
  }, [cartoesProp, projeto?.id, todosCartoes]);

  return (
    <div className="space-y-4">
      {/* Painel GitHub & Progresso — Etapa 3 */}
      {projeto && <PainelProgressoGithub projeto={projeto} cartoes={cartoes} />}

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
