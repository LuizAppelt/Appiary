import { useQuery } from "@tanstack/react-query";
import {
  collection,
  getDocs,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { db, firebaseConfigurado } from "@/integracoes/firebase/cliente";
import {
  COLECOES_FIRESTORE,
  normalizarIso,
  type CartaoDoc,
} from "@/integracoes/firebase/tipos";
import { useAuth } from "@/lib/autenticacao/provedor-autenticacao";
import type {
  KpisPainel,
  ConclusaoPorSemana,
  RoscaPrioridade,
  VelocidadePorDia,
} from "../tipos";
import { getWeekStart } from "../auxiliares";

export function criarModuloPainel() {
  return {
    useDashboardKpis: () => {
      const { user } = useAuth();
      const { data, isLoading } = useQuery({
        queryKey: ["dashboard-kpis", user?.uid],
        queryFn: async () => {
          if (!user?.uid || !firebaseConfigurado || !db) {
            return { total: 0, done: 0, inProgress: 0, todo: 0 };
          }
          const snap = await getDocs(
            query(
              collection(db, COLECOES_FIRESTORE.CARTOES),
              where("id_usuario", "==", user.uid)
            )
          );
          const rows = snap.docs.map((d) => d.data() as CartaoDoc);
          return {
            total: rows.length,
            done: rows.filter((c) => c.coluna === "done").length,
            inProgress: rows.filter((c) => c.coluna === "in-progress").length,
            todo: rows.filter((c) => c.coluna === "todo").length,
          };
        },
        enabled: !!user?.uid && firebaseConfigurado && !!db,
      });
      return {
        data: (data ?? { total: 0, done: 0, inProgress: 0, todo: 0 }) as KpisPainel,
        isLoading,
      };
    },

    useCompletionByWeek: () => {
      const { user } = useAuth();
      const { data, isLoading } = useQuery({
        queryKey: ["completion-by-week", user?.uid],
        queryFn: async () => {
          if (!user?.uid || !firebaseConfigurado || !db) return [];
          const snap = await getDocs(
            query(
              collection(db, COLECOES_FIRESTORE.CARTOES),
              where("id_usuario", "==", user.uid),
              where("coluna", "==", "done")
            )
          );
          const weekMap = new Map<string, number>();
          for (const docSnap of snap.docs) {
            const card = docSnap.data() as CartaoDoc;
            const criadoEm = normalizarIso(card.criado_em);
            const weekStart = getWeekStart(criadoEm);
            weekMap.set(weekStart, (weekMap.get(weekStart) ?? 0) + 1);
          }
          return Array.from(weekMap.entries())
            .map(([weekStart, count]) => ({ weekStart, count }))
            .sort((a, b) => a.weekStart.localeCompare(b.weekStart));
        },
        enabled: !!user?.uid && firebaseConfigurado && !!db,
      });
      return { data: (data ?? []) as ConclusaoPorSemana[], isLoading };
    },

    usePriorityDonut: () => {
      const { user } = useAuth();
      const { data, isLoading } = useQuery({
        queryKey: ["priority-donut", user?.uid],
        queryFn: async () => {
          if (!user?.uid || !firebaseConfigurado || !db) {
            return ["high", "medium", "low"].map((p) => ({
              priority: p,
              count: 0,
            }));
          }
          const snap = await getDocs(
            query(
              collection(db, COLECOES_FIRESTORE.CARTOES),
              where("id_usuario", "==", user.uid)
            )
          );
          const priorityMap = new Map<string, number>();
          for (const docSnap of snap.docs) {
            const card = docSnap.data() as CartaoDoc;
            const prio = card.prioridade || "medium";
            priorityMap.set(prio, (priorityMap.get(prio) ?? 0) + 1);
          }
          return ["high", "medium", "low"].map((p) => ({
            priority: p,
            count: priorityMap.get(p) ?? 0,
          }));
        },
        enabled: !!user?.uid && firebaseConfigurado && !!db,
      });
      return { data: (data ?? []) as RoscaPrioridade[], isLoading };
    },

    useVelocityByDay: () => {
      const { user } = useAuth();
      const { data, isLoading } = useQuery({
        queryKey: ["velocity-by-day", user?.uid],
        queryFn: async () => {
          if (!user?.uid || !firebaseConfigurado || !db) return [];
          const snap = await getDocs(
            query(
              collection(db, COLECOES_FIRESTORE.CARTOES),
              where("id_usuario", "==", user.uid),
              orderBy("criado_em", "asc")
            )
          );
          const dayMap = new Map<string, number>();
          for (const docSnap of snap.docs) {
            const card = docSnap.data() as CartaoDoc;
            const date = normalizarIso(card.criado_em).slice(0, 10);
            dayMap.set(date, (dayMap.get(date) ?? 0) + 1);
          }
          return Array.from(dayMap.entries())
            .map(([date, count]) => ({ date, count }))
            .sort((a, b) => a.date.localeCompare(b.date));
        },
        enabled: !!user?.uid && firebaseConfigurado && !!db,
      });
      return { data: (data ?? []) as VelocidadePorDia[], isLoading };
    },
  };
}
