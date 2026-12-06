// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  ROTAS_API_IA,
  type SaidaEntrevistaContrato,
  type SaidaExplicarClausula,
  type SaidaGerarContrato,
  type SaidaRefinarContrato,
} from "@/lib/ia/tipos-ia";
import type { ContextoInterpolacaoTemplate } from "@/lib/interpolador-template";
import { AssistenteContratoIA } from "./AssistenteContratoIA";

const mockChamarApiIa = vi.fn();
const mockLerStreamContrato = vi.fn();

vi.mock("@/lib/ia/cliente-ia", () => ({
  chamarApiIa: (...args: unknown[]) => mockChamarApiIa(...args),
  lerStreamContrato: (...args: unknown[]) => mockLerStreamContrato(...args),
  ErroApiIa: class ErroApiIaMock extends Error {
    status = 500;
    codigoErro = "ERRO_DESCONHECIDO";
    cancelado = false;
  },
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

const PERGUNTA_PASSO_1: SaidaEntrevistaContrato = {
  bloco: "objeto_entregaveis",
  progresso_atual: 1,
  progresso_total: 9,
  entrevista_concluida: false,
  pergunta: "Quais entregas principais fazem parte deste projeto?",
  entenda_essa_clausula: {
    por_que_importa: "Define exatamente o que você precisa entregar.",
    risco_se_omitir: "O cliente pode cobrar funcionalidades extras sem pagar.",
    dica_pratica: "Liste os módulos principais e critérios de aceite.",
  },
  opcoes_rapidas: [
    {
      id: "opt-1",
      rotulo: "Escopo fechado com entregáveis claros",
      perfil: "equilibrado",
      recomendada: true,
      valor_resposta:
        "Desenvolvimento de landing page e painel administrativo conforme escopo aprovado.",
    },
  ],
  resumo_parcial_clausula: "",
};

const PERGUNTA_CONCLUIDA: SaidaEntrevistaContrato = {
  bloco: "vinculo_foro",
  progresso_atual: 9,
  progresso_total: 9,
  entrevista_concluida: true,
  pergunta: "",
  entenda_essa_clausula: {
    por_que_importa: "Define o foro competente.",
    risco_se_omitir: "Dificulta cobrança judicial.",
    dica_pratica: "Use sua comarca.",
  },
  opcoes_rapidas: [],
  resumo_parcial_clausula: "Escopo fechado de landing page e painel.",
};

const CONTRATO_GERADO_MOCK: SaidaGerarContrato = {
  titulo_sugerido: "Contrato de Desenvolvimento — Portal Acme",
  preambulo_markdown:
    "# CONTRATO DE PRESTAÇÃO DE SERVIÇOS\n\n**CONTRATANTE:** {{cliente.nome}}, CPF/CNPJ {{cliente.documento}}.",
  clausulas: [
    {
      id: "cl-1",
      numero: 1,
      titulo: "DO OBJETO",
      conteudo_markdown:
        "O presente contrato refere-se ao projeto **{{projeto.titulo}}** no valor de **{{projeto.valor_total}}**.",
      resumo_leigo: "Explica o que será entregue e por qual valor.",
    },
    {
      id: "cl-2",
      numero: 2,
      titulo: "DAS REVISÕES",
      conteudo_markdown:
        "Estão incluídas até **2 (duas) rodadas de revisão** sem custo adicional.",
      resumo_leigo: "Limita alterações gratuitas para evitar retrabalho.",
    },
  ],
  bloco_assinaturas_markdown:
    "---\n\n**CONTRATANTE:** {{cliente.nome}}\n\n**CONTRATADO(A):** {{prestador.nome}}",
  variaveis_utilizadas: [
    "cliente.nome",
    "cliente.documento",
    "projeto.titulo",
    "projeto.valor_total",
    "prestador.nome",
  ],
  checklist_revisao_humana: [
    "Confirmar CPF/CNPJ do cliente antes do envio.",
  ],
  aviso_legal:
    "Aviso legal: Esta minuta é um modelo referencial gerado por IA e não substitui um advogado.",
  usage: {
    modelo: "gemini-3.8-flash",
    tokens_total: 1250,
  },
};

const EXPLICACAO_CLAUSULA_MOCK: SaidaExplicarClausula = {
  traducao_simples: "Você fará até duas rodadas de ajustes incluídas no valor.",
  como_te_protege: "Evita que o cliente peça alterações infinitas de graça.",
  pontos_de_atencao: ["Defina o prazo máximo para o cliente pedir revisões."],
  nivel_protecao_freelancer: "alto",
  sugestoes_ajuste: ["Cobrar R$ 150/h por revisão extra"],
};

const REFINAMENTO_COM_RISCO_MOCK: SaidaRefinarContrato = {
  clausulas_atualizadas: [
    CONTRATO_GERADO_MOCK.clausulas[0],
    {
      ...CONTRATO_GERADO_MOCK.clausulas[1],
      conteudo_markdown:
        "A CONTRATANTE terá direito a **revisões ilimitadas** sem custo adicional.",
      foi_alterada: true,
    },
  ],
  resumo_alteracoes:
    "Cláusula 2 alterada para conceder revisões ilimitadas conforme solicitado.",
  alerta_risco:
    "Atenção: conceder revisões ilimitadas expõe o freelancer a retrabalho sem limite e queda severa de rentabilidade.",
};

const CONTEXTO_INTERPOLACAO: ContextoInterpolacaoTemplate = {
  cliente: {
    nome: "Maria Silva",
    empresa: "Acme Ltda",
    documento: null, // intencionalmente pendente para testar indicador
  },
  projeto: {
    titulo: "Portal Acme",
    valor_total: 4500,
  },
  prestador: {
    nome: "João Dev",
    cidade: "São Paulo",
    uf: "SP",
  },
};

describe("AssistenteContratoIA", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("exibe o BannerAvisoLegal fixo, conduz a entrevista (Passo 1 de 9) e gera o contrato via streaming", async () => {
    mockChamarApiIa
      .mockResolvedValueOnce(PERGUNTA_PASSO_1)
      .mockResolvedValueOnce(PERGUNTA_CONCLUIDA);
    mockLerStreamContrato.mockImplementation(async (_payload, callbacks) => {
      callbacks?.onStatus?.("Redigindo cláusulas...");
      callbacks?.onDelta?.("# CONTRATO...");
      return CONTRATO_GERADO_MOCK;
    });

    const onSalvarContrato = vi.fn();
    const onSalvarComoTemplate = vi.fn();

    render(
      <AssistenteContratoIA
        contextoInterpolacao={CONTEXTO_INTERPOLACAO}
        contextoProjeto={{
          titulo: "Portal Acme",
          valor_total: 4500,
          cliente_nome: "Maria Silva",
        }}
        onSalvarContrato={onSalvarContrato}
        onSalvarComoTemplate={onSalvarComoTemplate}
      />
    );

    // BannerAvisoLegal fixo sempre visível
    const bannerLegal = screen.getByTestId("banner-aviso-legal");
    expect(bannerLegal).toBeDefined();
    expect(bannerLegal.textContent).toContain("advogado");

    // Passo 1 de 9 carregado
    expect(await screen.findByText("Passo 1 de 9")).toBeDefined();
    expect(
      screen.getByText("Quais entregas principais fazem parte deste projeto?")
    ).toBeDefined();

    // Accordion "Entenda essa cláusula"
    const botaoEntenda = screen.getByRole("button", {
      name: /Entenda essa cláusula/i,
    });
    fireEvent.click(botaoEntenda);
    expect(
      screen.getByText("Define exatamente o que você precisa entregar.")
    ).toBeDefined();

    // Seleciona chip de tom Protetivo
    const chipProtetivo = screen.getByRole("button", { name: /Protetivo/i });
    fireEvent.click(chipProtetivo);
    expect(chipProtetivo.getAttribute("aria-pressed")).toBe("true");

    // Responde clicando na opção rápida
    const opcaoRapida = screen.getByRole("button", {
      name: /Escopo fechado com entregáveis claros/i,
    });
    fireEvent.click(opcaoRapida);

    // Aguarda conclusão da entrevista e clica em Gerar Contrato
    const botaoGerar = await screen.findByRole("button", {
      name: /Gerar Contrato com IA/i,
    });
    fireEvent.click(botaoGerar);

    // Preview atualizado com o contrato gerado
    await waitFor(() => {
      expect(
        screen.getByText("Contrato de Desenvolvimento — Portal Acme")
      ).toBeDefined();
    });

    expect(mockLerStreamContrato).toHaveBeenCalledTimes(1);

    // Salvar Contrato e Salvar como Template
    fireEvent.click(screen.getByRole("button", { name: /Salvar Contrato/i }));
    expect(onSalvarContrato).toHaveBeenCalledWith(
      expect.objectContaining({
        titulo: "Contrato de Desenvolvimento — Portal Acme",
        conteudoMarkdown: expect.stringContaining("{{cliente.nome}}"),
      })
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Salvar como Template/i })
    );
    expect(onSalvarComoTemplate).toHaveBeenCalledWith(
      expect.objectContaining({
        conteudoMarkdown: expect.stringContaining("{{projeto.titulo}}"),
      })
    );
  });

  it("alterna entre modo Preenchido e modo Template ({{variáveis}}) e mostra variáveis pendentes", async () => {
    mockChamarApiIa.mockResolvedValueOnce(PERGUNTA_CONCLUIDA);
    mockLerStreamContrato.mockResolvedValueOnce(CONTRATO_GERADO_MOCK);

    render(
      <AssistenteContratoIA
        contextoInterpolacao={CONTEXTO_INTERPOLACAO}
      />
    );

    const botaoGerar = await screen.findByRole("button", {
      name: /Gerar Contrato com IA/i,
    });
    fireEvent.click(botaoGerar);

    const previewDoc = await screen.findByTestId("preview-contrato-documento");

    // Modo Preenchido (padrão): interpola cliente.nome, projeto.titulo e projeto.valor_total
    expect(previewDoc.textContent).toContain("Maria Silva");
    expect(previewDoc.textContent).toContain("Portal Acme");
    expect(previewDoc.textContent).toContain("4.500,00");

    // Variável pendente {{cliente.documento}} aparece no indicador clicável
    const indicadorPendentes = screen.getByTestId(
      "indicador-variaveis-pendentes"
    );
    expect(indicadorPendentes.textContent).toContain("{{cliente.documento}}");

    // Alterna para modo Template ({{variáveis}})
    fireEvent.click(
      screen.getByRole("button", { name: /Template \(\{\{variáveis\}\}\)/i })
    );
    expect(previewDoc.textContent).toContain("{{cliente.nome}}");
    expect(previewDoc.textContent).toContain("{{projeto.titulo}}");
    expect(previewDoc.textContent).toContain("{{projeto.valor_total}}");

    // Alterna para Editar Manualmente
    fireEvent.click(
      screen.getByRole("button", { name: /Editar Manualmente/i })
    );
    const editorManual = screen.getByLabelText(
      /Editor manual do contrato em Markdown/i
    ) as HTMLTextAreaElement;
    expect(editorManual.value).toContain("{{cliente.nome}}");
  });

  it("exibe banner amarelo de alerta_risco no refinamento e desfaz alteração via pilha de undo", async () => {
    mockChamarApiIa.mockImplementation(async (rota: string) => {
      if (rota === ROTAS_API_IA.CONTRATO_ENTREVISTA) {
        return PERGUNTA_CONCLUIDA;
      }
      if (rota === ROTAS_API_IA.CONTRATO_REFINAR) {
        return REFINAMENTO_COM_RISCO_MOCK;
      }
      if (rota === ROTAS_API_IA.CONTRATO_EXPLICAR_CLAUSULA) {
        return EXPLICACAO_CLAUSULA_MOCK;
      }
      throw new Error(`Rota não esperada: ${rota}`);
    });
    mockLerStreamContrato.mockResolvedValueOnce(CONTRATO_GERADO_MOCK);

    render(
      <AssistenteContratoIA contextoInterpolacao={CONTEXTO_INTERPOLACAO} />
    );

    const botaoGerar = await screen.findByRole("button", {
      name: /Gerar Contrato com IA/i,
    });
    fireEvent.click(botaoGerar);

    await screen.findByTestId("clausula-card-cl-2");

    // Testa botão "Entenda" na cláusula 2 e cache em memória
    const botaoEntendaCl2 = screen.getByRole("button", {
      name: /Entenda a cláusula Cláusula 2 — DAS REVISÕES/i,
    });
    fireEvent.click(botaoEntendaCl2);
    expect(
      await screen.findByText(
        "Você fará até duas rodadas de ajustes incluídas no valor."
      )
    ).toBeDefined();

    // Fecha e reabre popover: não deve chamar a API novamente (cache em memória)
    fireEvent.click(botaoEntendaCl2);
    fireEvent.click(botaoEntendaCl2);
    const chamadasExplicar = mockChamarApiIa.mock.calls.filter(
      (call) => call[0] === ROTAS_API_IA.CONTRATO_EXPLICAR_CLAUSULA
    );
    expect(chamadasExplicar).toHaveLength(1);

    // Envia instrução arriscada no chat de refinamento
    const campoInstrucao = screen.getByPlaceholderText(
      /Permita 2 rodadas de revisão/i
    );
    fireEvent.change(campoInstrucao, {
      target: { value: "Coloque revisões ilimitadas sem custo" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Aplicar ajuste/i }));

    // Banner amarelo de alerta_risco deve aparecer e cláusula deve atualizar
    const bannerRisco = await screen.findByTestId("banner-alerta-risco");
    expect(bannerRisco.textContent).toContain("revisões ilimitadas");
    expect(screen.getByTestId("clausula-card-cl-2").textContent).toContain(
      "revisões ilimitadas"
    );

    // Clica em Desfazer (undo) e valida restauração da cláusula original
    const botaoDesfazer = screen.getByRole("button", { name: /^Desfazer \(1\)$/i });
    fireEvent.click(botaoDesfazer);

    await waitFor(() => {
      expect(screen.getByTestId("clausula-card-cl-2").textContent).toContain(
        "2 (duas) rodadas de revisão"
      );
    });
    expect(screen.queryByTestId("banner-alerta-risco")).toBeNull();
  });
});
