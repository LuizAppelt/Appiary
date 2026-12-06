import { describe, expect, it } from "vitest";
import {
  calcularRentabilidadeProjeto,
  formatarHoras,
  formatarMoedaBRL,
} from "./rentabilidade";

describe("calcularRentabilidadeProjeto", () => {
  const agoraFixo = new Date("2026-12-15T15:00:00.000Z");

  describe("projetos com cobrança fixa", () => {
    it("retorna status saudavel quando consumo < 80%, valor/hora >= meta e sem scope creep", () => {
      const resultado = calcularRentabilidadeProjeto(
        {
          tipo_cobranca: "fixo",
          valor_total: 4000,
          valor_hora_meta: 150,
          horas_estimadas: 25,
        },
        [{ id: "c1", fora_escopo: false }],
        [
          {
            id_cartao: "c1",
            duracao_segundos: 15 * 3600,
            iniciado_em: "2026-12-10T10:00:00.000Z",
            finalizado_em: "2026-12-10T15:00:00.000Z",
            faturavel: true,
          },
        ],
        agoraFixo
      );

      expect(resultado.horas_realizadas).toBeCloseTo(15, 5);
      expect(resultado.horas_faturaveis).toBeCloseTo(15, 5);
      expect(resultado.horas_fora_escopo).toBe(0);
      expect(resultado.valor_hora_real).toBeCloseTo(4000 / 15, 5);
      expect(resultado.faturamento_acumulado).toBe(4000);
      expect(resultado.consumo_horas_pct).toBeCloseTo(60, 5);
      expect(resultado.status_saude).toBe("saudavel");
      expect(resultado.motivos_alerta).toEqual([]);
      expect(resultado.possui_sessao_ativa).toBe(false);
    });

    it("trata divisao por zero quando nao ha horas registradas nem horas estimadas", () => {
      const resultado = calcularRentabilidadeProjeto(
        {
          tipo_cobranca: "fixo",
          valor_total: 5000,
          valor_hora_meta: 200,
          horas_estimadas: 0,
        },
        [],
        [],
        agoraFixo
      );

      expect(resultado.horas_realizadas).toBe(0);
      expect(resultado.valor_hora_real).toBe(200);
      expect(resultado.consumo_horas_pct).toBe(0);
      expect(resultado.faturamento_acumulado).toBe(5000);
      expect(resultado.status_saude).toBe("saudavel");
      expect(resultado.motivos_alerta).toEqual([]);
    });

    it("marca como atencao quando consumo >= 80% e <= 100%", () => {
      const resultado = calcularRentabilidadeProjeto(
        {
          tipo_cobranca: "fixo",
          valor_total: 4000,
          valor_hora_meta: 150,
          horas_estimadas: 20,
        },
        [{ id: "c1", fora_escopo: false }],
        [
          {
            id_cartao: "c1",
            duracao_segundos: 16 * 3600, // 80%
            iniciado_em: "2026-12-10T10:00:00.000Z",
            finalizado_em: "2026-12-10T14:00:00.000Z",
            faturavel: true,
          },
        ],
        agoraFixo
      );

      expect(resultado.consumo_horas_pct).toBeCloseTo(80, 5);
      expect(resultado.status_saude).toBe("atencao");
      expect(resultado.motivos_alerta.length).toBe(1);
      expect(resultado.motivos_alerta[0]).toContain("80%");
    });

    it("marca como atencao quando valor_hora_real fica abaixo da meta mesmo com consumo < 80%", () => {
      const resultado = calcularRentabilidadeProjeto(
        {
          tipo_cobranca: "fixo",
          valor_total: 1000,
          valor_hora_meta: 150,
          horas_estimadas: 20,
        },
        [{ id: "c1", fora_escopo: false }],
        [
          {
            id_cartao: "c1",
            duracao_segundos: 10 * 3600, // 50% consumo, mas R$ 100/h < R$ 150/h
            iniciado_em: "2026-12-10T10:00:00.000Z",
            finalizado_em: "2026-12-10T20:00:00.000Z",
            faturavel: true,
          },
        ],
        agoraFixo
      );

      expect(resultado.consumo_horas_pct).toBeCloseTo(50, 5);
      expect(resultado.valor_hora_real).toBeCloseTo(100, 5);
      expect(resultado.status_saude).toBe("atencao");
      expect(resultado.motivos_alerta[0]).toContain("abaixo da meta");
    });

    it("marca como critico quando consumo > 100%", () => {
      const resultado = calcularRentabilidadeProjeto(
        {
          tipo_cobranca: "fixo",
          valor_total: 3000,
          valor_hora_meta: 100,
          horas_estimadas: 20,
        },
        [{ id: "c1", fora_escopo: false }],
        [
          {
            id_cartao: "c1",
            duracao_segundos: 22 * 3600, // 110%
            iniciado_em: "2026-12-10T10:00:00.000Z",
            finalizado_em: "2026-12-11T08:00:00.000Z",
            faturavel: true,
          },
        ],
        agoraFixo
      );

      expect(resultado.consumo_horas_pct).toBeCloseTo(110, 5);
      expect(resultado.status_saude).toBe("critico");
      expect(resultado.motivos_alerta.some((m) => m.includes("110%"))).toBe(true);
    });

    it("marca como critico quando detecta scope creep (horas_fora_escopo > 0)", () => {
      const resultado = calcularRentabilidadeProjeto(
        {
          tipo_cobranca: "fixo",
          valor_total: 5000,
          valor_hora_meta: 150,
          horas_estimadas: 30,
        },
        [
          { id: "c1", fora_escopo: false },
          { id: "c2", fora_escopo: true },
        ],
        [
          {
            id_cartao: "c1",
            duracao_segundos: 8 * 3600,
            iniciado_em: "2026-12-10T10:00:00.000Z",
            finalizado_em: "2026-12-10T18:00:00.000Z",
            faturavel: true,
          },
          {
            id_cartao: "c2",
            duracao_segundos: 2.5 * 3600,
            iniciado_em: "2026-12-11T10:00:00.000Z",
            finalizado_em: "2026-12-11T12:30:00.000Z",
            faturavel: true,
          },
        ],
        agoraFixo
      );

      expect(resultado.horas_realizadas).toBeCloseTo(10.5, 5);
      expect(resultado.horas_fora_escopo).toBeCloseTo(2.5, 5);
      expect(resultado.consumo_horas_pct).toBeCloseTo(35, 5);
      expect(resultado.status_saude).toBe("critico");
      expect(
        resultado.motivos_alerta.some((m) => m.includes("Scope creep"))
      ).toBe(true);
    });
  });

  describe("projetos por hora", () => {
    it("calcula faturamento_acumulado somente sobre horas faturaveis e mantem valor_hora_real igual a meta", () => {
      const resultado = calcularRentabilidadeProjeto(
        {
          tipo_cobranca: "hora",
          valor_total: 0,
          valor_hora_meta: 180,
          horas_estimadas: 40,
        },
        [{ id: "c1", fora_escopo: false }],
        [
          {
            id_cartao: "c1",
            duracao_segundos: 10 * 3600,
            iniciado_em: "2026-12-05T09:00:00.000Z",
            finalizado_em: "2026-12-05T19:00:00.000Z",
            faturavel: true,
          },
          {
            id_cartao: "c1",
            duracao_segundos: 2 * 3600,
            iniciado_em: "2026-12-06T09:00:00.000Z",
            finalizado_em: "2026-12-06T11:00:00.000Z",
            faturavel: false,
          },
        ],
        agoraFixo
      );

      expect(resultado.horas_realizadas).toBeCloseTo(12, 5);
      expect(resultado.horas_faturaveis).toBeCloseTo(10, 5);
      expect(resultado.valor_hora_real).toBe(180);
      expect(resultado.faturamento_acumulado).toBeCloseTo(1800, 5);
      expect(resultado.status_saude).toBe("saudavel");
    });
  });

  describe("projetos recorrentes", () => {
    it("calcula valor_hora_real com base apenas em horas_realizadas_mes do mes corrente", () => {
      const resultado = calcularRentabilidadeProjeto(
        {
          tipo_cobranca: "recorrente",
          valor_total: 3000,
          valor_hora_meta: 200,
          horas_estimadas: 20,
        },
        [{ id: "c1", fora_escopo: false }],
        [
          // Mes anterior (novembro): nao entra em horas_realizadas_mes
          {
            id_cartao: "c1",
            duracao_segundos: 5 * 3600,
            iniciado_em: "2026-11-20T10:00:00.000Z",
            finalizado_em: "2026-11-20T15:00:00.000Z",
            faturavel: true,
          },
          // Mes atual (dezembro): 10h -> R$ 3000 / 10h = R$ 300/h >= R$ 200/h
          {
            id_cartao: "c1",
            duracao_segundos: 10 * 3600,
            iniciado_em: "2026-12-05T10:00:00.000Z",
            finalizado_em: "2026-12-05T20:00:00.000Z",
            faturavel: true,
          },
        ],
        agoraFixo
      );

      expect(resultado.horas_realizadas).toBeCloseTo(15, 5);
      expect(resultado.horas_realizadas_mes).toBeCloseTo(10, 5);
      expect(resultado.valor_hora_real).toBeCloseTo(300, 5);
      expect(resultado.faturamento_acumulado).toBe(3000);
      expect(resultado.status_saude).toBe("saudavel");
    });

    it("retorna valor_hora_meta quando horas_realizadas_mes e zero", () => {
      const resultado = calcularRentabilidadeProjeto(
        {
          tipo_cobranca: "recorrente",
          valor_total: 3000,
          valor_hora_meta: 200,
          horas_estimadas: 20,
        },
        [{ id: "c1", fora_escopo: false }],
        [
          {
            id_cartao: "c1",
            duracao_segundos: 5 * 3600,
            iniciado_em: "2026-11-20T10:00:00.000Z",
            finalizado_em: "2026-11-20T15:00:00.000Z",
            faturavel: true,
          },
        ],
        agoraFixo
      );

      expect(resultado.horas_realizadas_mes).toBe(0);
      expect(resultado.valor_hora_real).toBe(200);
    });
  });

  describe("sessoes ativas (finalizado_em === null)", () => {
    it("soma segundos decorridos ate agora de forma deterministica", () => {
      const resultado = calcularRentabilidadeProjeto(
        {
          tipo_cobranca: "hora",
          valor_total: 0,
          valor_hora_meta: 100,
          horas_estimadas: 10,
        },
        [{ id: "c1", fora_escopo: false }],
        [
          {
            id_cartao: "c1",
            duracao_segundos: 3600, // 1h concluida
            iniciado_em: "2026-12-15T10:00:00.000Z",
            finalizado_em: "2026-12-15T11:00:00.000Z",
            faturavel: true,
          },
          {
            id_cartao: "c1",
            duracao_segundos: 0,
            iniciado_em: "2026-12-15T13:30:00.000Z", // 1.5h ate 15:00:00Z
            finalizado_em: null,
            faturavel: true,
          },
        ],
        agoraFixo
      );

      expect(resultado.possui_sessao_ativa).toBe(true);
      expect(resultado.segundos_totais).toBe(9000);
      expect(resultado.horas_realizadas).toBeCloseTo(2.5, 5);
      expect(resultado.faturamento_acumulado).toBeCloseTo(250, 5);
    });

    it("nao produz segundos negativos quando iniciado_em esta no futuro", () => {
      const resultado = calcularRentabilidadeProjeto(
        {
          tipo_cobranca: "fixo",
          valor_total: 2000,
          valor_hora_meta: 100,
          horas_estimadas: 20,
        },
        [],
        [
          {
            id_cartao: "c1",
            duracao_segundos: 0,
            iniciado_em: "2026-12-15T16:00:00.000Z",
            finalizado_em: null,
            faturavel: true,
          },
        ],
        agoraFixo
      );

      expect(resultado.possui_sessao_ativa).toBe(true);
      expect(resultado.horas_realizadas).toBe(0);
    });
  });

  describe("helpers de formatacao", () => {
    it("formata moeda BRL com espaco comum", () => {
      expect(formatarMoedaBRL(4500)).toBe("R$ 4.500,00");
      expect(formatarMoedaBRL(1234.5)).toBe("R$ 1.234,50");
      expect(formatarMoedaBRL(0)).toBe("R$ 0,00");
      expect(formatarMoedaBRL(Number.NaN)).toBe("R$ 0,00");
    });

    it("formata horas em padrao legivel PT-BR", () => {
      expect(formatarHoras(0)).toBe("0h");
      expect(formatarHoras(-2)).toBe("0h");
      expect(formatarHoras(0.5)).toBe("30m");
      expect(formatarHoras(2)).toBe("2h");
      expect(formatarHoras(1.5)).toBe("1h 30m");
      expect(formatarHoras(2.0834)).toBe("2h 05m");
    });
  });
});
