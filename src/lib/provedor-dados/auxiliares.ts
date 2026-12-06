/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
  type Firestore,
} from "firebase/firestore";
import { db, firebaseConfigurado } from "@/integracoes/firebase/cliente";
import {
  COLECOES_FIRESTORE,
  normalizarIso,
  type CartaoDoc,
  type RegistroTempoDoc,
} from "@/integracoes/firebase/tipos";
import type { RastreadorTempoTarefa, RegistroPausaTempo } from "@/tipos/quadro";
import type { RegistroTempo } from "./tipos";

// ── Auxiliar: obter início da semana ISO (segunda-feira) ──────────────

export function getWeekStart(dateStr: string): string {
  const d = new Date(dateStr);
  const day = d.getUTCDay();
  const diff = d.getUTCDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), diff));
  return monday.toISOString().slice(0, 10);
}

// ── Auxiliar: sanitização de payload Firestore (remove `undefined`) ───

export function sanitizarValorFirestore(valor: unknown): unknown {
  if (valor === undefined) return undefined;
  if (valor === null || typeof valor !== "object") return valor;
  if (Array.isArray(valor)) {
    return valor
      .filter((item) => item !== undefined)
      .map((item) => sanitizarValorFirestore(item));
  }
  const limpo: Record<string, unknown> = {};
  for (const [chave, val] of Object.entries(valor as Record<string, unknown>)) {
    if (val !== undefined) {
      limpo[chave] = sanitizarValorFirestore(val);
    }
  }
  return limpo;
}

export function sanitizarObjetoFirestore<T extends Record<string, any>>(
  obj: T
): Record<string, any> {
  return sanitizarValorFirestore(obj) as Record<string, any>;
}

/**
 * Normaliza strings opcionais/anuláveis para respeitar `minLen` de `firestore.rules`.
 * Quando `minLen > 0` e a string estiver vazia após trim, converte para `null`.
 */
export function stringOpcionalOuNula(
  val: string | null | undefined,
  minLen = 0,
  maxLen?: number
): string | null {
  if (val === null || val === undefined) return null;
  const trimmed = String(val).trim();
  if (trimmed.length < minLen) return null;
  return maxLen !== undefined ? trimmed.slice(0, maxLen) : trimmed;
}

/**
 * Gera token criptograficamente aleatório compatível com `isValidToken` em `firestore.rules`
 * (`^[a-zA-Z0-9_-]{16,128}$`).
 */
export function gerarTokenSeguro(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  const alfabeto =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
  let resultado = "";
  for (let i = 0; i < 32; i++) {
    resultado += alfabeto[Math.floor(Math.random() * alfabeto.length)];
  }
  return resultado;
}

// ── Auxiliar: dados do ator autenticado (Firebase User) ───────────────

export function extrairUsuarioAuditoria(user: any):
  | {
      id: string | null;
      email: string | null;
      nome: string;
    }
  | undefined {
  if (!user) return undefined;
  const uid = user.uid ?? user.id ?? null;
  const email = user.email ?? null;
  const nome =
    user.displayName ??
    user.nome_completo ??
    (email ? String(email).split("@")[0] : null) ??
    "Usuário";
  return {
    id: uid ? String(uid) : null,
    email,
    nome,
  };
}

// ── Auxiliar: exclusão em lote respeitando limite de 500 ops/batch ────

export async function excluirDocumentosEmLote(
  firestore: Firestore,
  refs: DocumentReference[]
): Promise<void> {
  if (refs.length === 0) return;
  const TAMANHO_LOTE = 450;
  for (let i = 0; i < refs.length; i += TAMANHO_LOTE) {
    const fatia = refs.slice(i, i + TAMANHO_LOTE);
    const batch = writeBatch(firestore);
    for (const ref of fatia) {
      batch.delete(ref);
    }
    await batch.commit();
  }
}

// ── Agregação de `registros_tempo` -> `RastreadorTempoTarefa` ─────────

export function mapearRegistroTempoDoc(
  id: string,
  data: RegistroTempoDoc
): RegistroTempo {
  return {
    id,
    id_usuario: data.id_usuario,
    id_cartao: data.id_cartao,
    id_projeto: data.id_projeto ?? null,
    iniciado_em: normalizarIso(data.iniciado_em),
    finalizado_em: data.finalizado_em ? normalizarIso(data.finalizado_em) : null,
    duracao_segundos: Math.max(0, Math.round(Number(data.duracao_segundos ?? 0))),
    motivo_pausa: data.motivo_pausa ?? null,
    tipo: data.tipo ?? "sessao",
    faturavel: data.faturavel !== false,
    criado_em: normalizarIso(data.criado_em),
    ...(data.atualizado_em
      ? { atualizado_em: normalizarIso(data.atualizado_em) }
      : {}),
  };
}

export function agregarRegistrosTempoParaRastreador(
  registros: RegistroTempo[]
): RastreadorTempoTarefa {
  if (!registros || registros.length === 0) {
    return {
      em_execucao: false,
      is_running: false,
      iniciado_em: null,
      started_at: null,
      tempo_total_segundos: 0,
      total_spent_seconds: 0,
      pausas: [],
      pauses: [],
    };
  }

  const ordenados = [...registros].sort(
    (a, b) =>
      new Date(a.iniciado_em).getTime() - new Date(b.iniciado_em).getTime()
  );

  let tempoTotalSegundos = 0;
  let sessaoAberta: RegistroTempo | null = null;
  let ultimaAcaoEm: string | undefined;
  let concluidoEm: string | null = null;
  const pausas: RegistroPausaTempo[] = [];

  for (let i = 0; i < ordenados.length; i++) {
    const reg = ordenados[i];
    const refTempo = reg.finalizado_em ?? reg.iniciado_em;
    if (!ultimaAcaoEm || new Date(refTempo).getTime() >= new Date(ultimaAcaoEm).getTime()) {
      ultimaAcaoEm = refTempo;
    }

    if (reg.tipo === "conclusao") {
      concluidoEm = reg.finalizado_em ?? reg.iniciado_em;
      pausas.push({
        id: reg.id,
        pausado_em: concluidoEm,
        paused_at: concluidoEm,
        retomado_em: null,
        resumed_at: null,
        duracao_segundos: 0,
        duration_seconds: 0,
        motivo: reg.motivo_pausa ?? "Demanda concluída",
        reason: reg.motivo_pausa ?? "Demanda concluída",
        tipo: "conclusao",
        type: "conclusao",
      });
      continue;
    }

    if (reg.tipo === "pausa") {
      pausas.push({
        id: reg.id,
        pausado_em: reg.iniciado_em,
        paused_at: reg.iniciado_em,
        retomado_em: reg.finalizado_em,
        resumed_at: reg.finalizado_em,
        duracao_segundos: reg.duracao_segundos,
        duration_seconds: reg.duracao_segundos,
        motivo: reg.motivo_pausa ?? "Pausa",
        reason: reg.motivo_pausa ?? "Pausa",
        tipo: "pausa",
        type: "pausa",
      });
      continue;
    }

    if (reg.tipo === "manual") {
      tempoTotalSegundos += Math.max(0, Math.round(reg.duracao_segundos));
      continue;
    }

    // tipo === "sessao"
    if (reg.finalizado_em === null) {
      sessaoAberta = reg;
    } else {
      tempoTotalSegundos += Math.max(0, Math.round(reg.duracao_segundos));

      if (reg.motivo_pausa && reg.motivo_pausa.trim().length > 0) {
        const proximaSessao = ordenados
          .slice(i + 1)
          .find((cand) => cand.tipo === "sessao");
        const retomadoEm = proximaSessao?.iniciado_em ?? null;
        const duracaoPausa =
          retomadoEm && reg.finalizado_em
            ? Math.max(
                0,
                Math.floor(
                  (new Date(retomadoEm).getTime() -
                    new Date(reg.finalizado_em).getTime()) /
                    1000
                )
              )
            : 0;

        pausas.push({
          id: reg.id,
          pausado_em: reg.finalizado_em,
          paused_at: reg.finalizado_em,
          retomado_em: retomadoEm,
          resumed_at: retomadoEm,
          duracao_segundos: duracaoPausa,
          duration_seconds: duracaoPausa,
          motivo: reg.motivo_pausa,
          reason: reg.motivo_pausa,
          tipo: "pausa",
          type: "pausa",
        });
      }
    }
  }

  return {
    em_execucao: Boolean(sessaoAberta),
    is_running: Boolean(sessaoAberta),
    iniciado_em: sessaoAberta ? sessaoAberta.iniciado_em : null,
    started_at: sessaoAberta ? sessaoAberta.iniciado_em : null,
    tempo_total_segundos: tempoTotalSegundos,
    total_spent_seconds: tempoTotalSegundos,
    ultima_acao_em: ultimaAcaoEm,
    last_action_at: ultimaAcaoEm,
    concluido_em: concluidoEm,
    completed_at: concluidoEm,
    pausas,
    pauses: pausas,
  };
}

// ── Sincronização e Atualização do Cronômetro no Cache / Firestore ────

export function updateTrackerQueryCache(
  queryClient: any,
  cardId: string,
  updatedTracker: RastreadorTempoTarefa
) {
  if (!queryClient) return;
  const cIdStr = String(cardId);
  queryClient.setQueryData(["card", cIdStr], (oldCard: any) => {
    if (!oldCard) return oldCard;
    return {
      ...oldCard,
      rastreador_tempo: updatedTracker,
      time_tracker: updatedTracker,
    };
  });
  queryClient.setQueriesData({ queryKey: ["cards"] }, (oldCards: any) => {
    if (!Array.isArray(oldCards)) return oldCards;
    return oldCards.map((c) => {
      if (String(c.id) !== cIdStr) return c;
      return {
        ...c,
        rastreador_tempo: updatedTracker,
        time_tracker: updatedTracker,
      };
    });
  });
}

export async function encerrarSessoesAbertasCartao(
  firestore: Firestore,
  uid: string,
  cardId: string,
  nowIso: string,
  motivoPausa: string | null = null
): Promise<number> {
  const snap = await getDocs(
    query(
      collection(firestore, COLECOES_FIRESTORE.REGISTROS_TEMPO),
      where("id_usuario", "==", uid),
      where("id_cartao", "==", cardId)
    )
  );

  const abertas = snap.docs.filter((d) => {
    const data = d.data() as RegistroTempoDoc;
    return data.finalizado_em === null && data.tipo === "sessao";
  });

  if (abertas.length === 0) return 0;

  const nowMs = new Date(nowIso).getTime();
  let totalEncerrado = 0;

  await Promise.all(
    abertas.map(async (d) => {
      const data = d.data() as RegistroTempoDoc;
      const startMs = new Date(normalizarIso(data.iniciado_em)).getTime();
      const duracao = Math.max(0, Math.round((nowMs - startMs) / 1000));
      totalEncerrado += duracao;
      await updateDoc(d.ref, {
        finalizado_em: nowIso,
        duracao_segundos: duracao,
        motivo_pausa: motivoPausa !== null ? motivoPausa.slice(0, 500) : null,
        atualizado_em: nowIso,
      });
    })
  );

  return totalEncerrado;
}

export function registrarConclusaoNoLog(
  cardId: string,
  user?: any,
  queryClient?: any
): RastreadorTempoTarefa | undefined {
  try {
    const cId = String(cardId);
    const uid = user?.uid ? String(user.uid) : null;
    const nowIso = new Date().toISOString();

    const cachedCard =
      queryClient?.getQueryData(["card", cId]) ??
      (queryClient?.getQueryData(["cards", uid]) as any[] | undefined)?.find(
        (c: any) => String(c.id) === cId
      );
    const trackerAtual: RastreadorTempoTarefa = cachedCard?.rastreador_tempo ??
      cachedCard?.time_tracker ?? {
        em_execucao: false,
        tempo_total_segundos: 0,
        pausas: [],
      };

    const isRunning = Boolean(trackerAtual.em_execucao || trackerAtual.is_running);
    const started = trackerAtual.iniciado_em ?? trackerAtual.started_at;
    const elapsed =
      isRunning && started
        ? Math.max(
            0,
            Math.floor((Date.now() - new Date(started).getTime()) / 1000)
          )
        : 0;
    const totalSpent =
      (trackerAtual.tempo_total_segundos ??
        trackerAtual.total_spent_seconds ??
        0) + elapsed;

    const existingPauses = trackerAtual.pausas ?? trackerAtual.pauses ?? [];
    const userName =
      user?.displayName ??
      user?.nome_completo ??
      user?.email?.split("@")[0] ??
      "Usuário";

    const conclusaoLog: RegistroPausaTempo = {
      id: `conclusao-${Date.now()}`,
      pausado_em: nowIso,
      paused_at: nowIso,
      retomado_em: null,
      resumed_at: null,
      duracao_segundos: 0,
      duration_seconds: 0,
      motivo: "Demanda concluída (movida para a coluna Concluído)",
      reason: "Demanda concluída (movida para a coluna Concluído)",
      usuario_id: uid,
      usuario_nome: userName,
      usuario_email: user?.email ?? null,
      user_name: userName,
      tipo: "conclusao",
      type: "conclusao",
    };

    const updatedTracker: RastreadorTempoTarefa = {
      ...trackerAtual,
      em_execucao: false,
      is_running: false,
      iniciado_em: null,
      started_at: null,
      tempo_total_segundos: totalSpent,
      total_spent_seconds: totalSpent,
      ultima_acao_em: nowIso,
      last_action_at: nowIso,
      concluido_em: nowIso,
      completed_at: nowIso,
      concluido_por_nome: userName,
      completed_by_name: userName,
      concluido_por_id: uid,
      concluido_por_email: user?.email ?? null,
      pausas: [...existingPauses, conclusaoLog],
      pauses: [...existingPauses, conclusaoLog],
    };

    if (queryClient) {
      updateTrackerQueryCache(queryClient, cId, updatedTracker);
    }

    // Persiste no Firestore (encerra sessões abertas + registra marco de conclusão)
    if (firebaseConfigurado && db && uid) {
      const firestore = db;
      void (async () => {
        try {
          await encerrarSessoesAbertasCartao(firestore, uid, cId, nowIso, null);
          let idProjeto: string | null = cachedCard?.id_projeto ?? null;
          if (idProjeto === null && !cachedCard) {
            const cardSnap = await getDoc(
              doc(firestore, COLECOES_FIRESTORE.CARTOES, cId)
            );
            if (cardSnap.exists()) {
              idProjeto =
                stringOpcionalOuNula(
                  (cardSnap.data() as CartaoDoc).id_projeto,
                  1
                );
            }
          }
          const payloadConclusao: Omit<RegistroTempoDoc, "id"> = {
            id_usuario: uid,
            id_cartao: cId,
            id_projeto: stringOpcionalOuNula(idProjeto, 1),
            iniciado_em: nowIso,
            finalizado_em: nowIso,
            duracao_segundos: 0,
            motivo_pausa: "Demanda concluída (movida para a coluna Concluído)",
            tipo: "conclusao",
            faturavel: false,
            criado_em: nowIso,
            atualizado_em: nowIso,
          };
          await addDoc(
            collection(firestore, COLECOES_FIRESTORE.REGISTROS_TEMPO),
            payloadConclusao
          );
          if (queryClient) {
            queryClient.invalidateQueries({ queryKey: ["registros-tempo"] });
            queryClient.invalidateQueries({ queryKey: ["cards"] });
            queryClient.invalidateQueries({ queryKey: ["card", cId] });
          }
        } catch (err) {
          console.warn("Aviso ao registrar conclusão em registros_tempo:", err);
        }
      })();
    }

    return updatedTracker;
  } catch (err) {
    console.error("Erro ao registrar conclusão no log:", err);
  }
}

export function desmarcarConclusao(
  cardId: string,
  queryClient?: any
): RastreadorTempoTarefa | undefined {
  try {
    const cId = String(cardId);
    const cachedCard = queryClient?.getQueryData(["card", cId]);
    const tracker = cachedCard?.rastreador_tempo ?? cachedCard?.time_tracker;
    if (!tracker) return undefined;

    const updatedTracker: RastreadorTempoTarefa = {
      ...tracker,
      concluido_em: null,
      completed_at: null,
      concluido_por_nome: null,
      completed_by_name: null,
      concluido_por_id: null,
      concluido_por_email: null,
    };

    if (queryClient) {
      updateTrackerQueryCache(queryClient, cId, updatedTracker);
      queryClient.invalidateQueries({ queryKey: ["cards"] });
      queryClient.invalidateQueries({ queryKey: ["card", cId] });
    }

    return updatedTracker;
  } catch (err) {
    console.error("Erro ao desmarcar conclusão no log:", err);
  }
}
