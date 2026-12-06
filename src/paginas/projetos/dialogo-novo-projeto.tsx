import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  IconCheck,
  IconSparkles,
  IconTemplate,
  IconPlus,
} from '@tabler/icons-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/componentes/ui/dialogo';
import { Button } from '@/componentes/base/botao';
import { Input } from '@/componentes/ui/campo-texto';
import { Textarea } from '@/componentes/ui/area-texto';
import { Label } from '@/componentes/ui/rotulo';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/componentes/ui/abas';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/componentes/ui/menu-selecao';
import { useDataProvider } from '@/lib/provedor-dados';
import {
  PRESETS_TEMPLATES_FMS,
  type EstruturaTemplateProjeto,
  type PresetTemplateFMS,
} from '@/lib/interpolador-template';
import type {
  StatusProjeto,
  TipoCobrancaProjeto,
} from '@/integracoes/firebase/tipos';
import type { Projeto, TemplateFms } from '@/lib/provedor-dados/tipos';
import { ModalPlanejamentoIA } from '@/componentes/ia/planejamento/ModalPlanejamentoIA';
import { cn } from '@/lib/utilitarios';
import { STATUS_PROJETO_OPCOES } from './constantes-projetos';

export interface DialogoNovoProjetoProps {
  aberto: boolean;
  aoMudarAberto: (aberto: boolean) => void;
  clienteIdInicial?: string;
  projetoEdicao?: Projeto | null;
  aoSalvar?: (projetoId: string) => void;
}

interface OpcaoTemplateProjeto {
  chave: string;
  origem: 'salvo' | 'preset';
  idSalvo?: string;
  preset?: PresetTemplateFMS;
  titulo: string;
  descricao: string;
  qtdColunas: number;
  qtdTarefas: number;
  horasSugeridas: number;
}

function extrairResumoEstrutura(estrutura: Record<string, unknown> | undefined) {
  const est = (estrutura ?? {}) as Partial<EstruturaTemplateProjeto> & {
    cartoes?: Array<{ horas_estimadas?: number }>;
  };
  const colunas = Array.isArray(est.colunas_config) ? est.colunas_config : [];
  const tarefas = Array.isArray(est.tarefas)
    ? est.tarefas
    : Array.isArray(est.cartoes)
    ? est.cartoes
    : [];
  const horasSugeridas = tarefas.reduce(
    (acc, t) => acc + Math.max(0, Number(t.horas_estimadas ?? 0)),
    0
  );
  return {
    qtdColunas: colunas.length,
    qtdTarefas: tarefas.length,
    horasSugeridas,
  };
}

export function DialogoNovoProjeto({
  aberto,
  aoMudarAberto,
  clienteIdInicial,
  projetoEdicao = null,
  aoSalvar,
}: DialogoNovoProjetoProps) {
  const {
    useClientes,
    useTemplates,
    useCriarTemplate,
    useCriarProjeto,
    useAtualizarProjeto,
    useCriarProjetoDeTemplate,
  } = useDataProvider();

  const { data: clientes = [] } = useClientes();
  const { data: templatesSalvos = [] } = useTemplates({ tipo: 'projeto' });
  const { mutateAsync: criarTemplate, isPending: criandoTemplate } =
    useCriarTemplate();
  const { mutateAsync: criarProjeto, isPending: criandoProjeto } =
    useCriarProjeto();
  const { mutateAsync: atualizarProjeto, isPending: atualizandoProjeto } =
    useAtualizarProjeto();
  const { mutateAsync: criarDeTemplate, isPending: criandoDeTemplate } =
    useCriarProjetoDeTemplate();

  const [modo, setModo] = useState<'zero' | 'template'>('zero');
  const [templateChave, setTemplateChave] = useState<string>('');

  const [idCliente, setIdCliente] = useState('');
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [status, setStatus] = useState<StatusProjeto>('em_andamento');
  const [tipoCobranca, setTipoCobranca] = useState<TipoCobrancaProjeto>('fixo');
  const [valorTotal, setValorTotal] = useState('0');
  const [valorHoraMeta, setValorHoraMeta] = useState('150');
  const [horasEstimadas, setHorasEstimadas] = useState('20');
  const [dataInicio, setDataInicio] = useState('');
  const [dataEntrega, setDataEntrega] = useState('');
  const [erroValidacao, setErroValidacao] = useState<string | null>(null);
  const [projetoCriadoRecente, setProjetoCriadoRecente] =
    useState<Projeto | null>(null);
  const [modalIaAberto, setModalIaAberto] = useState(false);

  const opcoesTemplates = useMemo<OpcaoTemplateProjeto[]>(() => {
    const lista: OpcaoTemplateProjeto[] = templatesSalvos.map(
      (t: TemplateFms) => {
        const resumo = extrairResumoEstrutura(t.estrutura_json);
        return {
          chave: `salvo:${t.id}`,
          origem: 'salvo',
          idSalvo: t.id,
          titulo: t.titulo,
          descricao: t.descricao,
          ...resumo,
        };
      }
    );

    const presetsProjeto = PRESETS_TEMPLATES_FMS.filter(
      (p) => p.tipo === 'projeto'
    );
    for (const preset of presetsProjeto) {
      const resumo = extrairResumoEstrutura(preset.estrutura_json);
      lista.push({
        chave: `preset:${preset.id}`,
        origem: 'preset',
        preset,
        titulo: preset.titulo,
        descricao: preset.descricao,
        ...resumo,
      });
    }
    return lista;
  }, [templatesSalvos]);

  useEffect(() => {
    if (!aberto) return;
    setErroValidacao(null);
    setProjetoCriadoRecente(null);
    setModalIaAberto(false);
    if (projetoEdicao) {
      setModo('zero');
      setIdCliente(projetoEdicao.id_cliente);
      setTitulo(projetoEdicao.titulo);
      setDescricao(projetoEdicao.descricao ?? '');
      setStatus(projetoEdicao.status);
      setTipoCobranca(projetoEdicao.tipo_cobranca);
      setValorTotal(String(projetoEdicao.valor_total ?? 0));
      setValorHoraMeta(String(projetoEdicao.valor_hora_meta ?? 0));
      setHorasEstimadas(String(projetoEdicao.horas_estimadas ?? 0));
      setDataInicio(projetoEdicao.data_inicio ?? '');
      setDataEntrega(projetoEdicao.data_entrega ?? '');
    } else {
      setModo('zero');
      setIdCliente(clienteIdInicial ?? clientes[0]?.id ?? '');
      setTitulo('');
      setDescricao('');
      setStatus('em_andamento');
      setTipoCobranca('fixo');
      setValorTotal('0');
      setValorHoraMeta('150');
      setHorasEstimadas('20');
      setDataInicio(new Date().toISOString().slice(0, 10));
      setDataEntrega('');
      if (opcoesTemplates.length > 0) {
        setTemplateChave(opcoesTemplates[0].chave);
      }
    }
  }, [aberto, projetoEdicao, clienteIdInicial, clientes, opcoesTemplates]);

  const templateSelecionado = useMemo(
    () => opcoesTemplates.find((o) => o.chave === templateChave) ?? null,
    [opcoesTemplates, templateChave]
  );

  const salvando =
    criandoProjeto || atualizandoProjeto || criandoDeTemplate || criandoTemplate;

  const lidarComEnvio = async (e: FormEvent) => {
    e.preventDefault();
    setErroValidacao(null);

    if (!titulo.trim()) {
      setErroValidacao('Informe o título do projeto.');
      return;
    }
    if (!idCliente) {
      setErroValidacao('Selecione um cliente para vincular o projeto.');
      return;
    }

    const vTotal = Math.max(0, Number(valorTotal) || 0);
    const vHora = Math.max(0, Number(valorHoraMeta) || 0);
    const hEst = Math.max(0, Number(horasEstimadas) || 0);

    try {
      if (projetoEdicao) {
        await atualizarProjeto({
          id: projetoEdicao.id,
          dados: {
            id_cliente: idCliente,
            titulo: titulo.trim(),
            descricao: descricao.trim(),
            status,
            tipo_cobranca: tipoCobranca,
            valor_total: vTotal,
            valor_hora_meta: vHora,
            horas_estimadas: hEst,
            data_inicio: dataInicio || null,
            data_entrega: dataEntrega || null,
          },
        });
        aoMudarAberto(false);
        aoSalvar?.(projetoEdicao.id);
        return;
      }

      if (modo === 'template') {
        if (!templateSelecionado) {
          setErroValidacao('Selecione um template de projeto.');
          return;
        }

        let idTemplateUso = templateSelecionado.idSalvo;
        if (templateSelecionado.origem === 'preset' && templateSelecionado.preset) {
          const novoTpl = await criarTemplate({
            tipo: 'projeto',
            titulo: templateSelecionado.preset.titulo,
            descricao: templateSelecionado.preset.descricao,
            conteudo_texto: templateSelecionado.preset.conteudo_texto,
            estrutura_json: templateSelecionado.preset.estrutura_json,
            variaveis: templateSelecionado.preset.variaveis,
          });
          idTemplateUso = novoTpl.id;
        }

        if (!idTemplateUso) {
          setErroValidacao('Não foi possível resolver o template selecionado.');
          return;
        }

        const resultado = await criarDeTemplate({
          idTemplate: idTemplateUso,
          id_cliente: idCliente,
          titulo: titulo.trim(),
          descricao: descricao.trim() || templateSelecionado.descricao,
          status,
          tipo_cobranca: tipoCobranca,
          valor_total: vTotal,
          valor_hora_meta: vHora,
          horas_estimadas:
            hEst > 0 ? hEst : templateSelecionado.horasSugeridas || 0,
          data_inicio: dataInicio || null,
          data_entrega: dataEntrega || null,
        });
        aoMudarAberto(false);
        aoSalvar?.(resultado.projeto.id);
        return;
      }

      const criado = await criarProjeto({
        id_cliente: idCliente,
        titulo: titulo.trim(),
        descricao: descricao.trim(),
        status,
        tipo_cobranca: tipoCobranca,
        valor_total: vTotal,
        valor_hora_meta: vHora,
        horas_estimadas: hEst,
        data_inicio: dataInicio || null,
        data_entrega: dataEntrega || null,
      });
      setProjetoCriadoRecente(criado);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Erro ao salvar projeto.';
      setErroValidacao(msg);
    }
  };

  const clienteProjetoCriado = useMemo(
    () =>
      projetoCriadoRecente
        ? clientes.find((c) => c.id === projetoCriadoRecente.id_cliente) ?? null
        : null,
    [clientes, projetoCriadoRecente]
  );

  const finalizarAposCriacao = () => {
    const idCriado = projetoCriadoRecente?.id;
    setProjetoCriadoRecente(null);
    setModalIaAberto(false);
    aoMudarAberto(false);
    if (idCriado) {
      aoSalvar?.(idCriado);
    }
  };

  return (
    <>
      <Dialog
        open={aberto && !modalIaAberto}
        onOpenChange={(proximo) => {
          if (!proximo && projetoCriadoRecente) {
            finalizarAposCriacao();
            return;
          }
          aoMudarAberto(proximo);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          {projetoCriadoRecente ? (
            <div className="space-y-4 py-2">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <span className="inline-flex items-center justify-center size-7 rounded-full bg-emerald-500/15 text-emerald-600">
                    <IconCheck className="size-4" />
                  </span>
                  Projeto criado com sucesso!
                </DialogTitle>
                <DialogDescription>
                  O projeto <strong>{projetoCriadoRecente.titulo}</strong> já
                  está salvo. Deseja usar a IA para estruturar fases, tarefas e
                  checklists automaticamente agora?
                </DialogDescription>
              </DialogHeader>

              <div className="rounded-lg border border-primary/25 bg-primary/5 p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                  <IconSparkles className="size-4" />
                  Passo 2 (Opcional): Planejar com IA
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  A IA analisa o escopo, prazo e meta de valor/hora do projeto,
                  sugere tarefas executáveis com checklists e permite editar
                  tudo antes de enviar ao Kanban.
                </p>
              </div>

              <DialogFooter className="pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={finalizarAposCriacao}
                >
                  Agora não, abrir projeto
                </Button>
                <Button
                  type="button"
                  onClick={() => setModalIaAberto(true)}
                  className="gap-1.5"
                >
                  <IconSparkles className="size-4" />
                  Planejar com IA
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>
                  {projetoEdicao ? 'Editar Projeto' : 'Novo Projeto'}
                </DialogTitle>
                <DialogDescription>
                  {projetoEdicao
                    ? 'Atualize escopo financeiro, prazos e status do projeto.'
                    : 'Crie um projeto do zero ou instancie colunas, tarefas e checklists automaticamente a partir de um template.'}
                </DialogDescription>
              </DialogHeader>

        {!projetoEdicao && (
          <Tabs
            value={modo}
            onValueChange={(v) => setModo(v as 'zero' | 'template')}
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="zero" className="gap-1.5">
                <IconPlus className="size-4" />
                Do Zero
              </TabsTrigger>
              <TabsTrigger value="template" className="gap-1.5">
                <IconTemplate className="size-4" />
                A partir de Template
              </TabsTrigger>
            </TabsList>

            <TabsContent value="template" className="space-y-2.5 pt-2">
              <Label>Escolha o template de projeto</Label>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {opcoesTemplates.map((op) => (
                  <button
                    key={op.chave}
                    type="button"
                    onClick={() => {
                      setTemplateChave(op.chave);
                      if (!horasEstimadas || horasEstimadas === '20') {
                        setHorasEstimadas(String(op.horasSugeridas || 20));
                      }
                    }}
                    className={cn(
                      'fms-template-option',
                      templateChave === op.chave && 'selecionado'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-foreground flex items-center gap-1.5">
                        {op.origem === 'preset' && (
                          <IconSparkles className="size-3.5 text-primary" />
                        )}
                        {op.titulo}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {op.origem === 'preset' ? 'Preset FMS' : 'Meu template'}
                      </span>
                    </div>
                    {op.descricao && (
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                        {op.descricao}
                      </p>
                    )}
                    <p className="text-xs text-muted-foreground mt-1.5">
                      {op.qtdColunas} colunas · {op.qtdTarefas} tarefas ·{' '}
                      {op.horasSugeridas}h estimadas
                    </p>
                  </button>
                ))}
              </div>
            </TabsContent>
          </Tabs>
        )}

        <form onSubmit={lidarComEnvio} className="fms-form-grid">
          <div className="fms-form-grid fms-form-grid-2">
            <div className="space-y-1.5">
              <Label htmlFor="proj-titulo">Título do Projeto *</Label>
              <Input
                id="proj-titulo"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ex.: Redesign Portal Institucional"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="proj-cliente">Cliente *</Label>
              <Select value={idCliente} onValueChange={setIdCliente}>
                <SelectTrigger id="proj-cliente">
                  <SelectValue placeholder="Selecione um cliente" />
                </SelectTrigger>
                <SelectContent>
                  {clientes.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nome}
                      {c.empresa ? ` (${c.empresa})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {clientes.length === 0 && (
                <p className="text-xs text-destructive">
                  Cadastre um cliente primeiro em /clientes.
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="proj-descricao">Descrição / Escopo</Label>
            <Textarea
              id="proj-descricao"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Entregáveis principais, objetivos e observações..."
              rows={2}
            />
          </div>

          <div className="fms-form-grid fms-form-grid-2">
            <div className="space-y-1.5">
              <Label htmlFor="proj-status">Status</Label>
              <Select
                value={status}
                onValueChange={(v) => setStatus(v as StatusProjeto)}
              >
                <SelectTrigger id="proj-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_PROJETO_OPCOES.map((op) => (
                    <SelectItem key={op.valor} value={op.valor}>
                      {op.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="proj-cobranca">Modelo de Cobrança</Label>
              <Select
                value={tipoCobranca}
                onValueChange={(v) =>
                  setTipoCobranca(v as TipoCobrancaProjeto)
                }
              >
                <SelectTrigger id="proj-cobranca">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fixo">Valor fixo</SelectItem>
                  <SelectItem value="hora">Por hora</SelectItem>
                  <SelectItem value="recorrente">Recorrente mensal</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="proj-valor">
                {tipoCobranca === 'recorrente'
                  ? 'Valor mensal (R$)'
                  : 'Valor contratado (R$)'}
              </Label>
              <Input
                id="proj-valor"
                type="number"
                min="0"
                step="0.01"
                value={valorTotal}
                onChange={(e) => setValorTotal(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="proj-valor-hora">Meta R$/hora</Label>
              <Input
                id="proj-valor-hora"
                type="number"
                min="0"
                step="1"
                value={valorHoraMeta}
                onChange={(e) => setValorHoraMeta(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="proj-horas">Horas estimadas</Label>
              <Input
                id="proj-horas"
                type="number"
                min="0"
                step="0.5"
                value={horasEstimadas}
                onChange={(e) => setHorasEstimadas(e.target.value)}
              />
            </div>
          </div>

          <div className="fms-form-grid fms-form-grid-2">
            <div className="space-y-1.5">
              <Label htmlFor="proj-inicio">Data de início</Label>
              <Input
                id="proj-inicio"
                type="date"
                value={dataInicio}
                onChange={(e) => setDataInicio(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="proj-entrega">Prazo de entrega</Label>
              <Input
                id="proj-entrega"
                type="date"
                value={dataEntrega}
                onChange={(e) => setDataEntrega(e.target.value)}
              />
            </div>
          </div>

          {erroValidacao && (
            <p className="text-sm text-destructive font-medium">
              {erroValidacao}
            </p>
          )}

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => aoMudarAberto(false)}
              disabled={salvando}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={salvando || clientes.length === 0}
            >
              {salvando
                ? 'Salvando...'
                : projetoEdicao
                ? 'Salvar alterações'
                : modo === 'template'
                ? 'Criar a partir do template'
                : 'Criar projeto'}
            </Button>
              </DialogFooter>
            </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {projetoCriadoRecente && (
        <ModalPlanejamentoIA
          aberto={modalIaAberto}
          aoMudarAberto={(proximo) => {
            setModalIaAberto(proximo);
            if (!proximo) {
              finalizarAposCriacao();
            }
          }}
          projeto={projetoCriadoRecente}
          cliente={clienteProjetoCriado}
          aoAplicar={() => {
            finalizarAposCriacao();
          }}
        />
      )}
    </>
  );
}
