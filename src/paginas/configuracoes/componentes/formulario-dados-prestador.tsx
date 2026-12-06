import { useEffect, useMemo, useState } from 'react';
import { IconBriefcase, IconFileText, IconLoader2 } from '@tabler/icons-react';
import { toast } from 'sonner';
import { useDataProvider } from '@/lib/provedor-dados';
import { interpolarTemplate } from '@/lib/interpolador-template';
import type { TipoPrestador } from '@/integracoes/firebase/tipos';
import { Button } from '@/componentes/base/botao';
import { Input } from '@/componentes/ui/campo-texto';
import { Label } from '@/componentes/ui/rotulo';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/componentes/ui/menu-selecao';

const UFS_BRASIL = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
  'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
  'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

const TEMPLATE_PREVIEW_PRESTADOR =
  'CONTRATADO: {{prestador.nome}}, inscrito no CPF/CNPJ {{prestador.documento}}, residente/sediado em {{prestador.endereco}}, {{prestador.cidade}}/{{prestador.uf}}, e-mail {{prestador.email}}, telefone {{prestador.telefone}}.';

const VARIAVEIS_PRESTADOR: Array<{ placeholder: string; rotulo: string }> = [
  { placeholder: '{{prestador.nome}}', rotulo: 'Nome / Razão Social' },
  { placeholder: '{{prestador.documento}}', rotulo: 'CPF / CNPJ' },
  { placeholder: '{{prestador.email}}', rotulo: 'E-mail' },
  { placeholder: '{{prestador.telefone}}', rotulo: 'Telefone' },
  { placeholder: '{{prestador.endereco}}', rotulo: 'Endereço' },
  { placeholder: '{{prestador.cidade}}', rotulo: 'Cidade' },
  { placeholder: '{{prestador.uf}}', rotulo: 'UF' },
];

export function FormularioDadosPrestador() {
  const { useCurrentUser, useUpdateProfile } = useDataProvider();
  const { data: usuarioAtual } = useCurrentUser();
  const { mutate: atualizarPerfil, isPending: estaPendente } = useUpdateProfile();

  const [tipoPrestador, setTipoPrestador] = useState<TipoPrestador>(
    usuarioAtual?.tipo_prestador ?? 'PF'
  );
  const [documento, setDocumento] = useState(usuarioAtual?.documento ?? '');
  const [telefone, setTelefone] = useState(usuarioAtual?.telefone ?? '');
  const [endereco, setEndereco] = useState(usuarioAtual?.endereco ?? '');
  const [cidade, setCidade] = useState(usuarioAtual?.cidade ?? '');
  const [uf, setUf] = useState(usuarioAtual?.uf ?? '');

  useEffect(() => {
    if (!usuarioAtual) return;
    setTipoPrestador(usuarioAtual.tipo_prestador ?? 'PF');
    setDocumento(usuarioAtual.documento ?? '');
    setTelefone(usuarioAtual.telefone ?? '');
    setEndereco(usuarioAtual.endereco ?? '');
    setCidade(usuarioAtual.cidade ?? '');
    setUf(usuarioAtual.uf ?? '');
  }, [usuarioAtual]);

  const houveAlteracao = useMemo(() => {
    if (!usuarioAtual) return false;
    return (
      (tipoPrestador ?? null) !== (usuarioAtual.tipo_prestador ?? 'PF') ||
      documento.trim() !== (usuarioAtual.documento ?? '').trim() ||
      telefone.trim() !== (usuarioAtual.telefone ?? '').trim() ||
      endereco.trim() !== (usuarioAtual.endereco ?? '').trim() ||
      cidade.trim() !== (usuarioAtual.cidade ?? '').trim() ||
      uf.trim().toUpperCase() !== (usuarioAtual.uf ?? '').trim().toUpperCase()
    );
  }, [usuarioAtual, tipoPrestador, documento, telefone, endereco, cidade, uf]);

  const preview = useMemo(() => {
    const contexto = {
      prestador: {
        nome: usuarioAtual?.nome_completo ?? usuarioAtual?.full_name ?? '',
        documento: documento.trim() || null,
        email: usuarioAtual?.email ?? null,
        telefone: telefone.trim() || null,
        endereco: endereco.trim() || null,
        cidade: cidade.trim() || null,
        uf: uf.trim().toUpperCase() || null,
      },
    };
    const interpolado = interpolarTemplate(TEMPLATE_PREVIEW_PRESTADOR, contexto);
    const itens = VARIAVEIS_PRESTADOR.map((v) => ({
      ...v,
      valor: interpolarTemplate(v.placeholder, contexto).textoRenderizado,
      pendente: interpolarTemplate(v.placeholder, contexto).variaveisPendentes.length > 0,
    }));
    return {
      texto: interpolado.textoRenderizado,
      pendentes: interpolado.variaveisPendentes,
      itens,
    };
  }, [usuarioAtual, documento, telefone, endereco, cidade, uf]);

  const salvarDadosPrestador = () => {
    if (!usuarioAtual) return;
    atualizarPerfil({
      tipo_prestador: tipoPrestador,
      documento: documento.trim() || null,
      telefone: telefone.trim() || null,
      endereco: endereco.trim() || null,
      cidade: cidade.trim() || null,
      uf: uf.trim() ? uf.trim().toUpperCase() : null,
    });
    toast.success('Dados do prestador salvos com sucesso');
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <IconBriefcase className="size-5 text-primary" />
          Dados do Prestador (para Contratos e Templates)
        </h2>
        <p className="text-xs text-muted-foreground">
          Esses dados preenchem automaticamente as variáveis{' '}
          <code className="px-1 py-0.5 rounded bg-muted text-foreground">{'{{prestador.*}}'}</code>{' '}
          ao gerar contratos, propostas e templates.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
        <div className="space-y-2">
          <Label htmlFor="prestador-tipo">Tipo de Prestador</Label>
          <Select
            value={tipoPrestador}
            onValueChange={(val) => setTipoPrestador(val as TipoPrestador)}
          >
            <SelectTrigger id="prestador-tipo">
              <SelectValue placeholder="Selecione PF ou PJ" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="PF">Pessoa Física (PF)</SelectItem>
              <SelectItem value="PJ">Pessoa Jurídica (PJ / MEI / LTDA)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="prestador-documento">
            {tipoPrestador === 'PJ' ? 'CNPJ' : 'CPF'}
          </Label>
          <Input
            id="prestador-documento"
            value={documento}
            onChange={(e) => setDocumento(e.target.value)}
            placeholder={
              tipoPrestador === 'PJ' ? '00.000.000/0001-00' : '000.000.000-00'
            }
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="prestador-telefone">Telefone / WhatsApp</Label>
          <Input
            id="prestador-telefone"
            value={telefone}
            onChange={(e) => setTelefone(e.target.value)}
            placeholder="(11) 99999-9999"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="prestador-cidade">Cidade</Label>
          <Input
            id="prestador-cidade"
            value={cidade}
            onChange={(e) => setCidade(e.target.value)}
            placeholder="Ex.: São Paulo"
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="prestador-endereco">Endereço completo</Label>
          <Input
            id="prestador-endereco"
            value={endereco}
            onChange={(e) => setEndereco(e.target.value)}
            placeholder="Rua, número, complemento, bairro e CEP"
          />
        </div>

        <div className="space-y-2 max-w-[160px]">
          <Label htmlFor="prestador-uf">UF (Estado)</Label>
          <Select
            value={uf || '__vazio__'}
            onValueChange={(val) => setUf(val === '__vazio__' ? '' : val)}
          >
            <SelectTrigger id="prestador-uf">
              <SelectValue placeholder="UF" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__vazio__">Não informado</SelectItem>
              {UFS_BRASIL.map((sigla) => (
                <SelectItem key={sigla} value={sigla}>
                  {sigla}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Preview das variáveis {{prestador.*}} */}
      <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-3 max-w-2xl">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
            <IconFileText className="size-4 text-primary" />
            Preview das variáveis {'{{prestador.*}}'}
          </span>
          {preview.pendentes.length > 0 ? (
            <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
              {preview.pendentes.length} pendente(s)
            </span>
          ) : (
            <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              Todas preenchidas
            </span>
          )}
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground bg-background rounded-md border border-border p-3">
          {preview.texto}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
          {preview.itens.map((item) => (
            <div
              key={item.placeholder}
              className="flex items-center justify-between gap-2 text-[11px] bg-background/70 rounded px-2 py-1 border border-border/60"
            >
              <code className="text-primary font-mono shrink-0">{item.placeholder}</code>
              <span
                className={
                  item.pendente
                    ? 'truncate text-amber-600 dark:text-amber-400'
                    : 'truncate text-foreground font-medium'
                }
                title={item.valor}
              >
                {item.pendente ? 'Não preenchido' : item.valor}
              </span>
            </div>
          ))}
        </div>
      </div>

      <Button disabled={!houveAlteracao || estaPendente} onClick={salvarDadosPrestador}>
        {estaPendente && <IconLoader2 className="size-4 animate-spin mr-2" />}
        Salvar dados do prestador
      </Button>
    </div>
  );
}
