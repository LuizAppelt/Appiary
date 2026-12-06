import {
  createContext,
  useContext,
  useEffect,
  type ReactNode,
} from "react";
import { Navigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { db, firebaseConfigurado } from "@/integracoes/firebase/cliente";
import { COLECOES_FIRESTORE, type UsuarioDoc } from "@/integracoes/firebase/tipos";
import { useAuth } from "@/lib/autenticacao/provedor-autenticacao";
import type { ProvedorDadosApp, Theme } from "./tipos";
import { criarModuloCartoes } from "./hooks/use-cartoes";
import { criarModuloChecklists } from "./hooks/use-checklists";
import { criarModuloCronometro } from "./hooks/use-cronometro";
import { criarModuloComentarios } from "./hooks/use-comentarios";
import { criarModuloUsuarios } from "./hooks/use-usuarios";
import { criarModuloPerfil } from "./hooks/use-perfil";
import { criarModuloPainel } from "./hooks/use-painel";
import { criarModuloAuditoria } from "./hooks/use-auditoria";
import { criarModuloClientes } from "./hooks/use-clientes";
import { criarModuloProjetos } from "./hooks/use-projetos";
import { criarModuloContratos } from "./hooks/use-contratos";
import { criarModuloTemplates } from "./hooks/use-templates";
import { criarModuloAnexos } from "./hooks/use-anexos";

export const ContextoProvedorDados = createContext<ProvedorDadosApp | null>(null);

export function useProvedorDados(): ProvedorDadosApp {
  const ctx = useContext(ContextoProvedorDados);
  if (!ctx) throw new Error("useProvedorDados deve ser usado dentro de ProvedorDados");
  return ctx;
}

export const useDataProvider = useProvedorDados;
export const usarProvedorDados = useProvedorDados;

// ── AppData — Guarda de rota autenticada via Firebase Auth ────────────

export function AppData({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-dvh items-center justify-center bg-background">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  return <FirebaseDataProvider>{children}</FirebaseDataProvider>;
}

// ── FirebaseDataProvider — Provedor de dados agregador + onSnapshot ───

export function FirebaseDataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // Carrega e aplica o tema salvo no perfil do usuário (`usuarios/{uid}`)
  useEffect(() => {
    if (!user || !firebaseConfigurado || !db) return;

    let ativo = true;
    getDoc(doc(db, COLECOES_FIRESTORE.USUARIOS, user.uid))
      .then((snap) => {
        if (!ativo) return;
        const dados = snap.exists() ? (snap.data() as Partial<UsuarioDoc>) : null;
        const tema = ((dados?.tema as Theme | undefined) ??
          (localStorage.getItem("theme") as Theme | null) ??
          "system") as Theme;

        const root = document.documentElement;
        root.classList.remove("dark");
        if (
          tema === "dark" ||
          (tema === "system" &&
            window.matchMedia("(prefers-color-scheme: dark)").matches)
        ) {
          root.classList.add("dark");
        }
      })
      .catch((err) => {
        console.warn("Aviso ao carregar tema do usuário no Firestore:", err);
      });

    return () => {
      ativo = false;
    };
  }, [user]);

  // Inscrições em Tempo Real via Cloud Firestore `onSnapshot` (filtradas por `id_usuario`)
  useEffect(() => {
    if (!user || !firebaseConfigurado || !db) return;

    const uid = user.uid;
    const unsubs: Unsubscribe[] = [];

    const registrarListenerQuery = (
      colecao: string,
      aoMudar: () => void
    ) => {
      let primeiraEntrega = true;
      const q = query(
        collection(db, colecao),
        where("id_usuario", "==", uid)
      );
      const unsub = onSnapshot(
        q,
        () => {
          if (primeiraEntrega) {
            primeiraEntrega = false;
            return;
          }
          aoMudar();
        },
        (err) => {
          console.warn(`Aviso no listener Firestore (${colecao}):`, err.message);
        }
      );
      unsubs.push(unsub);
    };

    registrarListenerQuery(COLECOES_FIRESTORE.CARTOES, () => {
      queryClient.invalidateQueries({ queryKey: ["cards"] });
      queryClient.invalidateQueries({ queryKey: ["card"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-kpis"] });
      queryClient.invalidateQueries({ queryKey: ["completion-by-week"] });
      queryClient.invalidateQueries({ queryKey: ["priority-donut"] });
      queryClient.invalidateQueries({ queryKey: ["velocity-by-day"] });
    });

    registrarListenerQuery(COLECOES_FIRESTORE.COMENTARIOS, () => {
      queryClient.invalidateQueries({ queryKey: ["comments"] });
      queryClient.invalidateQueries({ queryKey: ["comment-counts"] });
    });

    registrarListenerQuery(COLECOES_FIRESTORE.CHECKLISTS, () => {
      queryClient.invalidateQueries({ queryKey: ["cards"] });
      queryClient.invalidateQueries({ queryKey: ["card"] });
    });

    registrarListenerQuery(COLECOES_FIRESTORE.ITENS_CHECKLIST, () => {
      queryClient.invalidateQueries({ queryKey: ["cards"] });
      queryClient.invalidateQueries({ queryKey: ["card"] });
    });

    registrarListenerQuery(COLECOES_FIRESTORE.LOGS_AUDITORIA, () => {
      queryClient.invalidateQueries({ queryKey: ["audit-logs"] });
    });

    // Listeners FMS (Etapa 1) — todos filtrados por `id_usuario == uid`
    registrarListenerQuery(COLECOES_FIRESTORE.CLIENTES, () => {
      queryClient.invalidateQueries({ queryKey: ["clientes"] });
      queryClient.invalidateQueries({ queryKey: ["cliente"] });
    });

    registrarListenerQuery(COLECOES_FIRESTORE.PROJETOS, () => {
      queryClient.invalidateQueries({ queryKey: ["projetos"] });
      queryClient.invalidateQueries({ queryKey: ["projeto"] });
    });

    registrarListenerQuery(COLECOES_FIRESTORE.CONTRATOS, () => {
      queryClient.invalidateQueries({ queryKey: ["contratos"] });
      queryClient.invalidateQueries({ queryKey: ["contrato"] });
    });

    registrarListenerQuery(COLECOES_FIRESTORE.TEMPLATES, () => {
      queryClient.invalidateQueries({ queryKey: ["templates"] });
      queryClient.invalidateQueries({ queryKey: ["template"] });
    });

    registrarListenerQuery(COLECOES_FIRESTORE.REGISTROS_TEMPO, () => {
      queryClient.invalidateQueries({ queryKey: ["registros-tempo"] });
      queryClient.invalidateQueries({ queryKey: ["cards"] });
      queryClient.invalidateQueries({ queryKey: ["card"] });
    });

    registrarListenerQuery(COLECOES_FIRESTORE.ANEXOS, () => {
      queryClient.invalidateQueries({ queryKey: ["anexos"] });
    });

    // Listener direto no documento do usuário (`usuarios/{uid}`)
    let primeiroPerfil = true;
    const unsubPerfil = onSnapshot(
      doc(db, COLECOES_FIRESTORE.USUARIOS, uid),
      () => {
        if (primeiroPerfil) {
          primeiroPerfil = false;
          return;
        }
        queryClient.invalidateQueries({ queryKey: ["profile"] });
        queryClient.invalidateQueries({ queryKey: ["profiles"] });
        queryClient.invalidateQueries({ queryKey: ["team_members"] });
        queryClient.invalidateQueries({ queryKey: ["users"] });
      },
      (err) => {
        console.warn("Aviso no listener Firestore (usuarios):", err.message);
      }
    );
    unsubs.push(unsubPerfil);

    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [user, queryClient]);

  // Agregação dos submódulos
  const moduloCartoes = criarModuloCartoes();
  const moduloChecklists = criarModuloChecklists();
  const moduloCronometro = criarModuloCronometro();
  const moduloComentarios = criarModuloComentarios();
  const moduloUsuarios = criarModuloUsuarios();
  const moduloPerfil = criarModuloPerfil();
  const moduloPainel = criarModuloPainel();
  const moduloAuditoria = criarModuloAuditoria();
  const moduloClientes = criarModuloClientes();
  const moduloProjetos = criarModuloProjetos();
  const moduloContratos = criarModuloContratos();
  const moduloTemplates = criarModuloTemplates();
  const moduloAnexos = criarModuloAnexos();

  const provider: ProvedorDadosApp = {
    ...moduloCartoes,
    ...moduloChecklists,
    ...moduloCronometro,
    ...moduloComentarios,
    ...moduloUsuarios,
    ...moduloPerfil,
    ...moduloPainel,
    ...moduloAuditoria,
    ...moduloClientes,
    ...moduloProjetos,
    ...moduloContratos,
    ...moduloTemplates,
    ...moduloAnexos,
  };

  return (
    <ContextoProvedorDados.Provider value={provider}>
      {children}
    </ContextoProvedorDados.Provider>
  );
}
