import type {
  ColunaConfigProjeto,
  TipoTemplate,
} from "@/integracoes/firebase/tipos";
import { formatarMoedaBRL } from "@/lib/rentabilidade";

export type GrupoVariavelTemplate =
  | "cliente"
  | "projeto"
  | "prestador"
  | "contrato";

export type FormatoVariavelTemplate = "texto" | "moeda" | "data" | "numero";

export interface VariavelCanonicaTemplate {
  chave: string;
  placeholder: string;
  grupo: GrupoVariavelTemplate;
  grupoLabel: string;
  rotulo: string;
  descricao: string;
  formato: FormatoVariavelTemplate;
}

export interface ContextoInterpolacaoTemplate {
  cliente?: {
    nome?: string | null;
    empresa?: string | null;
    documento?: string | null;
    email?: string | null;
    telefone?: string | null;
    endereco?: string | null;
  } | null;
  projeto?: {
    titulo?: string | null;
    descricao?: string | null;
    valor_total?: number | string | null;
    data_inicio?: string | Date | null;
    data_entrega?: string | Date | null;
    horas_estimadas?: number | string | null;
  } | null;
  prestador?: {
    nome?: string | null;
    nome_completo?: string | null;
    documento?: string | null;
    email?: string | null;
    telefone?: string | null;
    endereco?: string | null;
    cidade?: string | null;
    uf?: string | null;
  } | null;
  contrato?: {
    valor?: number | string | null;
    data_atual?: string | Date | null;
    cidade_foro?: string | null;
  } | null;
}

export interface OpcoesInterpolacaoTemplate {
  agora?: Date;
  preencherDataAtualAutomaticamente?: boolean;
}

export interface ResultadoInterpolacaoTemplate {
  textoRenderizado: string;
  variaveisPendentes: string[];
  variaveisEncontradas: string[];
}

export interface TarefaTemplateProjeto {
  titulo: string;
  descricao: string;
  coluna: string;
  prioridade: "high" | "medium" | "low";
  complexidade: "low" | "medium" | "high" | "very-high";
  horas_estimadas: number;
  checklists?: Array<{
    titulo: string;
    itens: string[];
  }>;
}

export interface EstruturaTemplateProjeto {
  colunas_config: ColunaConfigProjeto[];
  tarefas: TarefaTemplateProjeto[];
}

export interface EstruturaTemplateChecklist {
  itens: string[];
}

export interface PresetTemplateFMS {
  id: string;
  tipo: TipoTemplate;
  titulo: string;
  descricao: string;
  conteudo_texto: string;
  estrutura_json: Record<string, unknown>;
  variaveis: string[];
}

export const REGEX_VARIAVEL_TEMPLATE = /\{\{([a-z0-9_.]+)\}\}/g;

export const VARIAVEIS_CANONICAS_TEMPLATE: readonly VariavelCanonicaTemplate[] = [
  // Cliente
  {
    chave: "cliente.nome",
    placeholder: "{{cliente.nome}}",
    grupo: "cliente",
    grupoLabel: "Cliente",
    rotulo: "Nome do cliente",
    descricao: "Nome completo do representante ou contratante.",
    formato: "texto",
  },
  {
    chave: "cliente.empresa",
    placeholder: "{{cliente.empresa}}",
    grupo: "cliente",
    grupoLabel: "Cliente",
    rotulo: "Empresa",
    descricao: "Razão social ou nome fantasia da empresa do cliente.",
    formato: "texto",
  },
  {
    chave: "cliente.documento",
    placeholder: "{{cliente.documento}}",
    grupo: "cliente",
    grupoLabel: "Cliente",
    rotulo: "CPF / CNPJ",
    descricao: "Documento fiscal do contratante.",
    formato: "texto",
  },
  {
    chave: "cliente.email",
    placeholder: "{{cliente.email}}",
    grupo: "cliente",
    grupoLabel: "Cliente",
    rotulo: "E-mail",
    descricao: "Endereço de e-mail principal do cliente.",
    formato: "texto",
  },
  {
    chave: "cliente.telefone",
    placeholder: "{{cliente.telefone}}",
    grupo: "cliente",
    grupoLabel: "Cliente",
    rotulo: "Telefone",
    descricao: "Telefone ou WhatsApp de contato do cliente.",
    formato: "texto",
  },
  {
    chave: "cliente.endereco",
    placeholder: "{{cliente.endereco}}",
    grupo: "cliente",
    grupoLabel: "Cliente",
    rotulo: "Endereço",
    descricao: "Endereço completo do cliente para qualificação contratual.",
    formato: "texto",
  },

  // Projeto
  {
    chave: "projeto.titulo",
    placeholder: "{{projeto.titulo}}",
    grupo: "projeto",
    grupoLabel: "Projeto",
    rotulo: "Título do projeto",
    descricao: "Nome identificador do projeto contratado.",
    formato: "texto",
  },
  {
    chave: "projeto.descricao",
    placeholder: "{{projeto.descricao}}",
    grupo: "projeto",
    grupoLabel: "Projeto",
    rotulo: "Descrição / Escopo",
    descricao: "Resumo do escopo e objetivos do projeto.",
    formato: "texto",
  },
  {
    chave: "projeto.valor_total",
    placeholder: "{{projeto.valor_total}}",
    grupo: "projeto",
    grupoLabel: "Projeto",
    rotulo: "Valor total do projeto",
    descricao: "Valor total acordado formatado em Reais (BRL).",
    formato: "moeda",
  },
  {
    chave: "projeto.data_inicio",
    placeholder: "{{projeto.data_inicio}}",
    grupo: "projeto",
    grupoLabel: "Projeto",
    rotulo: "Data de início",
    descricao: "Data prevista de início no formato dd/MM/yyyy.",
    formato: "data",
  },
  {
    chave: "projeto.data_entrega",
    placeholder: "{{projeto.data_entrega}}",
    grupo: "projeto",
    grupoLabel: "Projeto",
    rotulo: "Data de entrega",
    descricao: "Data prevista de entrega no formato dd/MM/yyyy.",
    formato: "data",
  },
  {
    chave: "projeto.horas_estimadas",
    placeholder: "{{projeto.horas_estimadas}}",
    grupo: "projeto",
    grupoLabel: "Projeto",
    rotulo: "Horas estimadas",
    descricao: "Estimativa total de horas previstas para o projeto.",
    formato: "numero",
  },

  // Prestador
  {
    chave: "prestador.nome",
    placeholder: "{{prestador.nome}}",
    grupo: "prestador",
    grupoLabel: "Prestador",
    rotulo: "Nome do prestador",
    descricao: "Nome completo ou razão social do freelancer/prestador.",
    formato: "texto",
  },
  {
    chave: "prestador.documento",
    placeholder: "{{prestador.documento}}",
    grupo: "prestador",
    grupoLabel: "Prestador",
    rotulo: "CPF / CNPJ do prestador",
    descricao: "Documento fiscal do prestador de serviços.",
    formato: "texto",
  },
  {
    chave: "prestador.email",
    placeholder: "{{prestador.email}}",
    grupo: "prestador",
    grupoLabel: "Prestador",
    rotulo: "E-mail do prestador",
    descricao: "E-mail profissional do prestador.",
    formato: "texto",
  },
  {
    chave: "prestador.telefone",
    placeholder: "{{prestador.telefone}}",
    grupo: "prestador",
    grupoLabel: "Prestador",
    rotulo: "Telefone do prestador",
    descricao: "Telefone de contato do prestador.",
    formato: "texto",
  },
  {
    chave: "prestador.endereco",
    placeholder: "{{prestador.endereco}}",
    grupo: "prestador",
    grupoLabel: "Prestador",
    rotulo: "Endereço do prestador",
    descricao: "Endereço profissional do prestador.",
    formato: "texto",
  },
  {
    chave: "prestador.cidade",
    placeholder: "{{prestador.cidade}}",
    grupo: "prestador",
    grupoLabel: "Prestador",
    rotulo: "Cidade",
    descricao: "Cidade de domicílio do prestador.",
    formato: "texto",
  },
  {
    chave: "prestador.uf",
    placeholder: "{{prestador.uf}}",
    grupo: "prestador",
    grupoLabel: "Prestador",
    rotulo: "UF",
    descricao: "Unidade Federativa (sigla de 2 letras) do prestador.",
    formato: "texto",
  },

  // Contrato
  {
    chave: "contrato.valor",
    placeholder: "{{contrato.valor}}",
    grupo: "contrato",
    grupoLabel: "Contrato",
    rotulo: "Valor do contrato",
    descricao: "Valor contratual formatado em Reais (BRL).",
    formato: "moeda",
  },
  {
    chave: "contrato.data_atual",
    placeholder: "{{contrato.data_atual}}",
    grupo: "contrato",
    grupoLabel: "Contrato",
    rotulo: "Data atual",
    descricao: "Data de emissão/assinatura do contrato (dd/MM/yyyy).",
    formato: "data",
  },
  {
    chave: "contrato.cidade_foro",
    placeholder: "{{contrato.cidade_foro}}",
    grupo: "contrato",
    grupoLabel: "Contrato",
    rotulo: "Cidade do foro",
    descricao: "Comarca eleita para dirimir eventuais conflitos do contrato.",
    formato: "texto",
  },
] as const;

const formatadorNumeroPTBR = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 2,
});

/**
 * Formata uma data (ISO string, YYYY-MM-DD ou Date) para o padrão brasileiro dd/MM/yyyy,
 * preservando datas ISO sem deslocamento de fuso horário.
 */
export function formatarDataBR(valor: string | Date | null | undefined): string | null {
  if (valor === null || valor === undefined) {
    return null;
  }

  if (typeof valor === "string") {
    const limpo = valor.trim();
    if (!limpo) {
      return null;
    }

    if (/^\d{2}\/\d{2}\/\d{4}$/.test(limpo)) {
      return limpo;
    }

    const matchIso = /^(\d{4})-(\d{2})-(\d{2})/.exec(limpo);
    if (matchIso) {
      return `${matchIso[3]}/${matchIso[2]}/${matchIso[1]}`;
    }

    const parsed = Date.parse(limpo);
    if (!Number.isFinite(parsed)) {
      return null;
    }
    const data = new Date(parsed);
    const dia = String(data.getUTCDate()).padStart(2, "0");
    const mes = String(data.getUTCMonth() + 1).padStart(2, "0");
    const ano = data.getUTCFullYear();
    return `${dia}/${mes}/${ano}`;
  }

  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) {
      return null;
    }
    const ehMeiaNoiteUTC =
      valor.getUTCHours() === 0 &&
      valor.getUTCMinutes() === 0 &&
      valor.getUTCSeconds() === 0 &&
      valor.getUTCMilliseconds() === 0;

    const dia = String(
      ehMeiaNoiteUTC ? valor.getUTCDate() : valor.getDate()
    ).padStart(2, "0");
    const mes = String(
      (ehMeiaNoiteUTC ? valor.getUTCMonth() : valor.getMonth()) + 1
    ).padStart(2, "0");
    const ano = ehMeiaNoiteUTC ? valor.getUTCFullYear() : valor.getFullYear();
    return `${dia}/${mes}/${ano}`;
  }

  return null;
}

function formatarValorMonetario(valor: number | string | null | undefined): string | null {
  if (valor === null || valor === undefined) {
    return null;
  }
  if (typeof valor === "number") {
    return Number.isFinite(valor) ? formatarMoedaBRL(valor) : null;
  }
  const limpo = valor.trim();
  if (!limpo) {
    return null;
  }
  const numerico = Number(limpo);
  if (Number.isFinite(numerico)) {
    return formatarMoedaBRL(numerico);
  }
  return limpo;
}

function formatarValorNumerico(valor: number | string | null | undefined): string | null {
  if (valor === null || valor === undefined) {
    return null;
  }
  if (typeof valor === "number") {
    return Number.isFinite(valor) ? formatadorNumeroPTBR.format(valor) : null;
  }
  const limpo = valor.trim();
  if (!limpo) {
    return null;
  }
  const numerico = Number(limpo);
  if (Number.isFinite(numerico)) {
    return formatadorNumeroPTBR.format(numerico);
  }
  return limpo;
}

function formatarTexto(valor: string | null | undefined): string | null {
  if (typeof valor !== "string") {
    return null;
  }
  const limpo = valor.trim();
  return limpo.length > 0 ? limpo : null;
}

function resolverVariavel(
  chave: string,
  contexto: ContextoInterpolacaoTemplate,
  opcoes: OpcoesInterpolacaoTemplate
): string | null {
  switch (chave) {
    // Cliente
    case "cliente.nome":
      return formatarTexto(contexto.cliente?.nome);
    case "cliente.empresa":
      return formatarTexto(contexto.cliente?.empresa);
    case "cliente.documento":
      return formatarTexto(contexto.cliente?.documento);
    case "cliente.email":
      return formatarTexto(contexto.cliente?.email);
    case "cliente.telefone":
      return formatarTexto(contexto.cliente?.telefone);
    case "cliente.endereco":
      return formatarTexto(contexto.cliente?.endereco);

    // Projeto
    case "projeto.titulo":
      return formatarTexto(contexto.projeto?.titulo);
    case "projeto.descricao":
      return formatarTexto(contexto.projeto?.descricao);
    case "projeto.valor_total":
      return formatarValorMonetario(contexto.projeto?.valor_total);
    case "projeto.data_inicio":
      return formatarDataBR(contexto.projeto?.data_inicio);
    case "projeto.data_entrega":
      return formatarDataBR(contexto.projeto?.data_entrega);
    case "projeto.horas_estimadas":
      return formatarValorNumerico(contexto.projeto?.horas_estimadas);

    // Prestador
    case "prestador.nome":
      return (
        formatarTexto(contexto.prestador?.nome) ??
        formatarTexto(contexto.prestador?.nome_completo)
      );
    case "prestador.documento":
      return formatarTexto(contexto.prestador?.documento);
    case "prestador.email":
      return formatarTexto(contexto.prestador?.email);
    case "prestador.telefone":
      return formatarTexto(contexto.prestador?.telefone);
    case "prestador.endereco":
      return formatarTexto(contexto.prestador?.endereco);
    case "prestador.cidade":
      return formatarTexto(contexto.prestador?.cidade);
    case "prestador.uf":
      return formatarTexto(contexto.prestador?.uf);

    // Contrato
    case "contrato.valor":
      return formatarValorMonetario(contexto.contrato?.valor);
    case "contrato.data_atual": {
      const dataExplicita = contexto.contrato?.data_atual;
      if (dataExplicita !== undefined) {
        return formatarDataBR(dataExplicita);
      }
      if (opcoes.preencherDataAtualAutomaticamente === false) {
        return null;
      }
      return formatarDataBR(opcoes.agora ?? new Date());
    }
    case "contrato.cidade_foro":
      return formatarTexto(contexto.contrato?.cidade_foro);

    default:
      return null;
  }
}

/**
 * Extrai a lista ordenada e sem duplicatas das chaves de variáveis encontradas
 * no texto do template (ex.: ["cliente.nome", "projeto.valor_total"]).
 */
export function extrairVariaveisTemplate(template: string): string[] {
  const encontradas: string[] = [];
  const vistas = new Set<string>();
  const regex = new RegExp(REGEX_VARIAVEL_TEMPLATE.source, "g");

  let match: RegExpExecArray | null;
  while ((match = regex.exec(template)) !== null) {
    const chave = match[1];
    if (!vistas.has(chave)) {
      vistas.add(chave);
      encontradas.push(chave);
    }
  }

  return encontradas;
}

/**
 * Interpola um template substituindo placeholders canônicos `{{grupo.campo}}`
 * de forma 100% determinística via regex, mantendo variáveis não preenchidas
 * intactas no texto renderizado para visibilidade no editor.
 */
export function interpolarTemplate(
  template: string,
  contexto: ContextoInterpolacaoTemplate = {},
  opcoes: OpcoesInterpolacaoTemplate = {}
): ResultadoInterpolacaoTemplate {
  const encontradas: string[] = [];
  const vistasEncontradas = new Set<string>();
  const pendentes: string[] = [];
  const vistasPendentes = new Set<string>();

  const regex = new RegExp(REGEX_VARIAVEL_TEMPLATE.source, "g");

  const textoRenderizado = template.replace(regex, (placeholder, chave: string) => {
    if (!vistasEncontradas.has(chave)) {
      vistasEncontradas.add(chave);
      encontradas.push(chave);
    }

    const valorResolvido = resolverVariavel(chave, contexto, opcoes);
    if (valorResolvido === null) {
      if (!vistasPendentes.has(chave)) {
        vistasPendentes.add(chave);
        pendentes.push(chave);
      }
      return placeholder;
    }

    return valorResolvido;
  });

  return {
    textoRenderizado,
    variaveisPendentes: pendentes,
    variaveisEncontradas: encontradas,
  };
}

const CONTEUDO_CONTRATO_DEV_SOFTWARE = `# CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE DESENVOLVIMENTO DE SOFTWARE

Pelo presente instrumento particular, de um lado:

**CONTRATANTE:** {{cliente.nome}}, representante da empresa {{cliente.empresa}}, inscrito(a) no CPF/CNPJ sob o nº {{cliente.documento}}, com endereço em {{cliente.endereco}}, e-mail {{cliente.email}} e telefone {{cliente.telefone}};

E, de outro lado:

**CONTRATADO(A):** {{prestador.nome}}, inscrito(a) no CPF/CNPJ sob o nº {{prestador.documento}}, residente/sediado(a) em {{prestador.endereco}}, {{prestador.cidade}}/{{prestador.uf}}, e-mail {{prestador.email}} e telefone {{prestador.telefone}};

Têm entre si justo e contratado o seguinte:

## CLÁUSULA 1 — DO OBJETO
O presente contrato tem por objeto a prestação de serviços técnicos especializados de desenvolvimento de software referentes ao projeto **{{projeto.titulo}}**, com escopo resumido em: {{projeto.descricao}}.

## CLÁUSULA 2 — DO ESCOPO E CONTROLE DE ALTERAÇÕES
1. A estimativa inicial de esforço técnico é de **{{projeto.horas_estimadas}} horas**.
2. Quaisquer funcionalidades, integrações ou alterações solicitadas pela CONTRATANTE que não estejam expressamente previstas no escopo inicial serão classificadas como **fora de escopo**, sujeitas a novo orçamento e aprovação por aditivo contratual.

## CLÁUSULA 3 — DOS PRAZOS
O início das atividades está previsto para **{{projeto.data_inicio}}**, com entrega final estimada para **{{projeto.data_entrega}}**, condicionada ao fornecimento tempestivo de acessos, conteúdos e aprovações pela CONTRATANTE.

## CLÁUSULA 4 — DO VALOR E CONDIÇÕES DE PAGAMENTO
Pelos serviços objeto deste contrato, a CONTRATANTE pagará ao(à) CONTRATADO(A) o valor total de **{{contrato.valor}}** (referência do projeto: {{projeto.valor_total}}), via PIX ou transferência bancária, sendo 50% (cinquenta por cento) na assinatura e 50% (cinquenta por cento) na entrega final.

## CLÁUSULA 5 — DA PROPRIEDADE INTELECTUAL
Nos termos da Lei nº 9.609/1998 (Lei do Software) e da Lei nº 9.610/1998, a cessão dos direitos patrimoniais sobre o código-fonte desenvolvido sob encomenda ocorrerá integralmente após a quitação total dos valores previstos neste contrato.

## CLÁUSULA 6 — DA CONFIDENCIALIDADE E LGPD
As partes comprometem-se a manter sigilo sobre informações estratégicas, credenciais e dados pessoais tratados durante a execução do projeto, em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).

## CLÁUSULA 7 — DA RESCISÃO
Qualquer das partes poderá rescindir o presente instrumento mediante aviso prévio escrito de 10 (dez) dias, sendo devidos os valores proporcionais às etapas e horas efetivamente executadas até a data do encerramento.

## CLÁUSULA 8 — DO FORO
Fica eleito o foro da comarca de **{{contrato.cidade_foro}}** para dirimir quaisquer controvérsias oriundas deste contrato, com renúncia expressa a qualquer outro.

{{prestador.cidade}}/{{prestador.uf}}, {{contrato.data_atual}}.

---

**CONTRATANTE:** {{cliente.nome}} ({{cliente.documento}})

**CONTRATADO(A):** {{prestador.nome}} ({{prestador.documento}})
`;

const ESTRUTURA_PROJETO_WEB: EstruturaTemplateProjeto = {
  colunas_config: [
    { id: "backlog", label: "Backlog", icon: "inbox" },
    { id: "todo", label: "A Fazer", icon: "list-todo" },
    { id: "in-progress", label: "Em Andamento", icon: "play" },
    { id: "review", label: "Revisão do Cliente", icon: "eye" },
    { id: "done", label: "Concluído", icon: "check-circle" },
  ],
  tarefas: [
    {
      titulo: "Briefing, Requisitos e Arquitetura",
      descricao:
        "Consolidar objetivos de negócio, fluxos principais, stack técnica e critérios de aceite com o cliente.",
      coluna: "todo",
      prioridade: "high",
      complexidade: "medium",
      horas_estimadas: 6,
      checklists: [
        {
          titulo: "Definições iniciais",
          itens: [
            "Validar escopo e restrições com o cliente",
            "Definir arquitetura de pastas, banco de dados e autenticação",
            "Confirmar cronograma de entregas parciais",
          ],
        },
      ],
    },
    {
      titulo: "Setup do Repositório, CI e Design System",
      descricao:
        "Configurar projeto base, lint, tipagem estrita, variáveis de ambiente e tokens visuais.",
      coluna: "todo",
      prioridade: "high",
      complexidade: "low",
      horas_estimadas: 4,
      checklists: [
        {
          titulo: "Fundação técnica",
          itens: [
            "Criar repositório e configurar .env.example",
            "Configurar tokens de tema, tipografia e componentes base",
            "Validar build e pipeline de testes automatizados",
          ],
        },
      ],
    },
    {
      titulo: "Desenvolvimento das Funcionalidades Core",
      descricao:
        "Implementar fluxos principais de frontend, regras de negócio e persistência de dados.",
      coluna: "backlog",
      prioridade: "high",
      complexidade: "high",
      horas_estimadas: 20,
      checklists: [
        {
          titulo: "Critérios de implementação",
          itens: [
            "Implementar telas e formulários com validação",
            "Integrar camadas de dados e estados de carregamento/erro",
            "Garantir responsividade em desktop e mobile",
          ],
        },
      ],
    },
    {
      titulo: "Testes, QA e Revisão de Segurança",
      descricao:
        "Executar testes automatizados, revisão de regras de acesso e validação ponta a ponta.",
      coluna: "backlog",
      prioridade: "medium",
      complexidade: "medium",
      horas_estimadas: 6,
      checklists: [
        {
          titulo: "Qualidade",
          itens: [
            "Executar suíte de testes unitários e de integração",
            "Validar regras de permissão e isolamento de dados",
            "Corrigir bugs levantados na revisão",
          ],
        },
      ],
    },
    {
      titulo: "Deploy em Produção e Handover",
      descricao:
        "Publicar versão final, configurar domínio/SSL e entregar documentação de uso ao cliente.",
      coluna: "backlog",
      prioridade: "medium",
      complexidade: "low",
      horas_estimadas: 4,
      checklists: [
        {
          titulo: "Go-live",
          itens: [
            "Publicar build de produção e validar variáveis de ambiente",
            "Realizar smoke test completo em produção",
            "Entregar documentação e acessos finais ao cliente",
          ],
        },
      ],
    },
  ],
};

const ITENS_CHECKLIST_ENTREGA: string[] = [
  "Todos os requisitos do escopo aprovado foram validados sem pendências críticas",
  "Build de produção, lint e testes automatizados estão passando 100%",
  "Layout verificado em resoluções desktop, tablet e mobile",
  "Variáveis de ambiente e segredos conferidos (nenhuma chave privada exposta no frontend)",
  "Regras de segurança, autenticação e permissões revisadas",
  "Domínio, HTTPS/SSL e redirecionamentos SPA verificados em produção",
  "Performance básica e tratamento de erros/estados vazios conferidos",
  "Documentação técnica, credenciais e guia rápido entregues ao cliente",
];

const ESTRUTURA_CHECKLIST_ENTREGA: EstruturaTemplateChecklist = {
  itens: ITENS_CHECKLIST_ENTREGA,
};

const CONTEUDO_EMAIL_ENVIO_CONTRATO = `Olá {{cliente.nome}},

Conforme alinhamos para o projeto **{{projeto.titulo}}**, segue em anexo o contrato de prestação de serviços para sua revisão e aceite.

Resumo das condições acordadas:
- Projeto: {{projeto.titulo}}
- Valor total: {{projeto.valor_total}}
- Início previsto: {{projeto.data_inicio}}
- Entrega estimada: {{projeto.data_entrega}}

Caso tenha qualquer dúvida ou deseje ajustar algum ponto antes da assinatura, estou à disposição por aqui.

Atenciosamente,
{{prestador.nome}}
{{prestador.email}} | {{prestador.telefone}}`;

const CONTEUDO_EMAIL_FOLLOWUP_ENTREGA = `Olá {{cliente.nome}},

Tudo bem? Estou passando para compartilhar uma atualização sobre a entrega do projeto **{{projeto.titulo}}** (prazo previsto: {{projeto.data_entrega}}).

Os principais entregáveis desta etapa já estão prontos para sua revisão e validação. Assim que puder conferir, por favor me avise se está tudo de acordo ou se gostaria de algum ajuste pontual.

Fico no aguardo do seu retorno!

Abraços,
{{prestador.nome}}
{{prestador.email}}`;

export const PRESETS_TEMPLATES_FMS: readonly PresetTemplateFMS[] = [
  {
    id: "preset-contrato-dev-software",
    tipo: "contrato",
    titulo: "Contrato de Desenvolvimento de Software Sob Demanda",
    descricao:
      "Minuta completa em PT-BR com cláusulas de escopo (anti-scope creep), prazos, pagamento, propriedade intelectual, LGPD e foro.",
    conteudo_texto: CONTEUDO_CONTRATO_DEV_SOFTWARE,
    estrutura_json: {},
    variaveis: extrairVariaveisTemplate(CONTEUDO_CONTRATO_DEV_SOFTWARE),
  },
  {
    id: "preset-projeto-web-fullstack",
    tipo: "projeto",
    titulo: "Projeto Web Full-Stack (Discovery ao Deploy)",
    descricao:
      "Estrutura pronta de projeto web com 5 colunas Kanban, 5 tarefas-marco (40h estimadas) e checklists técnicos de entrega.",
    conteudo_texto:
      "Template de projeto web completo contendo colunas customizadas, backlog inicial de 40h e checklists por etapa.",
    estrutura_json: ESTRUTURA_PROJETO_WEB as unknown as Record<string, unknown>,
    variaveis: [],
  },
  {
    id: "preset-checklist-entrega",
    tipo: "checklist",
    titulo: "Checklist de Entrega e Go-Live",
    descricao:
      "Lista de verificação padrão para revisão final, segurança, deploy e handover de projetos freelance.",
    conteudo_texto: ITENS_CHECKLIST_ENTREGA.map((item) => `- [ ] ${item}`).join(
      "\n"
    ),
    estrutura_json: ESTRUTURA_CHECKLIST_ENTREGA as unknown as Record<
      string,
      unknown
    >,
    variaveis: [],
  },
  {
    id: "preset-email-envio-contrato",
    tipo: "email",
    titulo: "Envio de Proposta e Contrato",
    descricao:
      "E-mail formal em PT-BR para encaminhar proposta comercial ou contrato em PDF com resumo de escopo, valor e prazos.",
    conteudo_texto: CONTEUDO_EMAIL_ENVIO_CONTRATO,
    estrutura_json: {
      assunto: "Contrato de prestação de serviços — {{projeto.titulo}}",
    },
    variaveis: extrairVariaveisTemplate(CONTEUDO_EMAIL_ENVIO_CONTRATO),
  },
  {
    id: "preset-email-followup-entrega",
    tipo: "email",
    titulo: "Follow-up de Entrega e Validação",
    descricao:
      "E-mail objetivo para acompanhar a aprovação de entregáveis e solicitar feedback do cliente.",
    conteudo_texto: CONTEUDO_EMAIL_FOLLOWUP_ENTREGA,
    estrutura_json: {
      assunto: "Atualização e entrega — {{projeto.titulo}}",
    },
    variaveis: extrairVariaveisTemplate(CONTEUDO_EMAIL_FOLLOWUP_ENTREGA),
  },
] as const;
