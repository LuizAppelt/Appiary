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
  type ClienteDoc,
} from "@/integracoes/firebase/tipos";
import { useAuth } from "@/lib/autenticacao/provedor-autenticacao";
import { registrarLogAuditoria } from "@/lib/auditoria/servico-auditoria";
import {
  extrairUsuarioAuditoria,
  sanitizarObjetoFirestore,
  stringOpcionalOuNula,
} from "../auxiliares";
import type {
  Cliente,
  EntradaAtualizarCliente,
  EntradaCriarCliente,
  FiltrosClientes,
} from "../tipos";

function mapearClienteDoc(id: string, data: ClienteDoc): Cliente {
  return {
    id,
    id_usuario: data.id_usuario,
    nome: data.nome ?? "",
    email: data.email ?? "",
    email_lower: data.email_lower ?? (data.email ?? "").toLowerCase(),
    status: data.status ?? "ativo",
    notas: data.notas ?? "",
    empresa: data.empresa ?? null,
    telefone: data.telefone ?? null,
    documento: data.documento ?? null,
    endereco: data.endereco ?? null,
    criado_em: normalizarIso(data.criado_em),
    atualizado_em: normalizarIso(data.atualizado_em ?? data.criado_em),
  };
}

export function criarModuloClientes() {
  return {
    useClientes: (filtros?: FiltrosClientes) => {
      const { user } = useAuth();
      const statusFiltro = filtros?.status;
      const buscaFiltro = filtros?.busca?.trim().toLowerCase() ?? "";

      const { data, isLoading } = useQuery({
        queryKey: ["clientes", user?.uid, statusFiltro ?? "todos", buscaFiltro],
        queryFn: async (): Promise<Cliente[]> => {
          if (!user?.uid || !firebaseConfigurado || !db) return [];

          const condicoes = [where("id_usuario", "==", user.uid)];
          if (statusFiltro && statusFiltro !== "todos") {
            condicoes.push(where("status", "==", statusFiltro));
          }

          const snap = await getDocs(
            query(collection(db, COLECOES_FIRESTORE.CLIENTES), ...condicoes)
          );

          let lista = snap.docs
            .map((d) => mapearClienteDoc(d.id, d.data() as ClienteDoc))
            .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

          if (buscaFiltro) {
            lista = lista.filter(
              (c) =>
                c.nome.toLowerCase().includes(buscaFiltro) ||
                c.email_lower.includes(buscaFiltro) ||
                (c.empresa && c.empresa.toLowerCase().includes(buscaFiltro)) ||
                (c.documento && c.documento.toLowerCase().includes(buscaFiltro))
            );
          }

          return lista;
        },
        enabled: !!user?.uid && firebaseConfigurado && !!db,
        refetchOnWindowFocus: true,
      });

      return { data: data ?? [], isLoading };
    },

    useCliente: (id: string) => {
      const { user } = useAuth();
      const { data, isLoading } = useQuery({
        queryKey: ["cliente", id],
        queryFn: async (): Promise<Cliente | null> => {
          if (!user?.uid || !id || !firebaseConfigurado || !db) return null;

          let snap;
          try {
            snap = await getDoc(doc(db, COLECOES_FIRESTORE.CLIENTES, id));
          } catch (err: any) {
            if (err?.code === "permission-denied") return null;
            throw err;
          }
          if (!snap.exists()) return null;

          const dados = snap.data() as ClienteDoc;
          if (dados.id_usuario !== user.uid) return null;

          return mapearClienteDoc(snap.id, dados);
        },
        enabled: !!user?.uid && !!id && firebaseConfigurado && !!db,
        refetchOnWindowFocus: true,
      });

      return { data: data ?? null, isLoading };
    },

    useCriarCliente: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();

      const mutation = useMutation({
        mutationFn: async (input: EntradaCriarCliente): Promise<Cliente> => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          const nome = input.nome.trim().slice(0, 150);
          const email = input.email.trim().slice(0, 254);
          if (!nome) throw new Error("O nome do cliente é obrigatório.");
          if (!email) throw new Error("O e-mail do cliente é obrigatório.");

          const nowIso = new Date().toISOString();
          const payload: Omit<ClienteDoc, "id"> = {
            id_usuario: user.uid,
            nome,
            email,
            email_lower: email.toLowerCase(),
            status: input.status ?? "ativo",
            notas: (input.notas ?? "").slice(0, 5000),
            empresa: stringOpcionalOuNula(input.empresa, 0, 150),
            telefone: stringOpcionalOuNula(input.telefone, 0, 32),
            documento: stringOpcionalOuNula(input.documento, 0, 32),
            endereco: stringOpcionalOuNula(input.endereco, 0, 300),
            criado_em: nowIso,
            atualizado_em: nowIso,
          };

          const docRef = await addDoc(
            collection(firestore, COLECOES_FIRESTORE.CLIENTES),
            sanitizarObjetoFirestore(payload)
          );

          try {
            void registrarLogAuditoria({
              acao: "CRIACAO",
              entidade: "Cliente",
              entidade_id: docRef.id,
              entidade_titulo: payload.nome,
              detalhes: `Cliente '${payload.nome}' cadastrado (${payload.status})`,
              metadados: {
                id: docRef.id,
                status: payload.status,
              },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* não-bloqueante */
          }

          return { id: docRef.id, ...payload };
        },
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["clientes"] });
          toast.success("Cliente cadastrado com sucesso");
        },
        onError: (err: any) => {
          console.error("Erro ao criar cliente:", err);
          toast.error(err?.message || "Falha ao cadastrar cliente");
        },
      });

      return {
        mutate: (input: EntradaCriarCliente) => mutation.mutate(input),
        mutateAsync: (input: EntradaCriarCliente) => mutation.mutateAsync(input),
        isPending: mutation.isPending,
      };
    },

    useAtualizarCliente: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();

      const mutation = useMutation({
        mutationFn: async ({
          id,
          dados,
        }: {
          id: string;
          dados: EntradaAtualizarCliente;
        }) => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          const patch: Record<string, any> = {
            atualizado_em: new Date().toISOString(),
          };

          if (dados.nome !== undefined) {
            patch.nome = dados.nome.trim().slice(0, 150);
          }
          if (dados.email !== undefined) {
            const emailLimpo = dados.email.trim().slice(0, 254);
            patch.email = emailLimpo;
            patch.email_lower = emailLimpo.toLowerCase();
          }
          if (dados.status !== undefined) {
            patch.status = dados.status;
          }
          if (dados.notas !== undefined) {
            patch.notas = dados.notas.slice(0, 5000);
          }
          if (dados.empresa !== undefined) {
            patch.empresa = stringOpcionalOuNula(dados.empresa, 0, 150);
          }
          if (dados.telefone !== undefined) {
            patch.telefone = stringOpcionalOuNula(dados.telefone, 0, 32);
          }
          if (dados.documento !== undefined) {
            patch.documento = stringOpcionalOuNula(dados.documento, 0, 32);
          }
          if (dados.endereco !== undefined) {
            patch.endereco = stringOpcionalOuNula(dados.endereco, 0, 300);
          }

          await updateDoc(
            doc(firestore, COLECOES_FIRESTORE.CLIENTES, id),
            sanitizarObjetoFirestore(patch)
          );

          try {
            void registrarLogAuditoria({
              acao: "ATUALIZACAO",
              entidade: "Cliente",
              entidade_id: id,
              entidade_titulo: patch.nome ?? null,
              detalhes: "Dados do cliente atualizados",
              metadados: { id, campos_alterados: Object.keys(dados) },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* não-bloqueante */
          }

          return { id, ...patch } as Partial<Cliente> & { id: string };
        },
        onSuccess: (_data, { id }) => {
          queryClient.invalidateQueries({ queryKey: ["clientes"] });
          queryClient.invalidateQueries({ queryKey: ["cliente", id] });
          toast.success("Cliente atualizado com sucesso");
        },
        onError: (err: any) => {
          console.error("Erro ao atualizar cliente:", err);
          toast.error(err?.message || "Falha ao atualizar cliente");
        },
      });

      return {
        mutate: (input: { id: string; dados: EntradaAtualizarCliente }) =>
          mutation.mutate(input),
        mutateAsync: (input: { id: string; dados: EntradaAtualizarCliente }) =>
          mutation.mutateAsync(input),
        isPending: mutation.isPending,
      };
    },

    useExcluirCliente: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();

      const mutation = useMutation({
        mutationFn: async (id: string) => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          await deleteDoc(doc(firestore, COLECOES_FIRESTORE.CLIENTES, id));

          try {
            void registrarLogAuditoria({
              acao: "EXCLUSAO",
              entidade: "Cliente",
              entidade_id: id,
              entidade_titulo: null,
              detalhes: `Cliente #${id} excluído`,
              metadados: { id },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* não-bloqueante */
          }
        },
        onSuccess: (_data, id) => {
          queryClient.invalidateQueries({ queryKey: ["clientes"] });
          queryClient.removeQueries({ queryKey: ["cliente", id] });
          toast.success("Cliente excluído com sucesso");
        },
        onError: (err: any) => {
          console.error("Erro ao excluir cliente:", err);
          toast.error(err?.message || "Falha ao excluir cliente");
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
