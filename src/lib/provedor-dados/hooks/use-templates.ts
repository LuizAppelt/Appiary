/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { toast } from "sonner";
import {
  db,
  firebaseConfigurado,
  obterFirestoreObrigatorio,
} from "@/integracoes/firebase/cliente";
import {
  COLECOES_FIRESTORE,
  normalizarIso,
  type TemplateDoc,
} from "@/integracoes/firebase/tipos";
import { useAuth } from "@/lib/autenticacao/provedor-autenticacao";
import { registrarLogAuditoria } from "@/lib/auditoria/servico-auditoria";
import {
  extrairUsuarioAuditoria,
  sanitizarObjetoFirestore,
} from "../auxiliares";
import type {
  EntradaAtualizarTemplate,
  EntradaCriarTemplate,
  FiltrosTemplates,
  TemplateFms,
} from "../tipos";

function sanitizarVariaveis(variaveis?: string[]): string[] {
  if (!Array.isArray(variaveis)) return [];
  return Array.from(
    new Set(
      variaveis
        .map((v) => String(v ?? "").trim().slice(0, 100))
        .filter((v) => v.length >= 1)
    )
  ).slice(0, 100);
}

function mapearTemplateDoc(id: string, data: TemplateDoc): TemplateFms {
  return {
    id,
    id_usuario: data.id_usuario,
    tipo: data.tipo ?? "contrato",
    titulo: data.titulo ?? "",
    descricao: data.descricao ?? "",
    conteudo_texto: data.conteudo_texto ?? "",
    estrutura_json: data.estrutura_json ?? {},
    variaveis: Array.isArray(data.variaveis) ? data.variaveis : [],
    criado_em: normalizarIso(data.criado_em),
    atualizado_em: normalizarIso(data.atualizado_em ?? data.criado_em),
  };
}

export function criarModuloTemplates() {
  return {
    useTemplates: (filtros?: FiltrosTemplates) => {
      const { user } = useAuth();
      const tipoFiltro = filtros?.tipo;
      const buscaFiltro = filtros?.busca?.trim().toLowerCase() ?? "";

      const { data, isLoading } = useQuery({
        queryKey: ["templates", user?.uid, tipoFiltro ?? "todos", buscaFiltro],
        queryFn: async (): Promise<TemplateFms[]> => {
          if (!user?.uid || !firebaseConfigurado || !db) return [];

          const condicoes = [where("id_usuario", "==", user.uid)];
          if (tipoFiltro && tipoFiltro !== "todos") {
            condicoes.push(where("tipo", "==", tipoFiltro));
          }

          const snap = await getDocs(
            query(collection(db, COLECOES_FIRESTORE.TEMPLATES), ...condicoes)
          );

          let lista = snap.docs
            .map((d) => mapearTemplateDoc(d.id, d.data() as TemplateDoc))
            .sort(
              (a, b) =>
                new Date(b.criado_em).getTime() -
                new Date(a.criado_em).getTime()
            );

          if (buscaFiltro) {
            lista = lista.filter(
              (t) =>
                t.titulo.toLowerCase().includes(buscaFiltro) ||
                t.descricao.toLowerCase().includes(buscaFiltro)
            );
          }

          return lista;
        },
        enabled: !!user?.uid && firebaseConfigurado && !!db,
        refetchOnWindowFocus: true,
      });

      return { data: data ?? [], isLoading };
    },

    useTemplate: (id: string) => {
      const { user } = useAuth();
      const { data, isLoading } = useQuery({
        queryKey: ["template", id],
        queryFn: async (): Promise<TemplateFms | null> => {
          if (!user?.uid || !id || !firebaseConfigurado || !db) return null;

          let snap;
          try {
            snap = await getDoc(doc(db, COLECOES_FIRESTORE.TEMPLATES, id));
          } catch (err: any) {
            if (err?.code === "permission-denied") return null;
            throw err;
          }
          if (!snap.exists()) return null;

          const dados = snap.data() as TemplateDoc;
          if (dados.id_usuario !== user.uid) return null;

          return mapearTemplateDoc(snap.id, dados);
        },
        enabled: !!user?.uid && !!id && firebaseConfigurado && !!db,
        refetchOnWindowFocus: true,
      });

      return { data: data ?? null, isLoading };
    },

    useCriarTemplate: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();

      const mutation = useMutation({
        mutationFn: async (
          input: EntradaCriarTemplate
        ): Promise<TemplateFms> => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          const titulo = input.titulo.trim().slice(0, 200);
          if (!titulo) throw new Error("O título do template é obrigatório.");

          const nowIso = new Date().toISOString();
          const payload: Omit<TemplateDoc, "id"> = {
            id_usuario: user.uid,
            tipo: input.tipo,
            titulo,
            descricao: (input.descricao ?? "").slice(0, 2000),
            conteudo_texto: (input.conteudo_texto ?? "").slice(0, 50000),
            estrutura_json: sanitizarObjetoFirestore(input.estrutura_json ?? {}),
            variaveis: sanitizarVariaveis(input.variaveis),
            criado_em: nowIso,
            atualizado_em: nowIso,
          };

          const docRef = await addDoc(
            collection(firestore, COLECOES_FIRESTORE.TEMPLATES),
            sanitizarObjetoFirestore(payload)
          );

          try {
            void registrarLogAuditoria({
              acao: "CRIACAO",
              entidade: "Template",
              entidade_id: docRef.id,
              entidade_titulo: payload.titulo,
              detalhes: `Template '${payload.titulo}' (${payload.tipo}) criado`,
              metadados: { id: docRef.id, tipo: payload.tipo },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* não-bloqueante */
          }

          return { id: docRef.id, ...payload };
        },
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["templates"] });
          toast.success("Template salvo com sucesso");
        },
        onError: (err: any) => {
          console.error("Erro ao criar template:", err);
          toast.error(err?.message || "Falha ao salvar template");
        },
      });

      return {
        mutate: (input: EntradaCriarTemplate) => mutation.mutate(input),
        mutateAsync: (input: EntradaCriarTemplate) =>
          mutation.mutateAsync(input),
        isPending: mutation.isPending,
      };
    },

    useAtualizarTemplate: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();

      const mutation = useMutation({
        mutationFn: async ({
          id,
          dados,
        }: {
          id: string;
          dados: EntradaAtualizarTemplate;
        }) => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          const patch: Record<string, any> = {
            atualizado_em: new Date().toISOString(),
          };

          if (dados.tipo !== undefined) patch.tipo = dados.tipo;
          if (dados.titulo !== undefined) {
            patch.titulo = dados.titulo.trim().slice(0, 200);
          }
          if (dados.descricao !== undefined) {
            patch.descricao = dados.descricao.slice(0, 2000);
          }
          if (dados.conteudo_texto !== undefined) {
            patch.conteudo_texto = dados.conteudo_texto.slice(0, 50000);
          }
          if (dados.estrutura_json !== undefined) {
            patch.estrutura_json = sanitizarObjetoFirestore(
              dados.estrutura_json
            );
          }
          if (dados.variaveis !== undefined) {
            patch.variaveis = sanitizarVariaveis(dados.variaveis);
          }

          await updateDoc(
            doc(firestore, COLECOES_FIRESTORE.TEMPLATES, id),
            sanitizarObjetoFirestore(patch)
          );

          try {
            void registrarLogAuditoria({
              acao: "ATUALIZACAO",
              entidade: "Template",
              entidade_id: id,
              entidade_titulo: patch.titulo ?? null,
              detalhes: "Template atualizado",
              metadados: { id, campos_alterados: Object.keys(dados) },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* não-bloqueante */
          }

          return { id, ...patch } as Partial<TemplateFms> & { id: string };
        },
        onSuccess: (_data, { id }) => {
          queryClient.invalidateQueries({ queryKey: ["templates"] });
          queryClient.invalidateQueries({ queryKey: ["template", id] });
          toast.success("Template atualizado com sucesso");
        },
        onError: (err: any) => {
          console.error("Erro ao atualizar template:", err);
          toast.error(err?.message || "Falha ao atualizar template");
        },
      });

      return {
        mutate: (input: { id: string; dados: EntradaAtualizarTemplate }) =>
          mutation.mutate(input),
        mutateAsync: (input: { id: string; dados: EntradaAtualizarTemplate }) =>
          mutation.mutateAsync(input),
        isPending: mutation.isPending,
      };
    },

    useExcluirTemplate: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();

      const mutation = useMutation({
        mutationFn: async (id: string) => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          await deleteDoc(doc(firestore, COLECOES_FIRESTORE.TEMPLATES, id));

          try {
            void registrarLogAuditoria({
              acao: "EXCLUSAO",
              entidade: "Template",
              entidade_id: id,
              entidade_titulo: null,
              detalhes: `Template #${id} excluído`,
              metadados: { id },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* não-bloqueante */
          }
        },
        onSuccess: (_data, id) => {
          queryClient.invalidateQueries({ queryKey: ["templates"] });
          queryClient.removeQueries({ queryKey: ["template", id] });
          toast.success("Template excluído com sucesso");
        },
        onError: (err: any) => {
          console.error("Erro ao excluir template:", err);
          toast.error(err?.message || "Falha ao excluir template");
        },
      });

      return {
        mutate: (id: string) => mutation.mutate(id),
        mutateAsync: (id: string) => mutation.mutateAsync(id),
        isPending: mutation.isPending,
      };
    },
  };
}
