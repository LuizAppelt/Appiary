import { describe, expect, it } from "vitest";
import {
  PRESETS_TEMPLATES_FMS,
  VARIAVEIS_CANONICAS_TEMPLATE,
  extrairVariaveisTemplate,
  formatarDataBR,
  interpolarTemplate,
  type ContextoInterpolacaoTemplate,
  type EstruturaTemplateChecklist,
  type EstruturaTemplateProjeto,
} from "./interpolador-template";

describe("interpolador-template", () => {
  const contextoCompleto: ContextoInterpolacaoTemplate = {
    cliente: {
      nome: "Maria Silva",
      empresa: "Acme Tecnologia Ltda",
      documento: "12.345.678/0001-90",
      email: "maria@acme.com.br",
      telefone: "(11) 99999-0000",
      endereco: "Av. Paulista, 1000 - São Paulo/SP",
    },
    projeto: {
      titulo: "Portal B2B Appiary",
      descricao: "Desenvolvimento de portal web com painel administrativo",
      valor_total: 12500.5,
      data_inicio: "2026-12-10",
      data_entrega: "2027-01-25T18:00:00.000Z",
      horas_estimadas: 80,
    },
    prestador: {
      nome: "João Pereira",
      documento: "123.456.789-00",
      email: "joao@freela.dev",
      telefone: "(21) 98888-1111",
      endereco: "Rua das Flores, 42",
      cidade: "Curitiba",
      uf: "PR",
    },
    contrato: {
      valor: 4500,
      data_atual: "2026-12-06",
      cidade_foro: "Curitiba/PR",
    },
  };

  it("interpola todas as 22 variaveis canonicas com formatacao PT-BR e dd/MM/yyyy", () => {
    const template = VARIAVEIS_CANONICAS_TEMPLATE.map(
      (v) => `${v.chave}=${v.placeholder}`
    ).join("\n");

    const resultado = interpolarTemplate(template, contextoCompleto);

    expect(resultado.variaveisPendentes).toEqual([]);
    expect(resultado.variaveisEncontradas).toHaveLength(22);

    expect(resultado.textoRenderizado).toContain("cliente.nome=Maria Silva");
    expect(resultado.textoRenderizado).toContain(
      "cliente.empresa=Acme Tecnologia Ltda"
    );
    expect(resultado.textoRenderizado).toContain(
      "cliente.documento=12.345.678/0001-90"
    );
    expect(resultado.textoRenderizado).toContain(
      "projeto.valor_total=R$ 12.500,50"
    );
    expect(resultado.textoRenderizado).toContain(
      "projeto.data_inicio=10/12/2026"
    );
    expect(resultado.textoRenderizado).toContain(
      "projeto.data_entrega=25/01/2027"
    );
    expect(resultado.textoRenderizado).toContain("projeto.horas_estimadas=80");
    expect(resultado.textoRenderizado).toContain("prestador.nome=João Pereira");
    expect(resultado.textoRenderizado).toContain("prestador.uf=PR");
    expect(resultado.textoRenderizado).toContain("contrato.valor=R$ 4.500,00");
    expect(resultado.textoRenderizado).toContain(
      "contrato.data_atual=06/12/2026"
    );
    expect(resultado.textoRenderizado).toContain(
      "contrato.cidade_foro=Curitiba/PR"
    );
  });

  it("preserva placeholders nao preenchidos no texto renderizado e lista variaveisPendentes sem duplicatas", () => {
    const template =
      "Cliente: {{cliente.nome}} ({{cliente.documento}}). Repetindo {{cliente.documento}} e {{desconhecida.campo}}.";

    const resultado = interpolarTemplate(template, {
      cliente: { nome: "Ana Costa", documento: "" },
    });

    expect(resultado.textoRenderizado).toBe(
      "Cliente: Ana Costa ({{cliente.documento}}). Repetindo {{cliente.documento}} e {{desconhecida.campo}}."
    );
    expect(resultado.variaveisEncontradas).toEqual([
      "cliente.nome",
      "cliente.documento",
      "desconhecida.campo",
    ]);
    expect(resultado.variaveisPendentes).toEqual([
      "cliente.documento",
      "desconhecida.campo",
    ]);
  });

  it("aceita prestador.nome_completo como fallback para compatibilidade com UsuarioDoc", () => {
    const resultado = interpolarTemplate("Prestador: {{prestador.nome}}", {
      prestador: { nome_completo: "Carlos Andrade" },
    });

    expect(resultado.textoRenderizado).toBe("Prestador: Carlos Andrade");
    expect(resultado.variaveisPendentes).toEqual([]);
  });

  it("preenche contrato.data_atual automaticamente via opcoes.agora e permite desabilitar no modo template", () => {
    const agora = new Date("2026-08-19T12:00:00.000Z");

    const comAuto = interpolarTemplate(
      "Emitido em {{contrato.data_atual}}",
      {},
      { agora }
    );
    expect(comAuto.textoRenderizado).toBe("Emitido em 19/08/2026");
    expect(comAuto.variaveisPendentes).toEqual([]);

    const modoTemplate = interpolarTemplate(
      "Emitido em {{contrato.data_atual}}",
      {},
      { agora, preencherDataAtualAutomaticamente: false }
    );
    expect(modoTemplate.textoRenderizado).toBe(
      "Emitido em {{contrato.data_atual}}"
    );
    expect(modoTemplate.variaveisPendentes).toEqual(["contrato.data_atual"]);
  });

  it("nunca executa expressoes arbitrarias e ignora chaves fora do padrao regex", () => {
    const template =
      "Teste {{1+1}} e {{process.exit()}} e {{cliente.NOME}} e {{cliente.nome}}";
    const resultado = interpolarTemplate(template, {
      cliente: { nome: "Lucas" },
    });

    expect(resultado.textoRenderizado).toBe(
      "Teste {{1+1}} e {{process.exit()}} e {{cliente.NOME}} e Lucas"
    );
    expect(resultado.variaveisEncontradas).toEqual(["cliente.nome"]);
    expect(resultado.variaveisPendentes).toEqual([]);
  });

  it("formata datas em dd/MM/yyyy corretamente para diferentes entradas", () => {
    expect(formatarDataBR("2026-02-05")).toBe("05/02/2026");
    expect(formatarDataBR("2026-02-05T00:00:00.000Z")).toBe("05/02/2026");
    expect(formatarDataBR("05/02/2026")).toBe("05/02/2026");
    expect(formatarDataBR(new Date("2026-07-04T00:00:00.000Z"))).toBe(
      "04/07/2026"
    );
    expect(formatarDataBR("")).toBeNull();
    expect(formatarDataBR(null)).toBeNull();
  });

  it("extrai variaveis unicas em ordem de aparicao", () => {
    const vars = extrairVariaveisTemplate(
      "{{cliente.nome}} - {{projeto.titulo}} - {{cliente.nome}}"
    );
    expect(vars).toEqual(["cliente.nome", "projeto.titulo"]);
  });

  it("exporta catalogo canonico estruturado nos 4 grupos esperados", () => {
    const grupos = new Set(VARIAVEIS_CANONICAS_TEMPLATE.map((v) => v.grupo));
    expect(grupos).toEqual(
      new Set(["cliente", "projeto", "prestador", "contrato"])
    );
    expect(VARIAVEIS_CANONICAS_TEMPLATE).toHaveLength(22);
  });

  it("exporta presets FMS completos (contrato, projeto web e checklist) prontos para uso", () => {
    const contrato = PRESETS_TEMPLATES_FMS.find((p) => p.tipo === "contrato");
    const projeto = PRESETS_TEMPLATES_FMS.find((p) => p.tipo === "projeto");
    const checklist = PRESETS_TEMPLATES_FMS.find((p) => p.tipo === "checklist");

    expect(contrato).toBeDefined();
    expect(projeto).toBeDefined();
    expect(checklist).toBeDefined();

    // Contrato preset interpola 100% sem pendencias com contexto completo
    const renderContrato = interpolarTemplate(
      contrato!.conteudo_texto,
      contextoCompleto
    );
    expect(renderContrato.variaveisPendentes).toEqual([]);
    expect(renderContrato.textoRenderizado).toContain("Maria Silva");
    expect(renderContrato.textoRenderizado).toContain("R$ 4.500,00");
    expect(renderContrato.textoRenderizado).toContain("06/12/2026");

    // Projeto preset tem colunas, tarefas e checklists
    const estruturaProjeto = projeto!.estrutura_json as unknown as EstruturaTemplateProjeto;
    expect(estruturaProjeto.colunas_config.length).toBeGreaterThanOrEqual(4);
    expect(estruturaProjeto.tarefas.length).toBeGreaterThanOrEqual(3);
    expect(
      estruturaProjeto.tarefas.every(
        (t) => Array.isArray(t.checklists) && t.checklists.length > 0
      )
    ).toBe(true);

    // Checklist preset tem itens estruturados
    const estruturaChecklist =
      checklist!.estrutura_json as unknown as EstruturaTemplateChecklist;
    expect(estruturaChecklist.itens.length).toBeGreaterThanOrEqual(5);
  });
});
