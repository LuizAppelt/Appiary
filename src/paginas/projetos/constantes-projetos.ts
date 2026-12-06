import type {
  StatusProjeto,
  TipoCobrancaProjeto,
} from '@/integracoes/firebase/tipos';

export const STATUS_PROJETO_OPCOES: ReadonlyArray<{
  valor: StatusProjeto;
  label: string;
}> = [
  { valor: 'lead', label: 'Lead' },
  { valor: 'proposta', label: 'Proposta' },
  { valor: 'em_andamento', label: 'Em andamento' },
  { valor: 'revisao', label: 'Em revisão' },
  { valor: 'pausado', label: 'Pausado' },
  { valor: 'concluido', label: 'Concluído' },
  { valor: 'cancelado', label: 'Cancelado' },
];

export const LABEL_STATUS_PROJETO: Record<StatusProjeto, string> = {
  lead: 'Lead',
  proposta: 'Proposta',
  em_andamento: 'Em andamento',
  revisao: 'Em revisão',
  pausado: 'Pausado',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
};

export const LABEL_TIPO_COBRANCA: Record<TipoCobrancaProjeto, string> = {
  fixo: 'Valor fixo',
  hora: 'Por hora',
  recorrente: 'Recorrente mensal',
};
