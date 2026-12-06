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
  type ContratoDoc,
} from "@/integracoes/firebase/tipos";
import { useAuth } from "@/lib/autenticacao/provedor-autenticacao";
import { registrarLogAuditoria } from "@/lib/auditoria/servico-auditoria";
import {
  extrairUsuarioAuditoria,
  gerarTokenSeguro,
  sanitizarObjetoFirestore,
  stringOpcionalOuNula,
} from "../auxiliares";
import type {
  Contrato,
  EntradaAtualizarContrato,
  EntradaCriarContrato,
  FiltrosContratos,
} from "../tipos";

function mapearContratoDoc(id: string, data: ContratoDoc): Contrato {
  return {
    id,
    id_usuario: data.id_usuario,
    id_cliente: data.id_cliente,
    id_projeto: data.id_projeto ?? null,
    id_template: data.id_template ?? null,
    titulo: data.titulo ?? "",
    conteudo_markdown: data.conteudo_markdown ?? "",
    valor: Number(data.valor ?? 0),
    status: data.status ?? "rascunho",
    arquivo_pdf_path: data.arquivo_pdf_path ?? null,
    gerado_por_ia: Boolean(data.gerado_por_ia),
    metadados_ia: data.metadados_ia ?? {},
    token_assinatura: data.token_assinatura ?? "",
    assinado_em: data.assinado_em ? normalizarIso(data.assinado_em) : null,
    assinatura_nome: data.assinatura_nome ?? null,
    assinatura_ip: data.assinatura_ip ?? null,
    criado_em: normalizarIso(data.criado_em),
    atualizado_em: normalizarIso(data.atualizado_em ?? data.criado_em),
  };
}

export function criarModuloContratos() {
  return {
    useContratos: (filtros?: FiltrosContratos) => {
      const { user } = useAuth();
      const idCliente = filtros?.idCliente;
      const idProjeto = filtros?.idProjeto;
      const statusFiltro = filtros?.status;

      const { data, isLoading } = useQuery({
        queryKey: [
          "contratos",
          user?.uid,
          idCliente ?? null,
          idProjeto ?? null,
          statusFiltro ?? "todos",
        ],
        queryFn: async (): Promise<Contrato[]> => {
          if (!user?.uid || !firebaseConfigurado || !db) return [];

          const condicoes = [where("id_usuario", "==", user.uid)];
          if (idProjeto) {
            condicoes.push(where("id_projeto", "==", idProjeto));
          } else if (idCliente) {
            condicoes.push(where("id_cliente", "==", idCliente));
          } else if (statusFiltro && statusFiltro !== "todos") {
            condicoes.push(where("status", "==", statusFiltro));
          }

          const snap = await getDocs(
            query(collection(db, COLECOES_FIRESTORE.CONTRATOS), ...condicoes)
          );

          let lista = snap.docs
            .map((d) => mapearContratoDoc(d.id, d.data() as ContratoDoc))
            .sort(
              (a, b) =>
                new Date(b.criado_em).getTime() -
                new Date(a.criado_em).getTime()
            );

          if (idCliente && idProjeto) {
            lista = lista.filter((c) => c.id_cliente === idCliente);
          }
          if (statusFiltro && statusFiltro !== "todos") {
            lista = lista.filter((c) => c.status === statusFiltro);
          }

          return lista;
        },
        enabled: !!user?.uid && firebaseConfigurado && !!db,
        refetchOnWindowFocus: true,
      });

      return { data: data ?? [], isLoading };
    },

    useContrato: (id: string) => {
      const { user } = useAuth();
      const { data, isLoading } = useQuery({
        queryKey: ["contrato", id],
        queryFn: async (): Promise<Contrato | null> => {
          if (!user?.uid || !id || !firebaseConfigurado || !db) return null;

          let snap;
          try {
            snap = await getDoc(doc(db, COLECOES_FIRESTORE.CONTRATOS, id));
          } catch (err: any) {
            if (err?.code === "permission-denied") return null;
            throw err;
          }
          if (!snap.exists()) return null;

          const dados = snap.data() as ContratoDoc;
          if (dados.id_usuario !== user.uid) return null;

          return mapearContratoDoc(snap.id, dados);
        },
        enabled: !!user?.uid && !!id && firebaseConfigurado && !!db,
        refetchOnWindowFocus: true,
      });

      return { data: data ?? null, isLoading };
    },

    useCriarContrato: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();

      const mutation = useMutation({
        mutationFn: async (input: EntradaCriarContrato): Promise<Contrato> => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          const titulo = input.titulo.trim().slice(0, 200);
          const idCliente = input.id_cliente.trim().slice(0, 128);
          if (!titulo) throw new Error("O título do contrato é obrigatório.");
          if (!idCliente) throw new Error("Selecione um cliente para o contrato.");

          const nowIso = new Date().toISOString();
          const payload: Omit<ContratoDoc, "id"> = {
            id_usuario: user.uid,
            id_cliente: idCliente,
            id_projeto: stringOpcionalOuNula(input.id_projeto, 1, 128),
            id_template: stringOpcionalOuNula(input.id_template, 1, 128),
            titulo,
            conteudo_markdown: (input.conteudo_markdown ?? "").slice(0, 100000),
            valor: Math.max(0, Math.min(100000000, Number(input.valor ?? 0))),
            status: input.status ?? "rascunho",
            gerado_por_ia: Boolean(input.gerado_por_ia),
            metadados_ia: sanitizarObjetoFirestore(input.metadados_ia ?? {}),
            token_assinatura: gerarTokenSeguro(),
            arquivo_pdf_path: null,
            assinado_em: null,
            assinatura_nome: null,
            assinatura_ip: null,
            criado_em: nowIso,
            atualizado_em: nowIso,
          };

          const docRef = await addDoc(
            collection(firestore, COLECOES_FIRESTORE.CONTRATOS),
            sanitizarObjetoFirestore(payload)
          );

          try {
            void registrarLogAuditoria({
              acao: "CRIACAO",
              entidade: "Contrato",
              entidade_id: docRef.id,
              entidade_titulo: payload.titulo,
              detalhes: `Contrato '${payload.titulo}' criado (${payload.status})`,
              metadados: {
                id: docRef.id,
                id_cliente: payload.id_cliente,
                id_projeto: payload.id_projeto ?? null,
                gerado_por_ia: payload.gerado_por_ia,
              },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* não-bloqueante */
          }

          return { id: docRef.id, ...payload };
        },
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["contratos"] });
          toast.success("Contrato criado com sucesso");
        },
        onError: (err: any) => {
          console.error("Erro ao criar contrato:", err);
          toast.error(err?.message || "Falha ao criar contrato");
        },
      });

      return {
        mutate: (input: EntradaCriarContrato) => mutation.mutate(input),
        mutateAsync: (input: EntradaCriarContrato) =>
          mutation.mutateAsync(input),
        isPending: mutation.isPending,
      };
    },

    useAtualizarContrato: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();

      const mutation = useMutation({
        mutationFn: async ({
          id,
          dados,
        }: {
          id: string;
          dados: EntradaAtualizarContrato;
        }) => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          const patch: Record<string, any> = {
            atualizado_em: new Date().toISOString(),
          };

          if (dados.id_cliente !== undefined) {
            patch.id_cliente = dados.id_cliente.trim().slice(0, 128);
          }
          if (dados.id_projeto !== undefined) {
            patch.id_projeto = stringOpcionalOuNula(dados.id_projeto, 1, 128);
          }
          if (dados.id_template !== undefined) {
            patch.id_template = stringOpcionalOuNula(dados.id_template, 1, 128);
          }
          if (dados.titulo !== undefined) {
            patch.titulo = dados.titulo.trim().slice(0, 200);
          }
          if (dados.conteudo_markdown !== undefined) {
            patch.conteudo_markdown = dados.conteudo_markdown.slice(0, 100000);
          }
          if (dados.valor !== undefined) {
            patch.valor = Math.max(0, Math.min(100000000, Number(dados.valor)));
          }
          if (dados.status !== undefined) {
            patch.status = dados.status;
          }
          if (dados.arquivo_pdf_path !== undefined) {
            patch.arquivo_pdf_path = stringOpcionalOuNula(
              dados.arquivo_pdf_path,
              5,
              512
            );
          }
          if (dados.gerado_por_ia !== undefined) {
            patch.gerado_por_ia = Boolean(dados.gerado_por_ia);
          }
          if (dados.metadados_ia !== undefined) {
            patch.metadados_ia = sanitizarObjetoFirestore(dados.metadados_ia);
          }
          if (dados.assinado_em !== undefined) {
            patch.assinado_em = dados.assinado_em
              ? normalizarIso(dados.assinado_em)
              : null;
          }
          if (dados.assinatura_nome !== undefined) {
            patch.assinatura_nome = stringOpcionalOuNula(
              dados.assinatura_nome,
              0,
              150
            );
          }
          if (dados.assinatura_ip !== undefined) {
            patch.assinatura_ip = stringOpcionalOuNula(
              dados.assinatura_ip,
              0,
              64
            );
          }

          await updateDoc(
            doc(firestore, COLECOES_FIRESTORE.CONTRATOS, id),
            sanitizarObjetoFirestore(patch)
          );

          try {
            void registrarLogAuditoria({
              acao: "ATUALIZACAO",
              entidade: "Contrato",
              entidade_id: id,
              entidade_titulo: patch.titulo ?? null,
              detalhes: "Contrato atualizado",
              metadados: { id, campos_alterados: Object.keys(dados) },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* não-bloqueante */
          }

          return { id, ...patch } as Partial<Contrato> & { id: string };
        },
        onSuccess: (_data, { id }) => {
          queryClient.invalidateQueries({ queryKey: ["contratos"] });
          queryClient.invalidateQueries({ queryKey: ["contrato", id] });
          toast.success("Contrato atualizado com sucesso");
        },
        onError: (err: any) => {
          console.error("Erro ao atualizar contrato:", err);
          toast.error(err?.message || "Falha ao atualizar contrato");
        },
      });

      return {
        mutate: (input: { id: string; dados: EntradaAtualizarContrato }) =>
          mutation.mutate(input),
        mutateAsync: (input: { id: string; dados: EntradaAtualizarContrato }) =>
          mutation.mutateAsync(input),
        isPending: mutation.isPending,
      };
    },

    useExcluirContrato: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();

      const mutation = useMutation({
        mutationFn: async (id: string) => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          await deleteDoc(doc(firestore, COLECOES_FIRESTORE.CONTRATOS, id));

          try {
            void registrarLogAuditoria({
              acao: "EXCLUSAO",
              entidade: "Contrato",
              entidade_id: id,
              entidade_titulo: null,
              detalhes: `Contrato #${id} excluído`,
              metadados: { id },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* não-bloqueante */
          }
        },
        onSuccess: (_data, id) => {
          queryClient.invalidateQueries({ queryKey: ["contratos"] });
          queryClient.removeQueries({ queryKey: ["contrato", id] });
          toast.success("Contrato excluído com sucesso");
        },
        onError: (err: any) => {
          console.error("Erro ao excluir contrato:", err);
          toast.error(err?.message || "Falha ao excluir contrato");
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
