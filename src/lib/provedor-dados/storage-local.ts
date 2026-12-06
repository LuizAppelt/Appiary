import type { Checklist, Complexity, TaskTimeTracker } from "./tipos";

const SGDI_CHECKLISTS_KEY = "sgdi-card-checklists-v1";

export function carregarChecklistsLocais(): Record<string, Checklist[]> {
  try {
    const raw = localStorage.getItem(SGDI_CHECKLISTS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* fallback para objeto vazio em caso de erro no storage */
  }
  return {};
}

export function salvarChecklistsLocais(map: Record<string, Checklist[]>): void {
  try {
    localStorage.setItem(SGDI_CHECKLISTS_KEY, JSON.stringify(map));
  } catch {
    /* erro silencioso no storage */
  }
}

export interface MetadadosCartaoLocal {
  complexity?: Complexity;
  time_tracker?: TaskTimeTracker;
  assignee_ids?: string[];
}

/**
 * @deprecated Mantido apenas como stub vazio para compatibilidade de imports legados.
 * A fonte de verdade de cronômetro e complexidade agora é Cloud Firestore (`registros_tempo` e `cartoes`).
 */
export const DEFAULT_DEMO_METADATA: Record<string, MetadadosCartaoLocal> = {};

/**
 * @deprecated Não usar como fonte de verdade. Cronômetro e complexidade residem no Cloud Firestore.
 */
export function carregarMetadadosLocais(): Record<string, MetadadosCartaoLocal> {
  return {};
}

/**
 * @deprecated Não usar como fonte de verdade. Cronômetro e complexidade residem no Cloud Firestore.
 */
export function salvarMetadadosLocais(_map: Record<string, MetadadosCartaoLocal>): void {
  /* no-op: persistência migrada para Firestore `registros_tempo` e `cartoes` */
}
