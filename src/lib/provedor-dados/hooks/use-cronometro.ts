/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addDoc,
  collection,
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
  type CartaoDoc,
  type RegistroTempoDoc,
} from "@/integracoes/firebase/tipos";
import {
  configuracaoComplexidade,
  type RastreadorTempoTarefa,
} from "@/tipos/quadro";
import type {
  Complexity,
  EntradaCriarRegistroTempoManual,
  FiltrosRegistrosTempo,
  RegistroTempo,
} from "../tipos";
import { useAuth } from "@/lib/autenticacao/provedor-autenticacao";
import {
  encerrarSessoesAbertasCartao,
  extrairUsuarioAuditoria,
  mapearRegistroTempoDoc,
  registrarConclusaoNoLog,
  stringOpcionalOuNula,
  updateTrackerQueryCache,
} from "../auxiliares";
import { registrarLogAuditoria } from "@/lib/auditoria/servico-auditoria";

async function resolverIdProjetoCartao(
  queryClient: any,
  uid: string,
  cardId: string
): Promise<string | null> {
  const cachedSingle = queryClient.getQueryData(["card", cardId]) as any;
  if (cachedSingle && cachedSingle.id_projeto !== undefined) {
    return stringOpcionalOuNula(cachedSingle.id_projeto, 1);
  }
  const cachedList = queryClient.getQueryData(["cards", uid]) as
    | any[]
    | undefined;
  const found = cachedList?.find((c) => String(c.id) === cardId);
  if (found && found.id_projeto !== undefined) {
    return stringOpcionalOuNula(found.id_projeto, 1);
  }

  if (db) {
    try {
      const snap = await getDoc(doc(db, COLECOES_FIRESTORE.CARTOES, cardId));
      if (snap.exists()) {
        return stringOpcionalOuNula((snap.data() as CartaoDoc).id_projeto, 1);
      }
    } catch {
      /* fallback para null */
    }
  }
  return null;
}

function obterTrackerCache(
  queryClient: any,
  uid: string | undefined,
  cardId: string
): RastreadorTempoTarefa {
  const cachedSingle = queryClient.getQueryData(["card", cardId]) as any;
  const cachedList = queryClient.getQueryData(["cards", uid]) as
    | any[]
    | undefined;
  const found =
    cachedSingle ?? cachedList?.find((c) => String(c.id) === cardId);
  return (
    found?.rastreador_tempo ??
    found?.time_tracker ?? {
      em_execucao: false,
      is_running: false,
      tempo_total_segundos: 0,
      total_spent_seconds: 0,
      pausas: [],
      pauses: [],
    }
  );
}

export function criarModuloCronometro() {
  return {
    useRegistrosTempo: (filtros?: FiltrosRegistrosTempo) => {
      const { user } = useAuth();
      const idProjeto = filtros?.idProjeto;
      const idCartao = filtros?.idCartao;

      const { data, isLoading } = useQuery({
        queryKey: ["registros-tempo", user?.uid, idProjeto ?? null, idCartao ?? null],
        queryFn: async (): Promise<RegistroTempo[]> => {
          if (!user?.uid || !firebaseConfigurado || !db) return [];

          const condicoes = [where("id_usuario", "==", user.uid)];
          if (idCartao) {
            condicoes.push(where("id_cartao", "==", idCartao));
          } else if (idProjeto) {
            condicoes.push(where("id_projeto", "==", idProjeto));
          }

          const snap = await getDocs(
            query(
              collection(db, COLECOES_FIRESTORE.REGISTROS_TEMPO),
              ...condicoes
            )
          );

          let lista = snap.docs.map((d) =>
            mapearRegistroTempoDoc(d.id, d.data() as RegistroTempoDoc)
          );

          if (idCartao && idProjeto) {
            lista = lista.filter((r) => r.id_projeto === idProjeto);
          }

          return lista.sort(
            (a, b) =>
              new Date(b.iniciado_em).getTime() -
              new Date(a.iniciado_em).getTime()
          );
        },
        enabled: !!user?.uid && firebaseConfigurado && !!db,
        refetchOnWindowFocus: true,
      });

      return { data: data ?? [], isLoading };
    },

    useCriarRegistroTempoManual: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();

      const mutation = useMutation({
        mutationFn: async (
          input: EntradaCriarRegistroTempoManual
        ): Promise<RegistroTempo> => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) {
            throw new Error("Usuário não autenticado.");
          }

          const nowIso = new Date().toISOString();
          const iniciadoIso = new Date(input.iniciado_em).toISOString();
          const duracaoSegundos = Math.max(
            0,
            Math.min(31536000, Math.round(Number(input.duracao_segundos ?? 0)))
          );
          const finalizadoIso =
            input.finalizado_em !== undefined
              ? input.finalizado_em
                ? new Date(input.finalizado_em).toISOString()
                : null
              : new Date(
                  new Date(iniciadoIso).getTime() + duracaoSegundos * 1000
                ).toISOString();

          const idProjeto =
            input.id_projeto !== undefined
              ? stringOpcionalOuNula(input.id_projeto, 1)
              : await resolverIdProjetoCartao(
                  queryClient,
                  user.uid,
                  input.id_cartao
                );

          const payload: Omit<RegistroTempoDoc, "id"> = {
            id_usuario: user.uid,
            id_cartao: String(input.id_cartao),
            id_projeto: idProjeto,
            iniciado_em: iniciadoIso,
            finalizado_em: finalizadoIso,
            duracao_segundos: duracaoSegundos,
            motivo_pausa: stringOpcionalOuNula(input.motivo_pausa, 0, 500),
            tipo: input.tipo ?? "manual",
            faturavel: input.faturavel !== false,
            criado_em: nowIso,
            atualizado_em: nowIso,
          };

          const docRef = await addDoc(
            collection(firestore, COLECOES_FIRESTORE.REGISTROS_TEMPO),
            payload
          );

          try {
            void registrarLogAuditoria({
              acao: "CRONOMETRO",
              entidade: "Cronômetro",
              entidade_id: input.id_cartao,
              detalhes: `Registro de tempo manual adicionado (${duracaoSegundos}s)`,
              metadados: {
                registro_id: docRef.id,
                card_id: input.id_cartao,
                id_projeto: idProjeto,
                duracao_segundos: duracaoSegundos,
                faturavel: payload.faturavel,
              },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* não-bloqueante */
          }

          return { id: docRef.id, ...payload };
        },
        onSuccess: (registro) => {
          queryClient.invalidateQueries({ queryKey: ["registros-tempo"] });
          queryClient.invalidateQueries({ queryKey: ["cards"] });
          queryClient.invalidateQueries({
            queryKey: ["card", registro.id_cartao],
          });
          toast.success("Registro de tempo salvo");
        },
        onError: (err: any) => {
          console.error("Erro ao criar registro de tempo manual:", err);
          toast.error(err?.message || "Falha ao registrar tempo manual");
        },
      });

      return {
        mutate: (input: EntradaCriarRegistroTempoManual) =>
          mutation.mutate(input),
        mutateAsync: (input: EntradaCriarRegistroTempoManual) =>
          mutation.mutateAsync(input),
        isPending: mutation.isPending,
      };
    },

    useStartTaskTimer: () => {
      const queryClient = useQueryClient();
      const { user } = useAuth();

      const mutation = useMutation({
        mutationFn: async (cardId: string) => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) {
            throw new Error("Usuário não autenticado.");
          }
          const cId = String(cardId);
          const nowIso = new Date().toISOString();

          // Encerra eventual sessão aberta do mesmo cartão antes de iniciar nova
          await encerrarSessoesAbertasCartao(firestore, user.uid, cId, nowIso, null);

          const idProjeto = await resolverIdProjetoCartao(
            queryClient,
            user.uid,
            cId
          );

          const payload: Omit<RegistroTempoDoc, "id"> = {
            id_usuario: user.uid,
            id_cartao: cId,
            id_projeto: idProjeto,
            iniciado_em: nowIso,
            finalizado_em: null,
            duracao_segundos: 0,
            motivo_pausa: null,
            tipo: "sessao",
            faturavel: true,
            criado_em: nowIso,
            atualizado_em: nowIso,
          };

          const docRef = await addDoc(
            collection(firestore, COLECOES_FIRESTORE.REGISTROS_TEMPO),
            payload
          );

          try {
            void registrarLogAuditoria({
              acao: "CRONOMETRO",
              entidade: "Cronômetro",
              entidade_id: cId,
              detalhes: `Cronômetro iniciado para a demanda #${cId}`,
              metadados: {
                card_id: cId,
                registro_id: docRef.id,
                operacao: "iniciar",
              },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* não-bloqueante */
          }

          return { cId, nowIso };
        },
        onMutate: async (cardId: string) => {
          const cId = String(cardId);
          const nowIso = new Date().toISOString();
          const tracker = obterTrackerCache(queryClient, user?.uid, cId);
          const updatedTracker: RastreadorTempoTarefa = {
            ...tracker,
            em_execucao: true,
            is_running: true,
            iniciado_em: nowIso,
            started_at: nowIso,
            ultima_acao_em: nowIso,
            last_action_at: nowIso,
          };
          updateTrackerQueryCache(queryClient, cId, updatedTracker);
          return { cId, previousTracker: tracker };
        },
        onSuccess: ({ cId }) => {
          queryClient.invalidateQueries({ queryKey: ["registros-tempo"] });
          queryClient.invalidateQueries({ queryKey: ["cards"] });
          queryClient.invalidateQueries({ queryKey: ["card", cId] });
          toast.success("Cronômetro iniciado");
        },
        onError: (err: any, _cardId, ctx) => {
          if (ctx?.previousTracker) {
            updateTrackerQueryCache(queryClient, ctx.cId, ctx.previousTracker);
          }
          console.error("Erro ao iniciar cronômetro:", err);
          toast.error(err?.message || "Falha ao iniciar cronômetro");
        },
      });

      return {
        mutate: (cardId: string) => mutation.mutate(cardId),
        isPending: mutation.isPending,
      };
    },

    usePauseTaskTimer: () => {
      const queryClient = useQueryClient();
      const { user } = useAuth();

      const mutation = useMutation({
        mutationFn: async ({
          cardId,
          card_id,
          reason,
          motivo,
        }: {
          cardId?: string;
          card_id?: string;
          reason?: string;
          motivo?: string;
        }) => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) {
            throw new Error("Usuário não autenticado.");
          }
          const cId = String(cardId ?? card_id ?? "");
          if (!cId) return null;

          const nowIso = new Date().toISOString();
          const reasonText =
            (motivo ?? reason ?? "Pausa").trim().slice(0, 500) || "Pausa";

          await encerrarSessoesAbertasCartao(
            firestore,
            user.uid,
            cId,
            nowIso,
            reasonText
          );

          try {
            void registrarLogAuditoria({
              acao: "CRONOMETRO",
              entidade: "Cronômetro",
              entidade_id: cId,
              detalhes: `Cronômetro pausado para a demanda #${cId}`,
              metadados: {
                card_id: cId,
                operacao: "pausar",
                motivo: reasonText,
              },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* não-bloqueante */
          }

          return { cId };
        },
        onMutate: async ({ cardId, card_id, reason, motivo }) => {
          const cId = String(cardId ?? card_id ?? "");
          if (!cId) return undefined;
          const now = new Date();
          const nowIso = now.toISOString();
          const tracker = obterTrackerCache(queryClient, user?.uid, cId);
          const started = tracker.iniciado_em ?? tracker.started_at;
          const elapsed =
            (tracker.em_execucao || tracker.is_running) && started
              ? Math.max(
                  0,
                  Math.floor((now.getTime() - new Date(started).getTime()) / 1000)
                )
              : 0;
          const totalSpent =
            (tracker.tempo_total_segundos ?? tracker.total_spent_seconds ?? 0) +
            elapsed;
          const reasonText = (motivo ?? reason ?? "Pausa").trim() || "Pausa";
          const existingPauses = tracker.pausas ?? tracker.pauses ?? [];
          const newPause = {
            id: `pause-${Date.now()}`,
            pausado_em: nowIso,
            paused_at: nowIso,
            retomado_em: null,
            resumed_at: null,
            duracao_segundos: 0,
            duration_seconds: 0,
            motivo: reasonText,
            reason: reasonText,
            tipo: "pausa" as const,
            type: "pausa" as const,
          };

          const updatedTracker: RastreadorTempoTarefa = {
            ...tracker,
            em_execucao: false,
            is_running: false,
            iniciado_em: null,
            started_at: null,
            tempo_total_segundos: totalSpent,
            total_spent_seconds: totalSpent,
            ultima_acao_em: nowIso,
            last_action_at: nowIso,
            pausas: [...existingPauses, newPause],
            pauses: [...existingPauses, newPause],
          };
          updateTrackerQueryCache(queryClient, cId, updatedTracker);
          return { cId, previousTracker: tracker };
        },
        onSuccess: (res) => {
          if (!res) return;
          queryClient.invalidateQueries({ queryKey: ["registros-tempo"] });
          queryClient.invalidateQueries({ queryKey: ["cards"] });
          queryClient.invalidateQueries({ queryKey: ["card", res.cId] });
          toast.info("Cronômetro pausado");
        },
        onError: (err: any, _vars, ctx) => {
          if (ctx?.previousTracker) {
            updateTrackerQueryCache(queryClient, ctx.cId, ctx.previousTracker);
          }
          console.error("Erro ao pausar cronômetro:", err);
          toast.error(err?.message || "Falha ao pausar cronômetro");
        },
      });

      return {
        mutate: (input: {
          cardId?: string;
          card_id?: string;
          reason?: string;
          motivo?: string;
        }) => mutation.mutate(input),
        isPending: mutation.isPending,
      };
    },

    useResumeTaskTimer: () => {
      const queryClient = useQueryClient();
      const { user } = useAuth();

      const mutation = useMutation({
        mutationFn: async (cardId: string) => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) {
            throw new Error("Usuário não autenticado.");
          }
          const cId = String(cardId);
          const nowIso = new Date().toISOString();

          await encerrarSessoesAbertasCartao(firestore, user.uid, cId, nowIso, null);

          const idProjeto = await resolverIdProjetoCartao(
            queryClient,
            user.uid,
            cId
          );

          const payload: Omit<RegistroTempoDoc, "id"> = {
            id_usuario: user.uid,
            id_cartao: cId,
            id_projeto: idProjeto,
            iniciado_em: nowIso,
            finalizado_em: null,
            duracao_segundos: 0,
            motivo_pausa: null,
            tipo: "sessao",
            faturavel: true,
            criado_em: nowIso,
            atualizado_em: nowIso,
          };

          await addDoc(
            collection(firestore, COLECOES_FIRESTORE.REGISTROS_TEMPO),
            payload
          );

          return { cId };
        },
        onMutate: async (cardId: string) => {
          const cId = String(cardId);
          const nowIso = new Date().toISOString();
          const tracker = obterTrackerCache(queryClient, user?.uid, cId);
          const updatedTracker: RastreadorTempoTarefa = {
            ...tracker,
            em_execucao: true,
            is_running: true,
            iniciado_em: nowIso,
            started_at: nowIso,
            ultima_acao_em: nowIso,
            last_action_at: nowIso,
          };
          updateTrackerQueryCache(queryClient, cId, updatedTracker);
          return { cId, previousTracker: tracker };
        },
        onSuccess: ({ cId }) => {
          queryClient.invalidateQueries({ queryKey: ["registros-tempo"] });
          queryClient.invalidateQueries({ queryKey: ["cards"] });
          queryClient.invalidateQueries({ queryKey: ["card", cId] });
          toast.success("Cronômetro retomado");
        },
        onError: (err: any, _cardId, ctx) => {
          if (ctx?.previousTracker) {
            updateTrackerQueryCache(queryClient, ctx.cId, ctx.previousTracker);
          }
          console.error("Erro ao retomar cronômetro:", err);
          toast.error(err?.message || "Falha ao retomar cronômetro");
        },
      });

      return {
        mutate: (cardId: string) => mutation.mutate(cardId),
        isPending: mutation.isPending,
      };
    },

    useStopTaskTimer: () => {
      const queryClient = useQueryClient();
      const { user } = useAuth();

      const mutation = useMutation({
        mutationFn: async (cardId: string) => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) {
            throw new Error("Usuário não autenticado.");
          }
          const cId = String(cardId);
          const nowIso = new Date().toISOString();

          await encerrarSessoesAbertasCartao(firestore, user.uid, cId, nowIso, null);
          return { cId };
        },
        onMutate: async (cardId: string) => {
          const cId = String(cardId);
          const now = new Date();
          const nowIso = now.toISOString();
          const tracker = obterTrackerCache(queryClient, user?.uid, cId);
          const started = tracker.iniciado_em ?? tracker.started_at;
          const elapsed =
            (tracker.em_execucao || tracker.is_running) && started
              ? Math.max(
                  0,
                  Math.floor((now.getTime() - new Date(started).getTime()) / 1000)
                )
              : 0;
          const totalSpent =
            (tracker.tempo_total_segundos ?? tracker.total_spent_seconds ?? 0) +
            elapsed;

          const updatedTracker: RastreadorTempoTarefa = {
            ...tracker,
            em_execucao: false,
            is_running: false,
            iniciado_em: null,
            started_at: null,
            tempo_total_segundos: totalSpent,
            total_spent_seconds: totalSpent,
            ultima_acao_em: nowIso,
            last_action_at: nowIso,
          };
          updateTrackerQueryCache(queryClient, cId, updatedTracker);
          return { cId, previousTracker: tracker };
        },
        onSuccess: ({ cId }) => {
          queryClient.invalidateQueries({ queryKey: ["registros-tempo"] });
          queryClient.invalidateQueries({ queryKey: ["cards"] });
          queryClient.invalidateQueries({ queryKey: ["card", cId] });
          toast.success("Cronômetro finalizado e tempo registrado");
        },
        onError: (err: any, _cardId, ctx) => {
          if (ctx?.previousTracker) {
            updateTrackerQueryCache(queryClient, ctx.cId, ctx.previousTracker);
          }
          console.error("Erro ao finalizar cronômetro:", err);
          toast.error(err?.message || "Falha ao finalizar cronômetro");
        },
      });

      return {
        mutate: (cardId: string) => mutation.mutate(cardId),
        isPending: mutation.isPending,
      };
    },

    useMarkTaskCompleted: () => {
      const queryClient = useQueryClient();
      const { user } = useAuth();
      return {
        mutate: (cardId: string) => {
          registrarConclusaoNoLog(cardId, user, queryClient);
        },
        isPending: false,
      };
    },

    useUpdateTaskComplexity: () => {
      const queryClient = useQueryClient();
      const { user } = useAuth();

      const mutation = useMutation({
        mutationFn: async ({
          cardId,
          card_id,
          complexity,
          complexidade,
          horas_estimadas,
          estimatedHours,
        }: {
          cardId?: string;
          card_id?: string;
          complexity?: Complexity;
          complexidade?: Complexity;
          horas_estimadas?: number;
          estimatedHours?: number;
        }) => {
          const firestore = obterFirestoreObrigatorio();
          const cId = String(cardId ?? card_id ?? "");
          if (!cId) throw new Error("ID do cartão inválido.");

          const compl = (complexidade ?? complexity ?? "medium") as Complexity;
          const horasRaw =
            horas_estimadas !== undefined
              ? horas_estimadas
              : estimatedHours !== undefined
              ? estimatedHours
              : configuracaoComplexidade[compl].estimatedHours;
          const horasEstimadas = Math.max(
            0,
            Math.min(100000, Number(horasRaw ?? 0))
          );

          await updateDoc(doc(firestore, COLECOES_FIRESTORE.CARTOES, cId), {
            complexidade: compl,
            horas_estimadas: horasEstimadas,
            atualizado_em: new Date().toISOString(),
          });

          return { cId, compl, horasEstimadas };
        },
        onMutate: async ({
          cardId,
          card_id,
          complexity,
          complexidade,
          horas_estimadas,
          estimatedHours,
        }) => {
          const cId = String(cardId ?? card_id ?? "");
          const compl = (complexidade ?? complexity ?? "medium") as Complexity;
          const horasRaw =
            horas_estimadas !== undefined
              ? horas_estimadas
              : estimatedHours !== undefined
              ? estimatedHours
              : configuracaoComplexidade[compl].estimatedHours;
          const horasEstimadas = Math.max(0, Number(horasRaw ?? 0));

          const cardsKey = ["cards", user?.uid];
          const previousCards = queryClient.getQueryData<any[]>(cardsKey);
          const previousCard = queryClient.getQueryData<any>(["card", cId]);

          if (previousCards) {
            queryClient.setQueryData(
              cardsKey,
              previousCards.map((c) =>
                String(c.id) === cId
                  ? {
                      ...c,
                      complexidade: compl,
                      complexity: compl,
                      horas_estimadas: horasEstimadas,
                    }
                  : c
              )
            );
          }
          if (previousCard) {
            queryClient.setQueryData(["card", cId], {
              ...previousCard,
              complexidade: compl,
              complexity: compl,
              horas_estimadas: horasEstimadas,
            });
          }

          return { cId, cardsKey, previousCards, previousCard };
        },
        onSuccess: ({ cId, compl }) => {
          queryClient.invalidateQueries({ queryKey: ["cards"] });
          queryClient.invalidateQueries({ queryKey: ["card", cId] });
          toast.success(
            `Complexidade alterada para ${configuracaoComplexidade[compl].label}`
          );
        },
        onError: (err: any, _vars, ctx) => {
          if (ctx?.previousCards) {
            queryClient.setQueryData(ctx.cardsKey, ctx.previousCards);
          }
          if (ctx?.previousCard) {
            queryClient.setQueryData(["card", ctx.cId], ctx.previousCard);
          }
          console.error("Erro ao atualizar complexidade no Firestore:", err);
          toast.error(err?.message || "Falha ao atualizar complexidade");
        },
      });

      return {
        mutate: (input: {
          cardId?: string;
          card_id?: string;
          complexity?: Complexity;
          complexidade?: Complexity;
          horas_estimadas?: number;
          estimatedHours?: number;
        }) => mutation.mutate(input),
        isPending: mutation.isPending,
      };
    },
  };
}
