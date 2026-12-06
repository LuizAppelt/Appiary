/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
} from "firebase/firestore";
import {
  db,
  firebaseConfigurado,
  obterFirestoreObrigatorio,
} from "@/integracoes/firebase/cliente";
import {
  COLECOES_FIRESTORE,
  normalizarIso,
  type CartaoDoc,
  type ChecklistDoc,
  type ItemChecklistDoc,
  type UsuarioDoc,
} from "@/integracoes/firebase/tipos";
import { useAuth } from "@/lib/autenticacao/provedor-autenticacao";
import { toast } from "sonner";
import type {
  CardWithAssignee,
  CreateCardInput,
  UpdateCardInput,
  ReorderInput,
  IdColuna,
  Prioridade,
  Complexity,
  TeamMember,
} from "../tipos";
import {
  carregarChecklistsLocais,
  carregarMetadadosLocais,
  salvarChecklistsLocais,
  salvarMetadadosLocais,
} from "../storage-local";
import {
  registrarConclusaoNoLog,
  desmarcarConclusao,
  extrairUsuarioAuditoria,
  excluirDocumentosEmLote,
} from "../auxiliares";
import { registrarLogAuditoria } from "@/lib/auditoria/servico-auditoria";

function formatarNomeColuna(coluna?: string): string {
  if (coluna === "todo") return "A Fazer";
  if (coluna === "in-progress") return "Em Progresso";
  if (coluna === "done") return "Concluído";
  return coluna || "";
}

async function carregarMembrosUsuario(uid: string): Promise<Array<UsuarioDoc & { id: string }>> {
  if (!db) return [];
  try {
    const q = query(
      collection(db, COLECOES_FIRESTORE.USUARIOS),
      where("id_usuario", "==", uid)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as UsuarioDoc) }));
    }
  } catch {
    /* fallback para leitura direta do próprio documento usuarios/{uid} */
  }

  try {
    const selfSnap = await getDoc(doc(db, COLECOES_FIRESTORE.USUARIOS, uid));
    if (selfSnap.exists()) {
      return [{ id: selfSnap.id, ...(selfSnap.data() as UsuarioDoc) }];
    }
  } catch {
    /* erro silencioso */
  }
  return [];
}

function hidratarCartao(
  id: string,
  row: CartaoDoc,
  allMembers: Array<UsuarioDoc & { id: string }>,
  chkMap: Record<string, any[]>,
  metaMap: Record<string, any>
): CardWithAssignee {
  const meta = metaMap[id] ?? {};
  const rawIds =
    Array.isArray(row.ids_responsaveis) && row.ids_responsaveis.length > 0
      ? row.ids_responsaveis
      : Array.isArray(meta.assignee_ids) && meta.assignee_ids.length > 0
      ? meta.assignee_ids
      : [];
  const idsResponsaveis: string[] = rawIds.map(String);

  const responsaveisList = allMembers
    .filter((m) => idsResponsaveis.includes(String(m.id)) || (m.id_usuario && idsResponsaveis.includes(String(m.id_usuario))))
    .map((m) => ({
      id: String(m.id),
      nome_completo: m.nome_completo,
      iniciais: m.iniciais,
      url_avatar: m.url_avatar ?? null,
      email: m.email,
      funcao: (m.funcao ?? "member") as any,
      status: (m.status ?? "active") as any,
      full_name: m.nome_completo,
      initials: m.iniciais,
      avatar_url: m.url_avatar ?? null,
    }));

  const respObj = responsaveisList[0] ?? null;
  const criadoEm = normalizarIso(row.criado_em);
  const complexidade = ((row.complexidade as Complexity | undefined) ??
    meta.complexity ??
    "medium") as Complexity;
  const checklistsDoCartao = chkMap[id] ?? [];
  const rastreador = meta.time_tracker ?? {
    em_execucao: false,
    tempo_total_segundos: 0,
    pausas: [],
  };

  return {
    id,
    id_usuario: row.id_usuario,
    titulo: row.titulo ?? "",
    descricao: row.descricao ?? "",
    coluna: (row.coluna ?? "todo") as IdColuna,
    prioridade: (row.prioridade ?? "medium") as Prioridade,
    id_responsavel: respObj ? respObj.id : idsResponsaveis[0] ?? null,
    ids_responsaveis: idsResponsaveis,
    responsaveis: responsaveisList,
    data_vencimento: row.data_vencimento ?? null,
    posicao: row.posicao ?? 0,
    criado_em: criadoEm,
    listas_verificacao: checklistsDoCartao,
    complexidade,
    cor: row.cor ?? null,
    rastreador_tempo: rastreador,
    responsavel: respObj,
    // Aliases de compatibilidade
    user_id: row.id_usuario,
    title: row.titulo ?? "",
    description: row.descricao ?? "",
    column: (row.coluna ?? "todo") as IdColuna,
    priority: (row.prioridade ?? "medium") as Prioridade,
    complexity: complexidade,
    time_tracker: rastreador,
    assignee_id: respObj ? respObj.id : idsResponsaveis[0] ?? null,
    assignee_ids: idsResponsaveis,
    assignees: responsaveisList,
    due_date: row.data_vencimento ?? null,
    position: row.posicao ?? 0,
    created_at: criadoEm,
    checklists: checklistsDoCartao,
    color: row.cor ?? null,
    assignee: respObj,
  };
}

export function criarModuloCartoes() {
  return {
    useCards: () => {
      const { user } = useAuth();
      const { data, isLoading } = useQuery({
        queryKey: ["cards", user?.uid],
        queryFn: async () => {
          if (!user || !firebaseConfigurado || !db) return [];

          const qCartoes = query(
            collection(db, COLECOES_FIRESTORE.CARTOES),
            where("id_usuario", "==", user.uid),
            orderBy("coluna", "asc"),
            orderBy("posicao", "asc")
          );
          const cartoesSnap = await getDocs(qCartoes);

          const chkMap = carregarChecklistsLocais();
          try {
            const [chkSnap, itensSnap] = await Promise.all([
              getDocs(
                query(
                  collection(db, COLECOES_FIRESTORE.CHECKLISTS),
                  where("id_usuario", "==", user.uid),
                  orderBy("posicao", "asc")
                )
              ),
              getDocs(
                query(
                  collection(db, COLECOES_FIRESTORE.ITENS_CHECKLIST),
                  where("id_usuario", "==", user.uid),
                  orderBy("posicao", "asc")
                )
              ),
            ]);

            const itensPorChecklist: Record<string, any[]> = {};
            for (const itemDoc of itensSnap.docs) {
              const it = itemDoc.data() as ItemChecklistDoc;
              const chkId = String(it.id_checklist);
              if (!itensPorChecklist[chkId]) itensPorChecklist[chkId] = [];
              itensPorChecklist[chkId].push({
                id: itemDoc.id,
                id_checklist: chkId,
                titulo: it.titulo ?? "",
                esta_concluido: Boolean(it.esta_concluido),
                posicao: it.posicao ?? 0,
                title: it.titulo ?? "",
                is_completed: Boolean(it.esta_concluido),
                position: it.posicao ?? 0,
              });
            }

            const grouped: Record<string, any[]> = {};
            for (const chkDoc of chkSnap.docs) {
              const c = chkDoc.data() as ChecklistDoc;
              const cid = String(c.id_cartao);
              if (!grouped[cid]) grouped[cid] = [];
              const itensOrdenados = (itensPorChecklist[chkDoc.id] ?? []).sort(
                (a, b) => (a.posicao ?? 0) - (b.posicao ?? 0)
              );
              grouped[cid].push({
                id: chkDoc.id,
                id_cartao: cid,
                titulo: c.titulo ?? "Checklist",
                prioridade: (c.prioridade ?? "medium") as Prioridade,
                posicao: c.posicao ?? 0,
                itens: itensOrdenados,
                card_id: cid,
                title: c.titulo ?? "Checklist",
                priority: (c.prioridade ?? "medium") as Prioridade,
                position: c.posicao ?? 0,
                items: itensOrdenados,
              });
            }

            // Sincroniza o mapa local com o estado canônico do Firestore para todos os cartões do usuário
            for (const cartaoDoc of cartoesSnap.docs) {
              chkMap[cartaoDoc.id] = grouped[cartaoDoc.id] ?? [];
            }
            salvarChecklistsLocais(chkMap);
          } catch {
            /* Fallback seguro para chkMap do storage local */
          }

          const allMembers = await carregarMembrosUsuario(user.uid);
          const metaMap = carregarMetadadosLocais();

          return cartoesSnap.docs.map((d) =>
            hidratarCartao(d.id, d.data() as CartaoDoc, allMembers, chkMap, metaMap)
          );
        },
        enabled: !!user && firebaseConfigurado && !!db,
        refetchOnWindowFocus: true,
      });
      return { data: data ?? [], isLoading };
    },

    useCard: (id: string) => {
      const { user } = useAuth();
      const { data, isLoading } = useQuery({
        queryKey: ["card", id],
        queryFn: async () => {
          if (!user || !id || !firebaseConfigurado || !db) return null;

          let cardSnap;
          try {
            cardSnap = await getDoc(doc(db, COLECOES_FIRESTORE.CARTOES, id));
          } catch (err: any) {
            if (err?.code === "permission-denied") {
              return null;
            }
            throw err;
          }
          if (!cardSnap.exists()) return null;

          const row = cardSnap.data() as CartaoDoc;
          if (row.id_usuario && row.id_usuario !== user.uid) {
            return null;
          }

          const chkMap = carregarChecklistsLocais();
          try {
            const [chkSnap, itensByCardSnap] = await Promise.all([
              getDocs(
                query(
                  collection(db, COLECOES_FIRESTORE.CHECKLISTS),
                  where("id_usuario", "==", user.uid),
                  where("id_cartao", "==", id),
                  orderBy("posicao", "asc")
                )
              ),
              getDocs(
                query(
                  collection(db, COLECOES_FIRESTORE.ITENS_CHECKLIST),
                  where("id_usuario", "==", user.uid),
                  where("id_cartao", "==", id),
                  orderBy("posicao", "asc")
                )
              ),
            ]);

            let itemDocs = itensByCardSnap.docs;
            if (itemDocs.length === 0 && !chkSnap.empty) {
              const allItemsSnap = await getDocs(
                query(
                  collection(db, COLECOES_FIRESTORE.ITENS_CHECKLIST),
                  where("id_usuario", "==", user.uid),
                  orderBy("posicao", "asc")
                )
              );
              const chkIds = new Set(chkSnap.docs.map((c) => c.id));
              itemDocs = allItemsSnap.docs.filter((it) =>
                chkIds.has(String((it.data() as ItemChecklistDoc).id_checklist))
              );
            }

            const itensPorChecklist: Record<string, any[]> = {};
            for (const itemDoc of itemDocs) {
              const it = itemDoc.data() as ItemChecklistDoc;
              const chkId = String(it.id_checklist);
              if (!itensPorChecklist[chkId]) itensPorChecklist[chkId] = [];
              itensPorChecklist[chkId].push({
                id: itemDoc.id,
                id_checklist: chkId,
                titulo: it.titulo ?? "",
                esta_concluido: Boolean(it.esta_concluido),
                posicao: it.posicao ?? 0,
                title: it.titulo ?? "",
                is_completed: Boolean(it.esta_concluido),
                position: it.posicao ?? 0,
              });
            }

            const parsed = chkSnap.docs.map((chkDoc) => {
              const c = chkDoc.data() as ChecklistDoc;
              const itensOrdenados = (itensPorChecklist[chkDoc.id] ?? []).sort(
                (a, b) => (a.posicao ?? 0) - (b.posicao ?? 0)
              );
              return {
                id: chkDoc.id,
                id_cartao: id,
                titulo: c.titulo ?? "Checklist",
                prioridade: (c.prioridade ?? "medium") as Prioridade,
                posicao: c.posicao ?? 0,
                itens: itensOrdenados,
                card_id: id,
                title: c.titulo ?? "Checklist",
                priority: (c.prioridade ?? "medium") as Prioridade,
                position: c.posicao ?? 0,
                items: itensOrdenados,
              };
            });

            chkMap[id] = parsed;
            salvarChecklistsLocais(chkMap);
          } catch {
            /* Fallback seguro para chkMap do storage local */
          }

          const allMembers = await carregarMembrosUsuario(user.uid);
          const metaMap = carregarMetadadosLocais();

          return hidratarCartao(cardSnap.id, row, allMembers, chkMap, metaMap);
        },
        enabled: !!user && !!id && firebaseConfigurado && !!db,
        refetchOnWindowFocus: true,
      });
      return { data: data ?? null, isLoading };
    },

    useCreateCard: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();
      const mutation = useMutation({
        mutationFn: async (input: CreateCardInput) => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) {
            throw new Error("Usuário não autenticado.");
          }

          const rawRespIds =
            input.ids_responsaveis !== undefined
              ? input.ids_responsaveis ?? []
              : input.assignee_ids !== undefined
              ? input.assignee_ids ?? []
              : input.id_responsavel
              ? [String(input.id_responsavel)]
              : input.assignee_id
              ? [String(input.assignee_id)]
              : [];

          const nowIso = new Date().toISOString();
          const payload: Omit<CartaoDoc, "id"> = {
            id_usuario: user.uid,
            titulo: input.titulo ?? input.title ?? "",
            descricao: input.descricao ?? input.description ?? "",
            coluna: input.coluna ?? input.column ?? "todo",
            prioridade: input.prioridade ?? input.priority ?? "low",
            data_vencimento: input.data_vencimento ?? input.due_date ?? null,
            posicao: input.posicao ?? input.nextPosition ?? 0,
            ids_responsaveis: rawRespIds.map(String),
            complexidade: "medium",
            cor: null,
            criado_em: nowIso,
            atualizado_em: nowIso,
          };

          const docRef = await addDoc(
            collection(firestore, COLECOES_FIRESTORE.CARTOES),
            payload
          );

          if (rawRespIds.length > 0) {
            const metaMap = carregarMetadadosLocais();
            metaMap[docRef.id] = {
              ...(metaMap[docRef.id] ?? {}),
              assignee_ids: rawRespIds.map(String),
            };
            salvarMetadadosLocais(metaMap);
          }

          try {
            void registrarLogAuditoria({
              acao: "CRIACAO",
              entidade: "Demanda",
              entidade_id: docRef.id,
              entidade_titulo: payload.titulo,
              detalhes: `Demanda criada com prioridade ${payload.prioridade} na coluna ${formatarNomeColuna(payload.coluna)}`,
              metadados: {
                titulo: payload.titulo,
                prioridade: payload.prioridade,
                coluna: payload.coluna,
                responsaveis: rawRespIds,
              },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* log de auditoria não-bloqueante */
          }

          return { id: docRef.id, ...payload };
        },
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["cards"] });
          queryClient.invalidateQueries({ queryKey: ["dashboard-kpis"] });
          queryClient.invalidateQueries({ queryKey: ["completion-by-week"] });
          queryClient.invalidateQueries({ queryKey: ["priority-donut"] });
          queryClient.invalidateQueries({ queryKey: ["velocity-by-day"] });
        },
        onError: (err: any) => {
          console.error("Erro ao criar cartão:", err);
          toast.error(err?.message || "Falha ao criar cartão");
        },
      });
      return {
        mutate: (input: CreateCardInput) => mutation.mutate(input),
        isPending: mutation.isPending,
      };
    },

    useUpdateCard: () => {
      const queryClient = useQueryClient();
      const { user } = useAuth();
      const mutation = useMutation({
        mutationFn: async ({
          id,
          fields,
        }: {
          id: string;
          fields: UpdateCardInput;
        }) => {
          const firestore = obterFirestoreObrigatorio();
          const patch: Record<string, any> = {
            atualizado_em: new Date().toISOString(),
          };

          if (fields.titulo !== undefined || fields.title !== undefined) {
            patch.titulo = fields.titulo !== undefined ? fields.titulo : fields.title;
          }
          if (fields.descricao !== undefined || fields.description !== undefined) {
            patch.descricao =
              fields.descricao !== undefined ? fields.descricao : fields.description;
          }
          if (fields.coluna !== undefined || fields.column !== undefined) {
            patch.coluna = fields.coluna !== undefined ? fields.coluna : fields.column;
          }
          if (fields.prioridade !== undefined || fields.priority !== undefined) {
            patch.prioridade =
              fields.prioridade !== undefined ? fields.prioridade : fields.priority;
          }
          if (fields.complexidade !== undefined || fields.complexity !== undefined) {
            patch.complexidade =
              fields.complexidade !== undefined ? fields.complexidade : fields.complexity;
          }
          if (fields.cor !== undefined || fields.color !== undefined) {
            patch.cor = fields.cor !== undefined ? fields.cor : (fields.color ?? null);
          }
          if (fields.data_vencimento !== undefined || fields.due_date !== undefined) {
            patch.data_vencimento =
              fields.data_vencimento !== undefined
                ? fields.data_vencimento
                : (fields.due_date ?? null);
          }
          if (fields.posicao !== undefined || fields.position !== undefined) {
            patch.posicao =
              fields.posicao !== undefined ? fields.posicao : fields.position;
          }

          const rawRespIds =
            fields.ids_responsaveis !== undefined
              ? fields.ids_responsaveis
              : fields.assignee_ids;
          const singleRespId =
            fields.id_responsavel !== undefined
              ? fields.id_responsavel
              : fields.assignee_id;

          if (rawRespIds !== undefined) {
            patch.ids_responsaveis = rawRespIds ? rawRespIds.map(String) : [];
          } else if (singleRespId !== undefined) {
            patch.ids_responsaveis = singleRespId ? [String(singleRespId)] : [];
          }

          await updateDoc(doc(firestore, COLECOES_FIRESTORE.CARTOES, id), patch);
          return { id, ...patch };
        },
        onMutate: async ({ id, fields }) => {
          const cardsKey = ["cards", user?.uid];
          const previous = queryClient.getQueryData<CardWithAssignee[]>(cardsKey);
          const previousSingle = queryClient.getQueryData<CardWithAssignee>(["card", id]);

          const currentCard = previous?.find((c) => c.id === id) ?? previousSingle;
          const prevCol = currentCard?.coluna ?? currentCard?.column;
          const nextCol = fields.coluna ?? fields.column;

          if (nextCol === "done" && prevCol !== "done") {
            registrarConclusaoNoLog(id, user, queryClient);
          } else if (nextCol && nextCol !== "done" && prevCol === "done") {
            desmarcarConclusao(id, queryClient);
          }

          await queryClient.cancelQueries({ queryKey: ["cards"] });
          await queryClient.cancelQueries({ queryKey: ["card", id] });

          const teamMembers =
            queryClient.getQueryData<TeamMember[]>(["team_members", user?.uid]) ??
            queryClient.getQueryData<TeamMember[]>(["team_members"]) ??
            [];

          const rawRespIds =
            fields.ids_responsaveis !== undefined
              ? fields.ids_responsaveis
              : fields.assignee_ids;
          let newRespId =
            fields.id_responsavel !== undefined
              ? fields.id_responsavel
              : fields.assignee_id;
          let respObj: any = undefined;
          let responsaveisList: any = undefined;

          if (rawRespIds !== undefined) {
            const metaMap = carregarMetadadosLocais();
            metaMap[id] = {
              ...(metaMap[id] ?? {}),
              assignee_ids: rawRespIds ? rawRespIds.map(String) : [],
            };
            salvarMetadadosLocais(metaMap);

            responsaveisList = (rawRespIds ?? [])
              .map((rId) => {
                const found = teamMembers.find((m) => String(m.id) === String(rId));
                return found
                  ? {
                      id: String(found.id),
                      nome_completo: found.nome_completo,
                      iniciais: found.iniciais,
                      url_avatar: found.url_avatar,
                      full_name: found.nome_completo,
                      initials: found.iniciais,
                      avatar_url: found.url_avatar,
                    }
                  : null;
              })
              .filter(Boolean);
            respObj = responsaveisList[0] ?? null;
            newRespId = respObj ? respObj.id : null;
          } else if (newRespId !== undefined) {
            if (newRespId) {
              const found = teamMembers.find((m) => String(m.id) === String(newRespId));
              if (found) {
                respObj = {
                  id: String(found.id),
                  nome_completo: found.nome_completo,
                  iniciais: found.iniciais,
                  url_avatar: found.url_avatar,
                  full_name: found.nome_completo,
                  initials: found.iniciais,
                  avatar_url: found.url_avatar,
                };
                responsaveisList = [respObj];
              } else {
                respObj = null;
                responsaveisList = [];
              }
            } else {
              respObj = null;
              responsaveisList = [];
            }
          }

          const aplicarPatchOtimista = (card: CardWithAssignee): CardWithAssignee => {
            const updated: any = { ...card, ...fields };
            if (rawRespIds !== undefined) {
              const idsStr = (rawRespIds ?? []).map(String);
              updated.ids_responsaveis = idsStr;
              updated.assignee_ids = idsStr;
              updated.responsaveis = responsaveisList;
              updated.assignees = responsaveisList;
              updated.id_responsavel = newRespId;
              updated.responsavel = respObj;
              updated.assignee = respObj;
            } else if (newRespId !== undefined) {
              updated.id_responsavel = newRespId;
              updated.responsavel = respObj;
              updated.assignee = respObj;
              updated.ids_responsaveis = newRespId ? [String(newRespId)] : [];
              updated.assignee_ids = newRespId ? [String(newRespId)] : [];
              updated.responsaveis = responsaveisList;
              updated.assignees = responsaveisList;
            }
            if (fields.data_vencimento !== undefined) {
              updated.data_vencimento = fields.data_vencimento;
              updated.due_date = fields.data_vencimento;
            } else if (fields.due_date !== undefined) {
              updated.data_vencimento = fields.due_date;
              updated.due_date = fields.due_date;
            }
            return updated;
          };

          if (previous) {
            queryClient.setQueryData<CardWithAssignee[]>(
              cardsKey,
              previous.map((c) => (c.id === id ? aplicarPatchOtimista(c) : c))
            );
          }

          if (previousSingle) {
            queryClient.setQueryData<CardWithAssignee>(
              ["card", id],
              aplicarPatchOtimista(previousSingle)
            );
          }

          try {
            const currentTitle =
              fields.titulo ??
              fields.title ??
              previousSingle?.titulo ??
              previous?.find((c) => c.id === id)?.titulo;
            void registrarLogAuditoria({
              acao: "ATUALIZACAO",
              entidade: "Demanda",
              entidade_id: id,
              entidade_titulo: currentTitle,
              detalhes: "Demanda atualizada",
              metadados: {
                id,
                campos_alterados: Object.keys(fields),
              },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* log de auditoria não-bloqueante */
          }

          return { previous, previousSingle, cardsKey };
        },
        onError: (err: any, { id }, context) => {
          console.error("Erro ao atualizar cartão:", err);
          if (context?.previous) {
            queryClient.setQueryData(context.cardsKey, context.previous);
          }
          if (context?.previousSingle) {
            queryClient.setQueryData(["card", id], context.previousSingle);
          }
          toast.error(err?.message || "Falha ao atualizar cartão");
        },
        onSettled: (_data, _err, { id }) => {
          queryClient.invalidateQueries({ queryKey: ["cards"] });
          queryClient.invalidateQueries({ queryKey: ["card", id] });
          queryClient.invalidateQueries({ queryKey: ["dashboard-kpis"] });
        },
      });
      return {
        mutate: (id: string, fields: UpdateCardInput) =>
          mutation.mutate({ id, fields }),
        isPending: mutation.isPending,
      };
    },

    useDeleteCard: () => {
      const queryClient = useQueryClient();
      const { user } = useAuth();
      const mutation = useMutation({
        mutationFn: async (id: string) => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) {
            throw new Error("Usuário não autenticado.");
          }

          // Exclusão em cascata atômica (writeBatch em chunks) de comentários, checklists, itens e cartão
          const [comentariosSnap, checklistsSnap, itensByCardSnap] = await Promise.all([
            getDocs(
              query(
                collection(firestore, COLECOES_FIRESTORE.COMENTARIOS),
                where("id_usuario", "==", user.uid),
                where("id_cartao", "==", id)
              )
            ),
            getDocs(
              query(
                collection(firestore, COLECOES_FIRESTORE.CHECKLISTS),
                where("id_usuario", "==", user.uid),
                where("id_cartao", "==", id)
              )
            ),
            getDocs(
              query(
                collection(firestore, COLECOES_FIRESTORE.ITENS_CHECKLIST),
                where("id_usuario", "==", user.uid),
                where("id_cartao", "==", id)
              )
            ),
          ]);

          const refsPorCaminho = new Map<string, DocumentReference>();
          const adicionarRef = (ref: DocumentReference) => {
            refsPorCaminho.set(ref.path, ref);
          };

          comentariosSnap.docs.forEach((d) => adicionarRef(d.ref));
          itensByCardSnap.docs.forEach((d) => adicionarRef(d.ref));

          // Garante exclusão também de itens legados vinculados por id_checklist
          for (const chkDoc of checklistsSnap.docs) {
            adicionarRef(chkDoc.ref);
            const itensChkSnap = await getDocs(
              query(
                collection(firestore, COLECOES_FIRESTORE.ITENS_CHECKLIST),
                where("id_usuario", "==", user.uid),
                where("id_checklist", "==", chkDoc.id)
              )
            );
            itensChkSnap.docs.forEach((d) => adicionarRef(d.ref));
          }

          adicionarRef(doc(firestore, COLECOES_FIRESTORE.CARTOES, id));
          await excluirDocumentosEmLote(firestore, Array.from(refsPorCaminho.values()));

          // Limpa listas de verificação e metadados locais do cartão
          try {
            const chkMap = carregarChecklistsLocais();
            if (chkMap[id]) {
              delete chkMap[id];
              salvarChecklistsLocais(chkMap);
            }
            const metaMap = carregarMetadadosLocais();
            if (metaMap[id]) {
              delete metaMap[id];
              salvarMetadadosLocais(metaMap);
            }
          } catch {
            /* erro silencioso ao limpar cache local do cartão excluído */
          }
        },
        onMutate: async (id) => {
          const cardsKey = ["cards", user?.uid];
          await queryClient.cancelQueries({ queryKey: ["cards"] });
          await queryClient.cancelQueries({ queryKey: ["card", id] });

          const previous = queryClient.getQueryData<CardWithAssignee[]>(cardsKey);
          const previousSingle = queryClient.getQueryData<CardWithAssignee>(["card", id]);
          const cardParaExcluir =
            previous?.find((c) => String(c.id) === String(id)) ?? previousSingle;
          const deletedTitle = cardParaExcluir?.titulo ?? cardParaExcluir?.title ?? null;

          if (previous) {
            queryClient.setQueryData<CardWithAssignee[]>(
              cardsKey,
              previous.filter((c) => c.id !== id)
            );
          }
          return { previous, cardsKey, deletedTitle };
        },
        onSuccess: (_data, id, context) => {
          toast.success("Cartão excluído com sucesso");

          try {
            const tituloExcluido = context?.deletedTitle ?? null;
            void registrarLogAuditoria({
              acao: "EXCLUSAO",
              entidade: "Demanda",
              entidade_id: id,
              entidade_titulo: tituloExcluido,
              detalhes: `Demanda '${tituloExcluido || id}' excluída`,
              metadados: {
                id,
                ...(tituloExcluido ? { titulo: tituloExcluido } : {}),
              },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* log de auditoria não-bloqueante */
          }
        },
        onError: (err: any, _id, context) => {
          console.error("Erro ao excluir cartão:", err);
          if (context?.previous) {
            queryClient.setQueryData(context.cardsKey, context.previous);
          }
          toast.error(err?.message || "Falha ao excluir cartão");
        },
        onSettled: (_data, _error, id) => {
          queryClient.invalidateQueries({ queryKey: ["cards"] });
          if (id) {
            queryClient.removeQueries({ queryKey: ["card", id] });
            queryClient.removeQueries({ queryKey: ["comments", id] });
          }
          queryClient.invalidateQueries({ queryKey: ["comment_counts"] });
          queryClient.invalidateQueries({ queryKey: ["comment-counts"] });
          queryClient.invalidateQueries({ queryKey: ["dashboard-kpis"] });
        },
      });
      return {
        mutate: (id: string) => mutation.mutate(id),
        mutateAsync: (id: string) => mutation.mutateAsync(id),
        isPending: mutation.isPending,
      };
    },

    useReorderCards: () => {
      const queryClient = useQueryClient();
      const { user } = useAuth();
      const mutation = useMutation({
        mutationFn: async (reordered: ReorderInput[]) => {
          const firestore = obterFirestoreObrigatorio();
          if (reordered.length === 0) return;

          const nowIso = new Date().toISOString();
          const TAMANHO_LOTE = 450;
          for (let i = 0; i < reordered.length; i += TAMANHO_LOTE) {
            const fatia = reordered.slice(i, i + TAMANHO_LOTE);
            const batch = writeBatch(firestore);
            for (const c of fatia) {
              const ref = doc(firestore, COLECOES_FIRESTORE.CARTOES, String(c.id));
              batch.update(ref, {
                coluna: c.coluna ?? c.column,
                posicao: c.posicao ?? c.position,
                atualizado_em: nowIso,
              });
            }
            await batch.commit();
          }
        },
        onMutate: async (reordered) => {
          const cardsKey = ["cards", user?.uid];
          const previous = queryClient.getQueryData<CardWithAssignee[]>(cardsKey);
          for (const c of reordered) {
            const currentCard = previous?.find((orig) => orig.id === c.id);
            const prevCol = currentCard?.coluna ?? currentCard?.column;
            const nextCol = c.coluna ?? c.column;
            if (nextCol && prevCol && nextCol !== prevCol) {
              try {
                void registrarLogAuditoria({
                  acao: nextCol === "done" ? "STATUS" : "MOVIMENTACAO",
                  entidade: "Demanda",
                  entidade_id: c.id,
                  entidade_titulo: currentCard?.titulo,
                  detalhes:
                    nextCol === "done"
                      ? "Demanda concluída na coluna Concluído"
                      : `Demanda movida de '${formatarNomeColuna(prevCol)}' para '${formatarNomeColuna(nextCol)}'`,
                  metadados: {
                    coluna_origem: prevCol,
                    coluna_destino: nextCol,
                  },
                  usuario: extrairUsuarioAuditoria(user),
                });
              } catch {
                /* não-bloqueante */
              }
            }
            if (nextCol === "done" && prevCol !== "done") {
              registrarConclusaoNoLog(c.id, user, queryClient);
            } else if (nextCol && nextCol !== "done" && prevCol === "done") {
              desmarcarConclusao(c.id, queryClient);
            }
          }
          await queryClient.cancelQueries({ queryKey: ["cards"] });
          if (previous) {
            const reorderMap = new Map(reordered.map((r) => [r.id, r]));
            queryClient.setQueryData<CardWithAssignee[]>(
              cardsKey,
              previous.map((c) => {
                const update = reorderMap.get(c.id);
                if (!update) return c;
                const nextCol = update.coluna ?? update.column ?? c.coluna;
                const nextPos = update.posicao ?? update.position ?? c.posicao;
                return {
                  ...c,
                  coluna: nextCol,
                  column: nextCol,
                  posicao: nextPos,
                  position: nextPos,
                };
              })
            );
          }
          return { previous, cardsKey };
        },
        onError: (err: any, _vars, context) => {
          console.error("Erro ao reordenar cartões:", err);
          if (context?.previous) {
            queryClient.setQueryData(context.cardsKey, context.previous);
          }
          toast.error(err?.message || "Falha ao reordenar cartões");
        },
        onSettled: () => {
          queryClient.invalidateQueries({ queryKey: ["cards"] });
          queryClient.invalidateQueries({ queryKey: ["dashboard-kpis"] });
        },
      });
      return {
        mutate: (reordered: ReorderInput[]) => mutation.mutate(reordered),
        isPending: mutation.isPending,
      };
    },
  };
}
