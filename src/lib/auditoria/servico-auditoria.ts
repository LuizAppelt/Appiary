import {
  addDoc,
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { auth, db, firebaseConfigurado } from "@/integracoes/firebase/cliente";
import {
  COLECOES_FIRESTORE,
  normalizarIso,
  type LogAuditoriaDoc,
} from "@/integracoes/firebase/tipos";
import type {
  LogAuditoria,
  EntradaRegistrarLog,
  FiltrosLogs,
  TipoAcaoAuditoria,
  TipoEntidadeAuditoria,
} from "@/tipos/auditoria";

export type TipoAcaoAuditoriaFms =
  | TipoAcaoAuditoria
  | "IA_PLANEJAMENTO"
  | "SYNC_GITHUB"
  | "ENVIO_EMAIL";

export type TipoEntidadeAuditoriaFms =
  | TipoEntidadeAuditoria
  | "Cliente"
  | "Projeto"
  | "Contrato"
  | "Template"
  | "IA"
  | "GitHub"
  | "Email";

export interface EntradaRegistrarLogFms
  extends Omit<EntradaRegistrarLog, "acao" | "entidade"> {
  acao: TipoAcaoAuditoriaFms;
  entidade: TipoEntidadeAuditoriaFms;
}

export const CHAVE_STORAGE_LOGS = "sgdi-logs-auditoria-v1";

export function carregarLogsStorage(): LogAuditoria[] {
  try {
    const raw = localStorage.getItem(CHAVE_STORAGE_LOGS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        // Remove automaticamente registros mockados legados (log-seed-*) de sessões antigas
        const reais = parsed.filter(
          (item: LogAuditoria) =>
            typeof item?.id === "string" && !item.id.startsWith("log-seed-")
        );
        if (reais.length !== parsed.length) {
          salvarLogsStorage(reais);
        }
        return reais;
      }
    }
  } catch {
    /* fallback seguro */
  }

  return [];
}

export function salvarLogsStorage(logs: LogAuditoria[]): void {
  try {
    localStorage.setItem(CHAVE_STORAGE_LOGS, JSON.stringify(logs));
  } catch {
    /* erro silencioso no storage */
  }
}

function sanitizarValorFirestore(valor: unknown): unknown {
  if (valor === undefined) return null;
  if (valor === null || typeof valor !== "object") return valor;
  if (Array.isArray(valor)) {
    return valor.map((item) =>
      item === undefined ? null : sanitizarValorFirestore(item)
    );
  }
  const limpo: Record<string, unknown> = {};
  for (const [chave, val] of Object.entries(valor as Record<string, unknown>)) {
    if (val !== undefined) {
      limpo[chave] = sanitizarValorFirestore(val);
    }
  }
  return limpo;
}

export function sanitizarMetadadosFirestore(
  metadados: Record<string, unknown> | null | undefined
): Record<string, unknown> {
  if (!metadados || typeof metadados !== "object") return {};
  return sanitizarValorFirestore(metadados) as Record<string, unknown>;
}

export async function registrarLogAuditoria(
  entrada: EntradaRegistrarLog | EntradaRegistrarLogFms
): Promise<LogAuditoria> {
  const agoraIso = new Date().toISOString();

  const usuarioAtual = auth?.currentUser ?? null;
  let usuarioId = entrada.usuario?.id ?? usuarioAtual?.uid ?? null;
  let usuarioNome = entrada.usuario?.nome ?? null;
  let usuarioEmail = entrada.usuario?.email ?? null;

  if ((!usuarioNome || !usuarioEmail) && usuarioAtual) {
    usuarioId = usuarioId ?? usuarioAtual.uid;
    usuarioEmail = usuarioEmail ?? usuarioAtual.email ?? null;
    usuarioNome =
      usuarioNome ??
      usuarioAtual.displayName ??
      usuarioAtual.email?.split("@")[0] ??
      "Usuário";
  }

  const logId = `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

  const metadadosLimpos = entrada.metadados
    ? sanitizarMetadadosFirestore(entrada.metadados)
    : null;

  const novoLog: LogAuditoria = {
    id: logId,
    id_usuario: usuarioId,
    usuario_nome: usuarioNome || "Usuário",
    usuario_email: usuarioEmail || null,
    acao: entrada.acao as TipoAcaoAuditoria,
    entidade: entrada.entidade as TipoEntidadeAuditoria,
    entidade_id: entrada.entidade_id ? String(entrada.entidade_id) : null,
    entidade_titulo: entrada.entidade_titulo || null,
    detalhes: entrada.detalhes,
    metadados: metadadosLimpos,
    criado_em: agoraIso,
  };

  // Salvar no storage local primeiro para retorno e renderização instantânea
  const logsAtuais = carregarLogsStorage();
  const logsAtualizados = [novoLog, ...logsAtuais].slice(0, 500);
  salvarLogsStorage(logsAtualizados);

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("sgdi-novo-log-auditoria", { detail: novoLog }));
  }

  // Persistir na coleção append-only `logs_auditoria` do Cloud Firestore (sempre com id_usuario == uid)
  if (firebaseConfigurado && db && usuarioAtual?.uid) {
    try {
      const payloadDb: Omit<LogAuditoriaDoc, "id"> = {
        id_usuario: usuarioAtual.uid,
        usuario_nome: novoLog.usuario_nome,
        usuario_email: novoLog.usuario_email ?? null,
        acao: novoLog.acao,
        entidade: novoLog.entidade,
        entidade_id: novoLog.entidade_id ?? null,
        entidade_titulo: novoLog.entidade_titulo ?? null,
        detalhes: novoLog.detalhes,
        metadados: sanitizarMetadadosFirestore(novoLog.metadados),
        criado_em: agoraIso,
      };

      await addDoc(collection(db, COLECOES_FIRESTORE.LOGS_AUDITORIA), payloadDb);
    } catch (err) {
      console.debug("Aviso de sincronização remota de log no Firestore:", err);
    }
  }

  return novoLog;
}

export async function buscarLogsAuditoria(
  filtros?: FiltrosLogs
): Promise<LogAuditoria[]> {
  let logs: LogAuditoria[] = [];

  // 1. Buscar da coleção remota do Cloud Firestore filtrada por id_usuario
  const usuarioAtual = auth?.currentUser ?? null;
  if (firebaseConfigurado && db && usuarioAtual?.uid) {
    try {
      const q = query(
        collection(db, COLECOES_FIRESTORE.LOGS_AUDITORIA),
        where("id_usuario", "==", usuarioAtual.uid),
        orderBy("criado_em", "desc"),
        limit(200)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        logs = snap.docs.map((docSnap) => {
          const item = docSnap.data() as LogAuditoriaDoc;
          return {
            id: docSnap.id,
            id_usuario: item.id_usuario ?? usuarioAtual.uid,
            usuario_nome: item.usuario_nome ?? "Usuário",
            usuario_email: item.usuario_email ?? null,
            acao: item.acao as TipoAcaoAuditoria,
            entidade: item.entidade as TipoEntidadeAuditoria,
            entidade_id: item.entidade_id ?? null,
            entidade_titulo: item.entidade_titulo ?? null,
            detalhes: item.detalhes ?? "",
            metadados: item.metadados ?? null,
            criado_em: normalizarIso(item.criado_em),
          };
        });
      }
    } catch {
      /* fallback seguro para storage local */
    }
  }

  // 2. Se vazio ou offline, carrega do storage local
  if (logs.length === 0) {
    logs = carregarLogsStorage();
  }

  // 3. Aplicar filtros em memória
  if (!filtros) return logs;

  return logs.filter((log) => {
    if (filtros.termoBusca && filtros.termoBusca.trim() !== "") {
      const termo = filtros.termoBusca.toLowerCase().trim();
      const coincide =
        log.detalhes.toLowerCase().includes(termo) ||
        log.usuario_nome.toLowerCase().includes(termo) ||
        (log.usuario_email && log.usuario_email.toLowerCase().includes(termo)) ||
        (log.entidade_titulo && log.entidade_titulo.toLowerCase().includes(termo)) ||
        log.entidade.toLowerCase().includes(termo) ||
        log.acao.toLowerCase().includes(termo);

      if (!coincide) return false;
    }

    if (filtros.acao && filtros.acao !== "todas" && log.acao !== filtros.acao) {
      return false;
    }

    if (
      filtros.entidade &&
      filtros.entidade !== "todas" &&
      log.entidade !== filtros.entidade
    ) {
      return false;
    }

    if (filtros.idUsuario && filtros.idUsuario !== "todos") {
      if (log.id_usuario !== filtros.idUsuario && log.usuario_nome !== filtros.idUsuario) {
        return false;
      }
    }

    if (filtros.periodo && filtros.periodo !== "todos") {
      const dataLog = new Date(log.criado_em).getTime();
      const agora = Date.now();

      if (filtros.periodo === "hoje") {
        const inicioHoje = new Date();
        inicioHoje.setHours(0, 0, 0, 0);
        if (dataLog < inicioHoje.getTime()) return false;
      } else if (filtros.periodo === "7dias") {
        const seteDiasAtras = agora - 7 * 24 * 60 * 60 * 1000;
        if (dataLog < seteDiasAtras) return false;
      } else if (filtros.periodo === "30dias") {
        const trintaDiasAtras = agora - 30 * 24 * 60 * 60 * 1000;
        if (dataLog < trintaDiasAtras) return false;
      }
    }

    return true;
  });
}

export function exportarLogsCSV(logs: LogAuditoria[]): void {
  const cabecalho = [
    "Data/Hora",
    "Usuário",
    "E-mail",
    "Ação",
    "Entidade",
    "ID Entidade",
    "Título/Referência",
    "Detalhes",
  ];

  const linhas = logs.map((log) => [
    new Date(log.criado_em).toLocaleString("pt-BR"),
    log.usuario_nome,
    log.usuario_email || "",
    log.acao,
    log.entidade,
    log.entidade_id || "",
    (log.entidade_titulo || "").replace(/"/g, '""'),
    log.detalhes.replace(/"/g, '""'),
  ]);

  const conteudoCsv = [
    cabecalho.map((col) => `"${col}"`).join(";"),
    ...linhas.map((row) => row.map((col) => `"${col}"`).join(";")),
  ].join("\r\n");

  const blob = new Blob(["\uFEFF" + conteudoCsv], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute(
    "download",
    `sgdi-logs-auditoria-${new Date().toISOString().slice(0, 10)}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportarLogsJSON(logs: LogAuditoria[]): void {
  const conteudoJson = JSON.stringify(logs, null, 2);
  const blob = new Blob([conteudoJson], {
    type: "application/json;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute(
    "download",
    `sgdi-logs-auditoria-${new Date().toISOString().slice(0, 10)}.json`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
