/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import {
  db,
  firebaseConfigurado,
  obterFirestoreObrigatorio,
} from "@/integracoes/firebase/cliente";
import {
  COLECOES_FIRESTORE,
  normalizarIso,
  type ComentarioDoc,
  type UsuarioDoc,
} from "@/integracoes/firebase/tipos";
import {
  obterNomeExibicaoFirebase,
  useAuth,
} from "@/lib/autenticacao/provedor-autenticacao";
import { toast } from "sonner";
import type { Comment, CreateCommentInput } from "../tipos";
import { extrairUsuarioAuditoria } from "../auxiliares";
import { registrarLogAuditoria } from "@/lib/auditoria/servico-auditoria";

async function carregarMapaAutores(uid: string): Promise<Map<string, UsuarioDoc & { id: string }>> {
  const mapa = new Map<string, UsuarioDoc & { id: string }>();
  if (!db) return mapa;

  try {
    const snap = await getDocs(
      query(
        collection(db, COLECOES_FIRESTORE.USUARIOS),
        where("id_usuario", "==", uid)
      )
    );
    for (const d of snap.docs) {
      const dados = { id: d.id, ...(d.data() as UsuarioDoc) };
      mapa.set(d.id, dados);
      if (dados.id_usuario) mapa.set(dados.id_usuario, dados);
    }
  } catch {
    /* fallback para leitura direta do próprio documento */
  }

  if (mapa.size === 0) {
    try {
      const selfSnap = await getDoc(doc(db, COLECOES_FIRESTORE.USUARIOS, uid));
      if (selfSnap.exists()) {
        const dados = { id: selfSnap.id, ...(selfSnap.data() as UsuarioDoc) };
        mapa.set(selfSnap.id, dados);
        if (dados.id_usuario) mapa.set(dados.id_usuario, dados);
      }
    } catch {
      /* erro silencioso */
    }
  }

  return mapa;
}

export function criarModuloComentarios() {
  return {
    useComments: (cardId: string) => {
      const { user } = useAuth();
      const { data, isLoading } = useQuery({
        queryKey: ["comments", cardId, user?.uid],
        queryFn: async () => {
          if (!cardId || !user?.uid || !firebaseConfigurado || !db) return [];

          try {
            const q = query(
              collection(db, COLECOES_FIRESTORE.COMENTARIOS),
              where("id_usuario", "==", user.uid),
              where("id_cartao", "==", String(cardId)),
              orderBy("criado_em", "asc")
            );
            const snap = await getDocs(q);
            const autoresMap = await carregarMapaAutores(user.uid);

            return snap.docs.map((docSnap) => {
              const row = docSnap.data() as ComentarioDoc;
              const autorId = row.id_autor ? String(row.id_autor) : user.uid;
              const tm = autoresMap.get(autorId) ?? autoresMap.get(user.uid) ?? null;

              const nomeAutor =
                tm?.nome_completo ??
                row.autor_nome ??
                obterNomeExibicaoFirebase(user);
              const iniciaisAutor =
                tm?.iniciais ?? (nomeAutor.slice(0, 2).toUpperCase() || "U");

              const autorObj = {
                id: tm ? String(tm.id) : autorId,
                nome_completo: nomeAutor,
                iniciais: iniciaisAutor,
                url_avatar: tm?.url_avatar ?? user.photoURL ?? null,
                full_name: nomeAutor,
                initials: iniciaisAutor,
                avatar_url: tm?.url_avatar ?? user.photoURL ?? null,
              };

              const criadoEm = normalizarIso(row.criado_em);
              return {
                id: docSnap.id,
                id_usuario: row.id_usuario,
                id_cartao: String(row.id_cartao),
                id_autor: autorId,
                conteudo: row.conteudo ?? "",
                criado_em: criadoEm,
                autor: autorObj,
                // Aliases de compatibilidade
                user_id: row.id_usuario,
                card_id: String(row.id_cartao),
                author_id: autorId,
                body: row.conteudo ?? "",
                created_at: criadoEm,
                author: autorObj,
              } as Comment;
            });
          } catch (err) {
            console.warn("Erro ao buscar comentários no Firestore:", err);
            return [];
          }
        },
        enabled: Boolean(cardId) && Boolean(user?.uid) && firebaseConfigurado && Boolean(db),
        refetchOnWindowFocus: true,
      });
      return { data: data ?? [], isLoading };
    },

    useCreateComment: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();
      const mutation = useMutation({
        mutationFn: async (input: CreateCommentInput) => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) {
            throw new Error("Usuário não autenticado.");
          }

          const rawCardId = String(input.idCartao ?? input.cardId ?? "").trim();
          const rawAuthorId = String(input.idAutor ?? input.authorId ?? user.uid).trim();
          const bodyText = (input.conteudo ?? input.body ?? "").trim();

          if (!bodyText) {
            throw new Error("O comentário não pode ser vazio.");
          }
          if (!rawCardId) {
            throw new Error("Identificador do cartão não especificado.");
          }

          const nowIso = new Date().toISOString();
          const payload: Omit<ComentarioDoc, "id"> = {
            id_usuario: user.uid,
            id_cartao: rawCardId,
            id_autor: rawAuthorId || user.uid,
            autor_nome: obterNomeExibicaoFirebase(user),
            conteudo: bodyText,
            visivel_cliente: false,
            autor_externo_nome: null,
            criado_em: nowIso,
          };

          const docRef = await addDoc(
            collection(firestore, COLECOES_FIRESTORE.COMENTARIOS),
            payload
          );

          return { id: docRef.id, ...payload };
        },
        onSuccess: (_data, variables) => {
          const cId = variables.idCartao ?? variables.cardId;
          queryClient.invalidateQueries({ queryKey: ["comments"] });
          if (cId) {
            queryClient.invalidateQueries({ queryKey: ["comments", String(cId)] });
          }
          queryClient.invalidateQueries({ queryKey: ["comment-counts"] });
          toast.success("Comentário adicionado com sucesso!");

          try {
            void registrarLogAuditoria({
              acao: "CRIACAO",
              entidade: "Comentário",
              entidade_id: cId ? String(cId) : null,
              detalhes: `Comentário adicionado na demanda #${cId}`,
              metadados: {
                id_cartao: cId,
                conteudo_resumido: (variables.conteudo ?? variables.body ?? "").slice(0, 120),
              },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* não-bloqueante */
          }
        },
        onError: (err: any) => {
          console.error("Erro ao adicionar comentário:", err);
          toast.error(err?.message || "Falha ao adicionar comentário");
        },
      });

      return {
        mutate: (input: CreateCommentInput) => mutation.mutate(input),
        mutateAsync: (input: CreateCommentInput) => mutation.mutateAsync(input),
        isPending: mutation.isPending,
      };
    },

    useDeleteComment: () => {
      const queryClient = useQueryClient();
      const { user } = useAuth();
      const mutation = useMutation({
        mutationFn: async (commentId: string | number) => {
          const firestore = obterFirestoreObrigatorio();
          const idStr = String(commentId).trim();
          if (!idStr) throw new Error("ID de comentário inválido.");

          await deleteDoc(doc(firestore, COLECOES_FIRESTORE.COMENTARIOS, idStr));
          return idStr;
        },
        onSuccess: (commentId) => {
          queryClient.invalidateQueries({ queryKey: ["comments"] });
          queryClient.invalidateQueries({ queryKey: ["comment-counts"] });
          toast.success("Comentário excluído com sucesso!");

          try {
            void registrarLogAuditoria({
              acao: "EXCLUSAO",
              entidade: "Comentário",
              entidade_id: String(commentId),
              detalhes: `Comentário #${commentId} excluído`,
              metadados: { id_comentario: commentId },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* não-bloqueante */
          }
        },
        onError: (err: any) => {
          console.error("Erro ao excluir comentário:", err);
          toast.error(err?.message || "Falha ao excluir comentário");
        },
      });

      return {
        mutate: (commentId: string | number) => mutation.mutate(commentId),
        isPending: mutation.isPending,
      };
    },

    useCommentCounts: () => {
      const { user } = useAuth();
      const { data, isLoading } = useQuery({
        queryKey: ["comment-counts", user?.uid],
        queryFn: async () => {
          if (!user?.uid || !firebaseConfigurado || !db) return {};

          try {
            const snap = await getDocs(
              query(
                collection(db, COLECOES_FIRESTORE.COMENTARIOS),
                where("id_usuario", "==", user.uid)
              )
            );

            const counts: Record<string, number> = {};
            for (const docSnap of snap.docs) {
              const row = docSnap.data() as ComentarioDoc;
              const cid = String(row.id_cartao);
              counts[cid] = (counts[cid] ?? 0) + 1;
            }
            return counts;
          } catch (err) {
            console.warn("Aviso ao carregar contagem de comentários no Firestore:", err);
            return {};
          }
        },
        enabled: Boolean(user?.uid) && firebaseConfigurado && Boolean(db),
        refetchOnWindowFocus: true,
      });

      return { data: data ?? {}, isLoading };
    },
  };
}
