import { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useDataProvider } from '@/lib/provedor-dados';
import type { CartaoComResponsavel, Projeto } from '@/lib/provedor-dados/tipos';
import { CentralEmails } from '@/componentes/emails/CentralEmails';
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
  const { useProjeto, useCards, useCliente, useContratos } = useDataProvider();

  const { data: projetoCarregado } = useProjeto(projetoProp ? '' : projetoId);
  const { data: todosCartoes = [] } = useCards();

  const projeto = projetoProp ?? projetoCarregado ?? null;
  const { data: clienteProjeto } = useCliente(projeto?.id_cliente ?? '');
  const { data: contratosProjeto = [] } = useContratos(
    projeto?.id ? { idProjeto: projeto.id } : undefined
  );

  const cartoes = useMemo(() => {
    if (cartoesProp) return cartoesProp;
    if (!projeto?.id) return [];
    return todosCartoes.filter((c) => c.id_projeto === projeto.id);
  }, [cartoesProp, projeto?.id, todosCartoes]);

  return (
    <div className="space-y-4">
      {/* Painel GitHub & Progresso — Etapa 3 */}
      {projeto && <PainelProgressoGithub projeto={projeto} cartoes={cartoes} />}

      {/* Central de E-mails Gmail — Etapa 4 */}
      {projeto && (
        <CentralEmails
          projetoId={projeto.id}
          clienteId={projeto.id_cliente ?? undefined}
          emailCliente={clienteProjeto?.email ?? null}
          cliente={clienteProjeto ?? null}
          projeto={projeto}
          contratosProjeto={contratosProjeto}
        />
      )}
    </div>
  );
}
