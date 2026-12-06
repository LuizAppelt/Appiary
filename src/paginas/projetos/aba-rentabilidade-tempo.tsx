import { useMemo, useState, type FormEvent } from 'react';
import {
  IconAlertTriangle,
  IconCheck,
  IconClock,
  IconCoin,
  IconPlus,
} from '@tabler/icons-react';
import { Button } from '@/componentes/base/botao';
import { Input } from '@/componentes/ui/campo-texto';
import { Label } from '@/componentes/ui/rotulo';
import { Checkbox } from '@/componentes/ui/caixa-selecao';
import { Progress } from '@/componentes/ui/barra-progresso';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/componentes/ui/cartao';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/componentes/ui/menu-selecao';
import { useDataProvider } from '@/lib/provedor-dados';
import {
  formatarHoras,
  formatarMoedaBRL,
  type ResultadoRentabilidade,
} from '@/lib/rentabilidade';
import { formatarDataBR } from '@/lib/interpolador-template';
import type {
  CartaoComResponsavel,
  Projeto,
  RegistroTempo,
} from '@/lib/provedor-dados/tipos';
import { cn } from '@/lib/utilitarios';
import { SeloRentabilidade } from './selo-rentabilidade';

export interface AbaRentabilidadeTempoProps {
  projeto: Projeto;
  cartoes: CartaoComResponsavel[];
  registros: RegistroTempo[];
  rentabilidade: ResultadoRentabilidade;
}

export function AbaRentabilidadeTempo({
  projeto,
  cartoes,
  registros,
  rentabilidade,
}: AbaRentabilidadeTempoProps) {
  const { useCriarRegistroTempoManual } = useDataProvider();
  const { mutateAsync: criarRegistroManual, isPending: salvando } =
    useCriarRegistroTempoManual();

  const [idCartao, setIdCartao] = useState<string>(cartoes[0]?.id ?? '');
  const [dataRegistro, setDataRegistro] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [horasInput, setHorasInput] = useState('1');
  const [minutosInput, setMinutosInput] = useState('0');
  const [faturavel, setFaturavel] = useState(true);
  const [observacao, setObservacao] = useState('');
  const [erroForm, setErroForm] = useState<string | null>(null);

  const mapaCartoes = useMemo(() => {
    const mapa = new Map<string, CartaoComResponsavel>();
    for (const c of cartoes) {
      mapa.set(c.id, c);
    }
    return mapa;
  }, [cartoes]);

  const consumoClamp = Math.min(100, Math.max(0, rentabilidade.consumo_horas_pct));

  const lidarComLancamento = async (e: FormEvent) => {
    e.preventDefault();
    setErroForm(null);

    const cartaoAlvo = idCartao || cartoes[0]?.id;
    if (!cartaoAlvo) {
      setErroForm('Crie ao menos uma tarefa no projeto antes de lançar tempo.');
      return;
    }

    const h = Math.max(0, Number(horasInput) || 0);
    const m = Math.max(0, Number(minutosInput) || 0);
    const duracaoSegundos = Math.round(h * 3600 + m * 60);

    if (duracaoSegundos <= 0) {
      setErroForm('Informe uma duração maior que zero.');
      return;
    }

    const inicio = new Date(`${dataRegistro}T09:00:00`);
    const fim = new Date(inicio.getTime() + duracaoSegundos * 1000);

    try {
      await criarRegistroManual({
        id_cartao: cartaoAlvo,
        id_projeto: projeto.id,
        iniciado_em: inicio.toISOString(),
        finalizado_em: fim.toISOString(),
        duracao_segundos: duracaoSegundos,
        motivo_pausa: observacao.trim() || null,
        tipo: 'manual',
        faturavel,
      });
      setHorasInput('1');
      setMinutosInput('0');
      setObservacao('');
    } catch (err) {
      setErroForm(
        err instanceof Error ? err.message : 'Erro ao registrar tempo.'
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Alerta do Radar de Rentabilidade */}
      <div
        className={cn(
          'fms-alert-box',
          `fms-alert-${rentabilidade.status_saude}`
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold">
            {rentabilidade.status_saude === 'saudavel' ? (
              <IconCheck className="size-4 text-emerald-500" />
            ) : (
              <IconAlertTriangle
                className={cn(
                  'size-4',
                  rentabilidade.status_saude === 'critico'
                    ? 'text-red-500'
                    : 'text-amber-500'
                )}
              />
            )}
            <span>Radar de Rentabilidade & Scope Creep</span>
          </div>
          <SeloRentabilidade status={rentabilidade.status_saude} />
        </div>

        {rentabilidade.motivos_alerta.length > 0 ? (
          <ul className="list-disc pl-5 space-y-1 text-sm text-muted-foreground">
            {rentabilidade.motivos_alerta.map((motivo, idx) => (
              <li key={idx}>{motivo}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Projeto dentro da meta de valor/hora e do orçamento de horas, sem desvios de escopo registrados.
          </p>
        )}
      </div>

      {/* KPIs do Radar */}
      <div className="fms-kpi-grid">
        <div className="fms-kpi-card">
          <span className="fms-kpi-label flex items-center gap-1.5">
            <IconCoin className="size-3.5 text-primary" />
            Valor/hora real vs Meta
          </span>
          <span className="fms-kpi-value">
            {formatarMoedaBRL(rentabilidade.valor_hora_real)}/h
          </span>
          <span className="fms-kpi-hint">
            Meta: {formatarMoedaBRL(rentabilidade.valor_hora_meta)}/h
          </span>
        </div>

        <div className="fms-kpi-card">
          <span className="fms-kpi-label flex items-center gap-1.5">
            <IconClock className="size-3.5 text-primary" />
            Horas realizadas
          </span>
          <span className="fms-kpi-value">
            {formatarHoras(rentabilidade.horas_realizadas)}
          </span>
          <span className="fms-kpi-hint">
            Faturáveis: {formatarHoras(rentabilidade.horas_faturaveis)}
          </span>
        </div>

        <div className="fms-kpi-card">
          <span className="fms-kpi-label flex items-center gap-1.5">
            <IconAlertTriangle className="size-3.5 text-destructive" />
            Horas fora do escopo
          </span>
          <span
            className={cn(
              'fms-kpi-value',
              rentabilidade.horas_fora_escopo > 0 && 'text-destructive'
            )}
          >
            {formatarHoras(rentabilidade.horas_fora_escopo)}
          </span>
          <span className="fms-kpi-hint">
            {rentabilidade.horas_fora_escopo > 0
              ? 'Considere aditivo contratual'
              : 'Sem scope creep'}
          </span>
        </div>

        <div className="fms-kpi-card">
          <span className="fms-kpi-label">Consumo de horas estimadas</span>
          <span className="fms-kpi-value">
            {Math.round(rentabilidade.consumo_horas_pct)}%
          </span>
          <Progress value={consumoClamp} className="mt-1" />
          <span className="fms-kpi-hint">
            Estimativa: {formatarHoras(projeto.horas_estimadas)}
          </span>
        </div>
      </div>

      {/* Formulário de Lançamento Manual */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <IconPlus className="size-4 text-primary" />
            Lançar Registro de Tempo Manual
          </CardTitle>
          <CardDescription>
            Adicione horas trabalhadas fora do cronômetro para manter o Radar preciso.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={lidarComLancamento} className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="tempo-cartao">Tarefa *</Label>
                <Select
                  value={idCartao || cartoes[0]?.id || ''}
                  onValueChange={setIdCartao}
                >
                  <SelectTrigger id="tempo-cartao">
                    <SelectValue placeholder="Selecione uma tarefa" />
                  </SelectTrigger>
                  <SelectContent>
                    {cartoes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.titulo || c.title}
                        {c.fora_escopo ? ' (Fora do escopo)' : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tempo-data">Data</Label>
                <Input
                  id="tempo-data"
                  type="date"
                  value={dataRegistro}
                  onChange={(e) => setDataRegistro(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="tempo-horas">Horas</Label>
                  <Input
                    id="tempo-horas"
                    type="number"
                    min="0"
                    max="24"
                    value={horasInput}
                    onChange={(e) => setHorasInput(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tempo-min">Min</Label>
                  <Input
                    id="tempo-min"
                    type="number"
                    min="0"
                    max="59"
                    value={minutosInput}
                    onChange={(e) => setMinutosInput(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex-1 flex flex-col sm:flex-row sm:items-center gap-3">
                <Input
                  value={observacao}
                  onChange={(e) => setObservacao(e.target.value)}
                  placeholder="Descrição opcional (ex.: reunião de alinhamento, ajustes de layout)..."
                  className="max-w-md"
                />
                <label className="flex items-center gap-2 text-sm cursor-pointer shrink-0">
                  <Checkbox
                    checked={faturavel}
                    onCheckedChange={(v) => setFaturavel(Boolean(v))}
                  />
                  <span>Faturável</span>
                </label>
              </div>

              <Button
                type="submit"
                disabled={salvando || cartoes.length === 0}
                className="gap-1.5 shrink-0"
              >
                <IconPlus className="size-4" />
                {salvando ? 'Registrando...' : 'Registrar tempo'}
              </Button>
            </div>

            {erroForm && (
              <p className="text-sm text-destructive font-medium">{erroForm}</p>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Tabela de Registros de Tempo */}
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
          Histórico de Registros ({registros.length})
        </h3>
        <div className="fms-table-wrap">
          {registros.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              Nenhum registro de tempo lançado neste projeto ainda.
            </div>
          ) : (
            <table className="fms-table">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Tarefa</th>
                  <th>Tipo</th>
                  <th>Duração</th>
                  <th>Faturável</th>
                  <th>Observação</th>
                </tr>
              </thead>
              <tbody>
                {registros.map((reg) => {
                  const cartao = mapaCartoes.get(reg.id_cartao);
                  const horasReg = reg.duracao_segundos / 3600;
                  return (
                    <tr key={reg.id}>
                      <td className="whitespace-nowrap text-muted-foreground">
                        {formatarDataBR(reg.iniciado_em) ?? '—'}
                      </td>
                      <td className="font-medium">
                        <div className="flex items-center gap-1.5">
                          <span>
                            {cartao?.titulo || cartao?.title || reg.id_cartao}
                          </span>
                          {cartao?.fora_escopo && (
                            <span className="fms-scope-badge">Fora escopo</span>
                          )}
                        </div>
                      </td>
                      <td className="capitalize text-muted-foreground">
                        {reg.tipo}
                      </td>
                      <td className="font-semibold">
                        {formatarHoras(horasReg)}
                        {reg.finalizado_em === null && (
                          <span className="ml-1.5 text-xs text-primary">
                            (em curso)
                          </span>
                        )}
                      </td>
                      <td>
                        {reg.faturavel ? (
                          <span className="text-xs font-medium text-emerald-500">
                            Sim
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Não
                          </span>
                        )}
                      </td>
                      <td className="text-muted-foreground text-xs">
                        {reg.motivo_pausa || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
