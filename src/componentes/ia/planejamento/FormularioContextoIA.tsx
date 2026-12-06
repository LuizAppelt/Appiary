import { useState, type FormEvent } from 'react';
import { IconSparkles } from '@tabler/icons-react';
import { Button } from '@/componentes/base/botao';
import { Input } from '@/componentes/ui/campo-texto';
import { Textarea } from '@/componentes/ui/area-texto';
import { Label } from '@/componentes/ui/rotulo';
import type { ColunaConfigProjeto } from '@/integracoes/firebase/tipos';
import type { Projeto } from '@/lib/provedor-dados/tipos';
import type { EntradaPlanejarProjeto } from '@/lib/ia/tipos-ia';
import { formatarMoedaBRL } from '@/lib/rentabilidade';

export interface FormularioContextoIAProps {
  projeto: Projeto;
  nomeCliente?: string;
  empresaCliente?: string | null;
  colunasProjeto: ColunaConfigProjeto[];
  erroMensagem?: string | null;
  desabilitado?: boolean;
  aoGerar: (entrada: EntradaPlanejarProjeto) => void;
  aoCancelar: () => void;
}

const REGEX_DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

function normalizarDataIsoOpcional(valor: string | null | undefined): string | null {
  if (!valor) return null;
  const limpa = valor.trim();
  if (!limpa) return null;
  if (REGEX_DATA_ISO.test(limpa)) return limpa;
  const iso10 = limpa.slice(0, 10);
  return REGEX_DATA_ISO.test(iso10) ? iso10 : null;
}

export function FormularioContextoIA({
  projeto,
  nomeCliente = 'Cliente',
  empresaCliente = null,
  colunasProjeto,
  erroMensagem,
  desabilitado = false,
  aoGerar,
  aoCancelar,
}: FormularioContextoIAProps) {
  const [descricaoEscopo, setDescricaoEscopo] = useState(
    projeto.descricao ?? ''
  );
  const [horasDisponiveisDia, setHorasDisponiveisDia] = useState('4');
  const [contratoResumo, setContratoResumo] = useState('');
  const [instrucaoExtra, setInstrucaoExtra] = useState('');
  const [erroLocal, setErroLocal] = useState<string | null>(null);

  const lidarComEnvio = (e: FormEvent) => {
    e.preventDefault();
    setErroLocal(null);

    const escopoLimpo = descricaoEscopo.trim();
    if (escopoLimpo.length < 10) {
      setErroLocal(
        'Descreva o escopo do projeto com pelo menos 10 caracteres para a IA gerar um planejamento útil.'
      );
      return;
    }

    const horasDia = Math.max(
      1,
      Math.min(16, Number(horasDisponiveisDia) || 4)
    );

    const entrada: EntradaPlanejarProjeto = {
      projeto: {
        id: projeto.id,
        titulo: projeto.titulo,
        descricao: escopoLimpo.slice(0, 8000),
        tipo_cobranca: projeto.tipo_cobranca,
        valor_total: Number(projeto.valor_total ?? 0),
        valor_hora_meta: Number(projeto.valor_hora_meta ?? 0),
        data_inicio: normalizarDataIsoOpcional(projeto.data_inicio),
        data_entrega: normalizarDataIsoOpcional(projeto.data_entrega),
        horas_disponiveis_dia: horasDia,
      },
      cliente: {
        nome: nomeCliente,
        empresa: empresaCliente,
      },
      ...(contratoResumo.trim()
        ? { contrato_resumo: contratoResumo.trim().slice(0, 3000) }
        : {}),
      ...(instrucaoExtra.trim()
        ? { instrucao_extra: instrucaoExtra.trim().slice(0, 2000) }
        : {}),
      colunas_disponiveis: colunasProjeto
        .map((c) => c.id.trim())
        .filter((id) => id.length > 0)
        .slice(0, 12),
    };

    aoGerar(entrada);
  };

  return (
    <form onSubmit={lidarComEnvio} className="space-y-4">
      {/* Resumo do projeto carregado */}
      <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-sm text-foreground">
            {projeto.titulo}
          </span>
          <span className="text-muted-foreground">
            Cliente: <strong className="text-foreground">{nomeCliente}</strong>
            {empresaCliente ? ` (${empresaCliente})` : ''}
          </span>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
          <span>
            Valor:{' '}
            <strong className="text-foreground">
              {formatarMoedaBRL(Number(projeto.valor_total ?? 0))}
            </strong>{' '}
            ({projeto.tipo_cobranca})
          </span>
          <span>
            Meta/hora:{' '}
            <strong className="text-foreground">
              {formatarMoedaBRL(Number(projeto.valor_hora_meta ?? 0))}/h
            </strong>
          </span>
          {projeto.data_inicio && (
            <span>
              Início: <strong className="text-foreground">{projeto.data_inicio}</strong>
            </span>
          )}
          {projeto.data_entrega && (
            <span>
              Entrega: <strong className="text-foreground">{projeto.data_entrega}</strong>
            </span>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="ia-plan-escopo">
          Escopo e entregáveis do projeto *
        </Label>
        <Textarea
          id="ia-plan-escopo"
          value={descricaoEscopo}
          onChange={(e) => setDescricaoEscopo(e.target.value)}
          placeholder="Descreva funcionalidades, stack, entregas esperadas e restrições técnicas..."
          rows={4}
          required
          disabled={desabilitado}
        />
        <p className="text-xs text-muted-foreground">
          A IA vai quebrar este escopo em fases cronológicas, tarefas executáveis (1h–16h) e checklists de critérios de entrega.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="ia-plan-horas-dia">
            Horas disponíveis por dia
          </Label>
          <Input
            id="ia-plan-horas-dia"
            type="number"
            min="1"
            max="16"
            step="0.5"
            value={horasDisponiveisDia}
            onChange={(e) => setHorasDisponiveisDia(e.target.value)}
            disabled={desabilitado}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="ia-plan-instrucao">
            Instrução extra (opcional)
          </Label>
          <Input
            id="ia-plan-instrucao"
            value={instrucaoExtra}
            onChange={(e) => setInstrucaoExtra(e.target.value)}
            placeholder="Ex.: priorizar MVP na semana 1, incluir testes E2E..."
            disabled={desabilitado}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="ia-plan-contrato">
          Resumo do contrato / restrições (opcional)
        </Label>
        <Textarea
          id="ia-plan-contrato"
          value={contratoResumo}
          onChange={(e) => setContratoResumo(e.target.value)}
          placeholder="Cole marcos contratuais, exclusões ou dependências do cliente se desejar..."
          rows={2}
          disabled={desabilitado}
        />
      </div>

      {(erroLocal || erroMensagem) && (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {erroLocal || erroMensagem}
        </div>
      )}

      <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
        <Button
          type="button"
          variant="outline"
          onClick={aoCancelar}
          disabled={desabilitado}
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={desabilitado}
          className="gap-1.5"
        >
          <IconSparkles className="size-4" />
          Gerar planejamento com IA
        </Button>
      </div>
    </form>
  );
}
