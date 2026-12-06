/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQueryClient } from "@tanstack/react-query";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
  type DocumentReference,
} from "firebase/firestore";
import { db, firebaseConfigurado } from "@/integracoes/firebase/cliente";
import {
  COLECOES_FIRESTORE,
  type ChecklistDoc,
  type ItemChecklistDoc,
} from "@/integracoes/firebase/tipos";
import { useAuth } from "@/lib/autenticacao/provedor-autenticacao";
import { toast } from "sonner";
import type { Checklist, ChecklistItem, Prioridade } from "../tipos";
import {
  carregarChecklistsLocais,
  salvarChecklistsLocais,
} from "../storage-local";
import { excluirDocumentosEmLote } from "../auxiliares";

function ehIdTemporario(id: string): boolean {
  return !id || id.startsWith("chk-") || id.startsWith("item-");
}

/**
 * Atualiza o cache do React Query instantaneamente em memória (0ms),
 * tanto para a visualização do cartão aberto quanto para os cartões no quadro Kanban.
 */
function updateQueryCache(
  queryClient: any,
  cardId: string,
  updater: (lists: Checklist[]) => Checklist[]
) {
  queryClient.setQueryData(["card", cardId], (oldCard: any) => {
    if (!oldCard) return oldCard;
    const oldLists: Checklist[] = oldCard.listas_verificacao ?? oldCard.checklists ?? [];
    const newLists = updater(oldLists);
    return {
      ...oldCard,
      listas_verificacao: newLists,
      checklists: newLists,
    };
  });

  queryClient.setQueriesData({ queryKey: ["cards"] }, (oldCards: any) => {
    if (!Array.isArray(oldCards)) return oldCards;
    return oldCards.map((c) => {
      if (String(c.id) !== String(cardId)) return c;
      const oldLists: Checklist[] = c.listas_verificacao ?? c.checklists ?? [];
      const newLists = updater(oldLists);
      return {
        ...c,
        listas_verificacao: newLists,
        checklists: newLists,
      };
    });
  });
}

export function criarModuloChecklists() {
  return {
    useCreateChecklist: () => {
      const queryClient = useQueryClient();
      const { user } = useAuth();

      return {
        mutate: async ({
          cardId,
          card_id,
          title,
          titulo,
          prioridade,
          priority,
          itensIniciais,
          initialItems,
        }: {
          cardId?: string;
          card_id?: string;
          title?: string;
          titulo?: string;
          prioridade?: Prioridade;
          priority?: Prioridade;
          itensIniciais?: string[];
          initialItems?: string[];
        }) => {
          const cId = cardId ?? card_id ?? "";
          if (!cId) {
            toast.error("Cartão não identificado.");
            return;
          }

          const t = (titulo ?? title ?? "Checklist").trim() || "Checklist";
          const prio: Prioridade = prioridade ?? priority ?? "medium";
          const listaInicial = (itensIniciais ?? initialItems ?? [])
            .map((s) => s.trim())
            .filter(Boolean);

          const chkMap = carregarChecklistsLocais();
          const current = chkMap[cId] ?? [];
          if (current.length >= 5) {
            toast.error("Limite máximo de 5 checklists por cartão atingido.");
            return;
          }

          const tempId = `chk-${Date.now()}`;
          const itensTemp: ChecklistItem[] = listaInicial.map((texto, idx) => ({
            id: `item-${Date.now()}-${idx}`,
            titulo: texto,
            esta_concluido: false,
            posicao: idx,
            title: texto,
            is_completed: false,
            position: idx,
          }));

          const newChecklist: Checklist = {
            id: tempId,
            id_cartao: cId,
            titulo: t,
            prioridade: prio,
            posicao: current.length,
            itens: itensTemp,
            card_id: cId,
            title: t,
            priority: prio,
            position: current.length,
            items: itensTemp,
          };

          // 1. Atualização visual instantânea no frontend
          updateQueryCache(queryClient, cId, (lists) => [...lists, newChecklist]);
          chkMap[cId] = [...current, newChecklist];
          salvarChecklistsLocais(chkMap);

          toast.success("Checklist criado com sucesso!");

          // 2. Persistência no Cloud Firestore
          if (firebaseConfigurado && db && user?.uid) {
            try {
              const nowIso = new Date().toISOString();
              const payloadChecklist: Omit<ChecklistDoc, "id"> = {
                id_usuario: user.uid,
                id_cartao: cId,
                titulo: t,
                prioridade: prio,
                posicao: current.length,
                criado_em: nowIso,
              };
              const docRef = await addDoc(
                collection(db, COLECOES_FIRESTORE.CHECKLISTS),
                payloadChecklist
              );
              const realChkId = docRef.id;

              const itensPersistidos: ChecklistItem[] = [];
              for (let idx = 0; idx < listaInicial.length; idx++) {
                const texto = listaInicial[idx];
                const payloadItem: Omit<ItemChecklistDoc, "id"> = {
                  id_usuario: user.uid,
                  id_cartao: cId,
                  id_checklist: realChkId,
                  titulo: texto,
                  esta_concluido: false,
                  posicao: idx,
                  criado_em: nowIso,
                };
                const itemRef = await addDoc(
                  collection(db, COLECOES_FIRESTORE.ITENS_CHECKLIST),
                  payloadItem
                );
                itensPersistidos.push({
                  id: itemRef.id,
                  titulo: texto,
                  esta_concluido: false,
                  posicao: idx,
                  title: texto,
                  is_completed: false,
                  position: idx,
                });
              }

              updateQueryCache(queryClient, cId, (lists) =>
                lists.map((c) =>
                  c.id === tempId
                    ? {
                        ...c,
                        id: realChkId,
                        itens: itensPersistidos.length > 0 ? itensPersistidos : c.itens,
                        items: itensPersistidos.length > 0 ? itensPersistidos : c.items,
                      }
                    : c
                )
              );

              const latestMap = carregarChecklistsLocais();
              latestMap[cId] = (latestMap[cId] ?? []).map((c) =>
                c.id === tempId
                  ? {
                      ...c,
                      id: realChkId,
                      itens: itensPersistidos.length > 0 ? itensPersistidos : c.itens,
                      items: itensPersistidos.length > 0 ? itensPersistidos : c.items,
                    }
                  : c
              );
              salvarChecklistsLocais(latestMap);
            } catch (e) {
              console.warn("Checklist mantido no cache local:", e);
            }
          }
        },
        isPending: false,
      };
    },

    useUpdateChecklist: () => {
      const queryClient = useQueryClient();
      return {
        mutate: async ({
          cardId,
          card_id,
          checklistId,
          checklist_id,
          title,
          titulo,
          prioridade,
          priority,
        }: {
          cardId?: string;
          card_id?: string;
          checklistId?: string;
          checklist_id?: string;
          title?: string;
          titulo?: string;
          prioridade?: Prioridade;
          priority?: Prioridade;
        }) => {
          const cId = cardId ?? card_id ?? "";
          const chkId = checklistId ?? checklist_id ?? "";
          const trimmed = (titulo ?? title ?? "").trim();
          const prio = prioridade ?? priority;

          updateQueryCache(queryClient, cId, (lists) =>
            lists.map((chk) => {
              if (chk.id !== chkId) return chk;
              return {
                ...chk,
                ...(trimmed ? { titulo: trimmed, title: trimmed } : {}),
                ...(prio ? { prioridade: prio, priority: prio } : {}),
              };
            })
          );

          const chkMap = carregarChecklistsLocais();
          const current = chkMap[cId] ?? [];
          chkMap[cId] = current.map((chk) => {
            if (chk.id !== chkId) return chk;
            return {
              ...chk,
              ...(trimmed ? { titulo: trimmed, title: trimmed } : {}),
              ...(prio ? { prioridade: prio, priority: prio } : {}),
            };
          });
          salvarChecklistsLocais(chkMap);

          if (firebaseConfigurado && db && !ehIdTemporario(chkId)) {
            try {
              const patch: Record<string, any> = {};
              if (trimmed) patch.titulo = trimmed;
              if (prio) patch.prioridade = prio;

              if (Object.keys(patch).length > 0) {
                await updateDoc(doc(db, COLECOES_FIRESTORE.CHECKLISTS, chkId), patch);
              }
            } catch (e) {
              console.warn("Aviso ao atualizar checklist no Firestore:", e);
            }
          }
        },
        isPending: false,
      };
    },

    useDeleteChecklist: () => {
      const queryClient = useQueryClient();
      const { user } = useAuth();
      return {
        mutate: async ({
          cardId,
          card_id,
          checklistId,
          checklist_id,
        }: {
          cardId?: string;
          card_id?: string;
          checklistId?: string;
          checklist_id?: string;
        }) => {
          const cId = cardId ?? card_id ?? "";
          const chkId = checklistId ?? checklist_id ?? "";

          updateQueryCache(queryClient, cId, (lists) =>
            lists.filter((chk) => chk.id !== chkId)
          );

          const chkMap = carregarChecklistsLocais();
          const current = chkMap[cId] ?? [];
          chkMap[cId] = current.filter((chk) => chk.id !== chkId);
          salvarChecklistsLocais(chkMap);

          toast.success("Checklist excluído com sucesso!");

          if (firebaseConfigurado && db && user?.uid && !ehIdTemporario(chkId)) {
            try {
              const itensSnap = await getDocs(
                query(
                  collection(db, COLECOES_FIRESTORE.ITENS_CHECKLIST),
                  where("id_usuario", "==", user.uid),
                  where("id_checklist", "==", chkId)
                )
              );
              const refs: DocumentReference[] = [
                ...itensSnap.docs.map((d) => d.ref),
                doc(db, COLECOES_FIRESTORE.CHECKLISTS, chkId),
              ];
              await excluirDocumentosEmLote(db, refs);
            } catch (e) {
              console.warn("Aviso ao excluir checklist no Firestore:", e);
            }
          }
        },
        isPending: false,
      };
    },

    useCreateChecklistItem: () => {
      const queryClient = useQueryClient();
      const { user } = useAuth();
      return {
        mutate: async ({
          cardId,
          card_id,
          checklistId,
          checklist_id,
          title,
          titulo,
        }: {
          cardId?: string;
          card_id?: string;
          checklistId?: string;
          checklist_id?: string;
          title?: string;
          titulo?: string;
        }) => {
          const cId = cardId ?? card_id ?? "";
          const chkId = checklistId ?? checklist_id ?? "";
          const trimmed = (titulo ?? title ?? "").trim();
          if (!trimmed) return;

          const tempItemId = `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const chkMap = carregarChecklistsLocais();
          const current = chkMap[cId] ?? [];
          let itemIndex = 0;

          const newItem: ChecklistItem = {
            id: tempItemId,
            titulo: trimmed,
            esta_concluido: false,
            posicao: itemIndex,
            title: trimmed,
            is_completed: false,
            position: itemIndex,
          };

          updateQueryCache(queryClient, cId, (lists) =>
            lists.map((chk) => {
              if (chk.id !== chkId) return chk;
              const existingItems = chk.itens ?? chk.items ?? [];
              itemIndex = existingItems.length;
              newItem.posicao = itemIndex;
              newItem.position = itemIndex;
              const updatedItems = [...existingItems, newItem];
              return {
                ...chk,
                itens: updatedItems,
                items: updatedItems,
              };
            })
          );

          chkMap[cId] = current.map((chk) => {
            if (chk.id !== chkId) return chk;
            const existingItems = chk.itens ?? chk.items ?? [];
            const updatedItems = [...existingItems, newItem];
            return {
              ...chk,
              itens: updatedItems,
              items: updatedItems,
            };
          });
          salvarChecklistsLocais(chkMap);

          if (firebaseConfigurado && db && user?.uid && !ehIdTemporario(chkId)) {
            try {
              const payload: Omit<ItemChecklistDoc, "id"> = {
                id_usuario: user.uid,
                id_cartao: cId.trim() ? cId.trim() : null,
                id_checklist: chkId,
                titulo: trimmed,
                esta_concluido: false,
                posicao: itemIndex,
                criado_em: new Date().toISOString(),
              };
              const docRef = await addDoc(
                collection(db, COLECOES_FIRESTORE.ITENS_CHECKLIST),
                payload
              );
              const realId = docRef.id;

              updateQueryCache(queryClient, cId, (lists) =>
                lists.map((chk) => {
                  if (chk.id !== chkId) return chk;
                  const updatedItems = (chk.itens ?? []).map((it) =>
                    it.id === tempItemId ? { ...it, id: realId } : it
                  );
                  return { ...chk, itens: updatedItems, items: updatedItems };
                })
              );

              const latestMap = carregarChecklistsLocais();
              latestMap[cId] = (latestMap[cId] ?? []).map((chk) => {
                if (chk.id !== chkId) return chk;
                const updatedItems = (chk.itens ?? []).map((it) =>
                  it.id === tempItemId ? { ...it, id: realId } : it
                );
                return { ...chk, itens: updatedItems, items: updatedItems };
              });
              salvarChecklistsLocais(latestMap);
            } catch (e) {
              console.warn("Aviso ao inserir item de checklist no Firestore:", e);
            }
          }
        },
        isPending: false,
      };
    },

    useUpdateChecklistItem: () => {
      const queryClient = useQueryClient();
      return {
        mutate: async ({
          cardId,
          card_id,
          checklistId,
          checklist_id,
          itemId,
          item_id,
          title,
          titulo,
        }: {
          cardId?: string;
          card_id?: string;
          checklistId?: string;
          checklist_id?: string;
          itemId?: string;
          item_id?: string;
          title?: string;
          titulo?: string;
        }) => {
          const cId = cardId ?? card_id ?? "";
          const chkId = checklistId ?? checklist_id ?? "";
          const itId = itemId ?? item_id ?? "";
          const trimmed = (titulo ?? title ?? "").trim();
          if (!trimmed) return;

          updateQueryCache(queryClient, cId, (lists) =>
            lists.map((chk) => {
              if (chk.id !== chkId) return chk;
              const existingItems = chk.itens ?? chk.items ?? [];
              const updatedItems = existingItems.map((item) =>
                item.id === itId ? { ...item, titulo: trimmed, title: trimmed } : item
              );
              return { ...chk, itens: updatedItems, items: updatedItems };
            })
          );

          const chkMap = carregarChecklistsLocais();
          const current = chkMap[cId] ?? [];
          chkMap[cId] = current.map((chk) => {
            if (chk.id !== chkId) return chk;
            const existingItems = chk.itens ?? chk.items ?? [];
            const updatedItems = existingItems.map((item) =>
              item.id === itId ? { ...item, titulo: trimmed, title: trimmed } : item
            );
            return { ...chk, itens: updatedItems, items: updatedItems };
          });
          salvarChecklistsLocais(chkMap);

          if (firebaseConfigurado && db && !ehIdTemporario(itId)) {
            try {
              await updateDoc(doc(db, COLECOES_FIRESTORE.ITENS_CHECKLIST, itId), {
                titulo: trimmed,
              });
            } catch (e) {
              console.warn("Aviso ao atualizar item de checklist no Firestore:", e);
            }
          }
        },
        isPending: false,
      };
    },

    useDeleteChecklistItem: () => {
      const queryClient = useQueryClient();
      return {
        mutate: async ({
          cardId,
          card_id,
          checklistId,
          checklist_id,
          itemId,
          item_id,
        }: {
          cardId?: string;
          card_id?: string;
          checklistId?: string;
          checklist_id?: string;
          itemId?: string;
          item_id?: string;
        }) => {
          const cId = cardId ?? card_id ?? "";
          const chkId = checklistId ?? checklist_id ?? "";
          const itId = itemId ?? item_id ?? "";

          updateQueryCache(queryClient, cId, (lists) =>
            lists.map((chk) => {
              if (chk.id !== chkId) return chk;
              const existingItems = chk.itens ?? chk.items ?? [];
              const updatedItems = existingItems.filter((item) => item.id !== itId);
              return { ...chk, itens: updatedItems, items: updatedItems };
            })
          );

          const chkMap = carregarChecklistsLocais();
          const current = chkMap[cId] ?? [];
          chkMap[cId] = current.map((chk) => {
            if (chk.id !== chkId) return chk;
            const existingItems = chk.itens ?? chk.items ?? [];
            const updatedItems = existingItems.filter((item) => item.id !== itId);
            return { ...chk, itens: updatedItems, items: updatedItems };
          });
          salvarChecklistsLocais(chkMap);

          if (firebaseConfigurado && db && !ehIdTemporario(itId)) {
            try {
              await deleteDoc(doc(db, COLECOES_FIRESTORE.ITENS_CHECKLIST, itId));
            } catch (e) {
              console.warn("Aviso ao excluir item de checklist no Firestore:", e);
            }
          }
        },
        isPending: false,
      };
    },

    useToggleChecklistItem: () => {
      const queryClient = useQueryClient();
      return {
        mutate: async ({
          cardId,
          card_id,
          checklistId,
          checklist_id,
          itemId,
          item_id,
        }: {
          cardId?: string;
          card_id?: string;
          checklistId?: string;
          checklist_id?: string;
          itemId?: string;
          item_id?: string;
        }) => {
          const cId = cardId ?? card_id ?? "";
          const chkId = checklistId ?? checklist_id ?? "";
          const itId = itemId ?? item_id ?? "";

          let nextVal = false;

          updateQueryCache(queryClient, cId, (lists) =>
            lists.map((chk) => {
              if (chk.id !== chkId) return chk;
              const existingItems = chk.itens ?? chk.items ?? [];
              const updatedItems = existingItems.map((item) => {
                if (item.id !== itId) return item;
                nextVal = !(item.esta_concluido ?? item.is_completed);
                return {
                  ...item,
                  esta_concluido: nextVal,
                  is_completed: nextVal,
                };
              });
              return { ...chk, itens: updatedItems, items: updatedItems };
            })
          );

          const chkMap = carregarChecklistsLocais();
          const current = chkMap[cId] ?? [];
          chkMap[cId] = current.map((chk) => {
            if (chk.id !== chkId) return chk;
            const existingItems = chk.itens ?? chk.items ?? [];
            const updatedItems = existingItems.map((item) => {
              if (item.id !== itId) return item;
              return {
                ...item,
                esta_concluido: nextVal,
                is_completed: nextVal,
              };
            });
            return { ...chk, itens: updatedItems, items: updatedItems };
          });
          salvarChecklistsLocais(chkMap);

          if (firebaseConfigurado && db && !ehIdTemporario(itId)) {
            try {
              await updateDoc(doc(db, COLECOES_FIRESTORE.ITENS_CHECKLIST, itId), {
                esta_concluido: nextVal,
              });
            } catch (e) {
              console.warn("Aviso ao alternar item de checklist no Firestore:", e);
            }
          }
        },
        isPending: false,
      };
    },
  };
}
