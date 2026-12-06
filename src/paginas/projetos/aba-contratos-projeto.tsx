import { Link } from 'react-router-dom';
import { IconFileDescription, IconPlus } from '@tabler/icons-react';
import { Button } from '@/componentes/base/botao';
import { useDataProvider } from '@/lib/provedor-dados';
import { formatarMoedaBRL } from '@/lib/rentabilidade';
import { formatarDataBR } from '@/lib/interpolador-template';
import type { Projeto } from '@/lib/provedor-dados/tipos';
import type { StatusContrato } from '@/integracoes/firebase/tipos';

const LABEL_STATUS_CONTRATO: Record<StatusContrato, string> = {
  rascunho: 'Rascunho',
  enviado: 'Enviado',
  visualizado: 'Visualizado',
  assinado: 'Assinado',
  recusado: 'Recusado',
  cancelado: 'Cancelado',
};

export interface AbaContratosProjetoProps {
  projeto: Projeto;
}

export function AbaContratosProjeto({ projeto }: AbaContratosProjetoProps) {
  const { useContratos } = useDataProvider();
  const { data: contratos = [], isLoading } = useContratos({
    idProjeto: projeto.id,
  });

  const urlNovoContrato = `/contratos/novo?projetoId=${encodeURIComponent(
    projeto.id
  )}&clienteId=${encodeURIComponent(projeto.id_cliente)}`;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
          Contratos vinculados ({contratos.length})
        </h3>
        <Link to={urlNovoContrato}>
          <Button size="sm" className="gap-1.5">
            <IconPlus className="size-4" />
            Novo Contrato
          </Button>
        </Link>
      </div>

      {isLoading ? (
        <div className="h-32 rounded-lg border bg-card animate-pulse" />
      ) : contratos.length === 0 ? (
        <div className="fms-empty-state">
          <IconFileDescription className="size-9 text-muted-foreground opacity-60" />
          <div>
            <p className="text-sm font-semibold">
              Nenhum contrato vinculado a este projeto
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Crie um contrato já preenchido com os dados do projeto e do cliente.
            </p>
          </div>
          <Link to={urlNovoContrato}>
            <Button size="sm" className="gap-1.5">
              <IconPlus className="size-4" />
              Gerar contrato agora
            </Button>
          </Link>
        </div>
      ) : (
        <div className="fms-table-wrap">
          <table className="fms-table">
            <thead>
              <tr>
                <th>Título</th>
                <th>Status</th>
                <th>Valor</th>
                <th>Criado em</th>
                <th className="text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {contratos.map((contrato) => (
                <tr key={contrato.id}>
                  <td className="font-medium">{contrato.titulo}</td>
                  <td>
                    <span className="fms-proj-status-badge">
                      {LABEL_STATUS_CONTRATO[contrato.status] ??
                        contrato.status}
                    </span>
                  </td>
                  <td>{formatarMoedaBRL(contrato.valor)}</td>
                  <td className="text-muted-foreground">
                    {formatarDataBR(contrato.criado_em) ?? '—'}
                  </td>
                  <td className="text-right">
                    <Link to={`/contratos/${contrato.id}`}>
                      <Button variant="outline" size="sm">
                        Abrir contrato
                      </Button>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
