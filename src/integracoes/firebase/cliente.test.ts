import { describe, it, expect } from "vitest";
import {
  COLECOES_FIRESTORE,
  normalizarIso,
} from "@/integracoes/firebase/tipos";
import {
  firebaseConfigurado,
  obterAuthObrigatorio,
  obterFirestoreObrigatorio,
} from "@/integracoes/firebase/cliente";
import { normalizarUrlAvatar } from "@/lib/autenticacao/provedor-autenticacao";
import { sanitizarMetadadosFirestore } from "@/lib/auditoria/servico-auditoria";

describe("Integração Firebase — Cliente e Contrato Canônico", () => {
  it("expõe todos os nomes canônicos das coleções em PT-BR snake_case", () => {
    expect(COLECOES_FIRESTORE.USUARIOS).toBe("usuarios");
    expect(COLECOES_FIRESTORE.CARTOES).toBe("cartoes");
    expect(COLECOES_FIRESTORE.CHECKLISTS).toBe("checklists");
    expect(COLECOES_FIRESTORE.ITENS_CHECKLIST).toBe("itens_checklist");
    expect(COLECOES_FIRESTORE.COMENTARIOS).toBe("comentarios");
    expect(COLECOES_FIRESTORE.LOGS_AUDITORIA).toBe("logs_auditoria");
    expect(COLECOES_FIRESTORE.CLIENTES).toBe("clientes");
    expect(COLECOES_FIRESTORE.PROJETOS).toBe("projetos");
    expect(COLECOES_FIRESTORE.TEMPLATES).toBe("templates");
    expect(COLECOES_FIRESTORE.CONTRATOS).toBe("contratos");
    expect(COLECOES_FIRESTORE.REGISTROS_TEMPO).toBe("registros_tempo");
    expect(COLECOES_FIRESTORE.ANEXOS).toBe("anexos");
    expect(COLECOES_FIRESTORE.EMAILS_PROJETOS_VINCULOS).toBe(
      "emails_projetos_vinculos"
    );
  });

  it("normaliza datas ISO, Date e objetos compatíveis com Timestamp para ISO-8601 UTC", () => {
    const iso = "2026-12-05T22:30:00.000Z";
    expect(normalizarIso(iso)).toBe(iso);
    expect(normalizarIso(new Date(iso))).toBe(iso);
    expect(normalizarIso({ toDate: () => new Date(iso) })).toBe(iso);
    expect(normalizarIso(null)).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("não falha na importação quando o ambiente não possui credenciais Firebase configuradas", () => {
    expect(typeof firebaseConfigurado).toBe("boolean");
    if (!firebaseConfigurado) {
      expect(() => obterAuthObrigatorio()).toThrow(/Firebase Auth não configurado/i);
      expect(() => obterFirestoreObrigatorio()).toThrow(
        /Cloud Firestore não configurado/i
      );
    }
  });

  it("normaliza url_avatar respeitando isNullableUrl de firestore.rules", () => {
    expect(normalizarUrlAvatar("")).toBeNull();
    expect(normalizarUrlAvatar("   ")).toBeNull();
    expect(normalizarUrlAvatar("ftp://invalido.com/a.png")).toBeNull();
    expect(normalizarUrlAvatar("http://")).toBeNull();
    expect(normalizarUrlAvatar(null)).toBeNull();
    expect(normalizarUrlAvatar(undefined)).toBeNull();
    expect(normalizarUrlAvatar("https://lh3.googleusercontent.com/avatar.png")).toBe(
      "https://lh3.googleusercontent.com/avatar.png"
    );
  });

  it("remove propriedades undefined ao sanitizar metadados para o Firestore", () => {
    const limpo = sanitizarMetadadosFirestore({
      id: "card-1",
      titulo: undefined,
      aninhado: { a: 1, b: undefined },
      lista: ["x", undefined, "y"],
    });
    expect(limpo).toEqual({
      id: "card-1",
      aninhado: { a: 1 },
      lista: ["x", null, "y"],
    });
    expect("titulo" in limpo).toBe(false);
  });
});
