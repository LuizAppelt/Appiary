/**
 * Persistência atômica do Planejamento de Projeto com IA no Cloud Firestore.
 *
 * Grava em `writeBatch(db)`:
 * - `cartoes` com `origem: 'ia'`, `id_projeto`, `prioridade`, `complexidade`,
 *   `horas_estimadas`, `data_vencimento`, `coluna`, `posicao`
 * - `checklists` (posição 0..4 conforme `firestore.rules`)
 * - `itens_checklist` (com `id_usuario`, `id_cartao`, `id_checklist`)
 * - atualização opcional de `projetos.horas_estimadas`
 * - trilha em `logs_auditoria` (`entidade: 'IA'`, `acao: 'IA_PLANEJAMENTO'`)
 */

import {
  collection,
  doc,
  writeBatch,
  type DocumentReference,
  type Firestore,
} from 'firebase/firestore';
import { obterFirestoreObrigatorio } from '@/integracoes/firebase/cliente';
import {
  COLECOES_FIRESTORE,
  type CartaoDoc,
  type ChecklistDoc,
  type ColunaConfigProjeto,
  type ItemChecklistDoc,
  type LogAuditoriaDoc,
} from '@/integracoes/firebase/tipos';
import { sanitizarObjetoFirestore } from '@/lib/provedor-dados/auxiliares';
import type {
  ComplexidadeTarefaIa,
  FasePlanejadaIa,
  PrioridadeTarefaIa,
  SaidaPlanejarProjeto,
} from './tipos-ia';

export interface UsuarioAplicacaoPlanejamento {
  uid: string;
  nome?: string | null;
  email?: string | null;
}

export interface EntradaAplicarPlanejamentoIa {
  idProjeto: string;
  tituloProjeto: string;
  fases: FasePlanejadaIa[];
  colunasProjeto?: ColunaConfigProjeto[];
  posicaoInicialPorColuna?: Record<string, number>;
  atualizarHorasProjeto?: boolean;
  horasExistentesProjeto?: number;
  usuario: UsuarioAplicacaoPlanejamento;
  resumoExecutivo?: string;
  modeloIa?: string;
  tokensTotal?: number;
  firestore?: Firestore;
}

export interface ResultadoAplicarPlanejamentoIa {
  cartoesCriados: number;
  checklistsCriados: number;
  itensCriados: number;
  horasTotaisAplicadas: number;
  idsCartoes: string[];
  idLogAuditoria: string;
}

const PRIORIDADES_VALIDAS = new Set<PrioridadeTarefaIa>([
  'low',
  'medium',
  'high',
]);
const COMPLEXIDADES_VALIDAS = new Set<ComplexidadeTarefaIa>([
  'low',
  'medium',
  'high',
  'very-high',
]);

const REGEX_DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const REGEX_EMAIL = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const REGEX_COLUNA = /^[a-zA-Z0-9_-]{1,64}$/;

function normalizarColuna(
  colunaSugerida: string | undefined,
  colunasValidas: Set<string>,
  colunaPadrao: string
): string {
  const candidata = String(colunaSugerida ?? '').trim();
  if (candidata && colunasValidas.has(candidata) && REGEX_COLUNA.test(candidata)) {
    return candidata;
  }
  return REGEX_COLUNA.test(colunaPadrao) ? colunaPadrao : 'todo';
}

function normalizarDataVencimento(valor: string | null | undefined): string | null {
  if (!valor) return null;
  const limpa = String(valor).trim();
  if (REGEX_DATA_ISO.test(limpa)) return limpa;
  const iso10 = limpa.slice(0, 10);
  return REGEX_DATA_ISO.test(iso10) ? iso10 : null;
}

function normalizarEmailAuditoria(email: string | null | undefined): string | null {
  if (!email) return null;
  const limpo = email.trim();
  if (limpo.length < 3 || limpo.length > 254) return null;
  return REGEX_EMAIL.test(limpo) ? limpo : null;
}

function normalizarNumeroHoras(valor: unknown): number {
  const num = Number(valor);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(100_000, Math.round(num * 100) / 100);
}

/**
 * Recalcula deterministicamente o total de horas de um plano editado.
 */
export function calcularHorasTotaisPlano(
  fases: readonly FasePlanejadaIa[]
): number {
  let soma = 0;
  for (const fase of fases) {
    for (const tarefa of fase.tarefas) {
      soma += normalizarNumeroHoras(tarefa.horas_estimadas);
    }
  }
  return Math.round(soma * 100) / 100;
}

/**
 * Conta o total de tarefas em um plano.
 */
export function contarTarefasPlano(
  plano: Pick<SaidaPlanejarProjeto, 'fases'> | null | undefined
): number {
  if (!plano) return 0;
  return plano.fases.reduce((acc, f) => acc + f.tarefas.length, 0);
}

type OperacaoLote =
  | { tipo: 'set'; ref: DocumentReference; data: Record<string, unknown> }
  | { tipo: 'update'; ref: DocumentReference; data: Record<string, unknown> };

/**
 * Persiste atomicamente tarefas, checklists, itens de checklist, horas estimadas do projeto
 * e log de auditoria no Cloud Firestore respeitando 100% de `firestore.rules`.
 */
export async function aplicarPlanejamentoIa(
  entrada: EntradaAplicarPlanejamentoIa
): Promise<ResultadoAplicarPlanejamentoIa> {
  const firestore = entrada.firestore ?? obterFirestoreObrigatorio();
  const uid = String(entrada.usuario.uid ?? '').trim();
  const idProjeto = String(entrada.idProjeto ?? '').trim().slice(0, 128);

  if (!uid) {
    throw new Error('Usuário não autenticado para aplicar o planejamento.');
  }
  if (!idProjeto) {
    throw new Error('Projeto inválido para aplicar o planejamento.');
  }

  const colunasValidas = new Set<string>(
    (entrada.colunasProjeto ?? []).map((c) => c.id).filter(Boolean)
  );
  const colunaPadrao =
    entrada.colunasProjeto && entrada.colunasProjeto.length > 0
      ? entrada.colunasProjeto[0].id
      : 'todo';
  if (colunasValidas.size === 0) {
    colunasValidas.add(colunaPadrao);
  }

  const posicoesPorColuna: Record<string, number> = {
    ...(entrada.posicaoInicialPorColuna ?? {}),
  };

  const nowIso = new Date().toISOString();
  const operacoes: OperacaoLote[] = [];
  const idsCartoes: string[] = [];

  let cartoesCriados = 0;
  let checklistsCriados = 0;
  let itensCriados = 0;
  let horasTotaisAplicadas = 0;

  for (const fase of entrada.fases) {
    const nomeFase = String(fase.nome ?? '').trim();

    for (const tarefa of fase.tarefas) {
      const tituloLimpo = String(tarefa.titulo ?? '').trim().slice(0, 200);
      if (!tituloLimpo) continue;

      const colunaDestino = normalizarColuna(
        tarefa.coluna_inicial,
        colunasValidas,
        colunaPadrao
      );
      const posAtual = Math.max(
        0,
        Math.min(100_000, Math.floor(posicoesPorColuna[colunaDestino] ?? 0))
      );
      posicoesPorColuna[colunaDestino] = posAtual + 1;

      const prioridade: PrioridadeTarefaIa = PRIORIDADES_VALIDAS.has(
        tarefa.prioridade
      )
        ? tarefa.prioridade
        : 'medium';
      const complexidade: ComplexidadeTarefaIa = COMPLEXIDADES_VALIDAS.has(
        tarefa.complexidade
      )
        ? tarefa.complexidade
        : 'medium';
      const horasTarefa = normalizarNumeroHoras(tarefa.horas_estimadas);
      horasTotaisAplicadas += horasTarefa;

      const descricaoBase = String(tarefa.descricao ?? '').trim();
      const descricaoComFase = nomeFase
        ? `[Fase ${fase.ordem}: ${nomeFase}]\n${descricaoBase}`.trim()
        : descricaoBase;

      const cartaoRef = doc(collection(firestore, COLECOES_FIRESTORE.CARTOES));
      const cartaoPayload: Omit<CartaoDoc, 'id'> = {
        id_usuario: uid,
        id_projeto: idProjeto,
        titulo: tituloLimpo,
        descricao: descricaoComFase.slice(0, 10_000),
        coluna: colunaDestino,
        prioridade,
        complexidade,
        horas_estimadas: horasTarefa,
        fora_escopo: false,
        origem: 'ia',
        visivel_cliente: false,
        aprovacao_cliente: 'nao_requerida',
        data_vencimento: normalizarDataVencimento(tarefa.data_vencimento),
        posicao: posAtual,
        ids_responsaveis: [],
        cor: null,
        criado_em: nowIso,
        atualizado_em: nowIso,
      };

      operacoes.push({
        tipo: 'set',
        ref: cartaoRef,
        data: sanitizarObjetoFirestore(cartaoPayload),
      });
      idsCartoes.push(cartaoRef.id);
      cartoesCriados += 1;

      const subtarefasLimpas = Array.isArray(tarefa.subtarefas)
        ? tarefa.subtarefas
            .map((s) => String(s ?? '').trim().slice(0, 500))
            .filter((s) => s.length > 0)
            .slice(0, 100)
        : [];

      if (subtarefasLimpas.length > 0) {
        const tituloChecklist = (
          String(tarefa.checklist_titulo ?? '').trim() || 'Critérios de Entrega'
        ).slice(0, 200);

        const checklistRef = doc(
          collection(firestore, COLECOES_FIRESTORE.CHECKLISTS)
        );
        const checklistPayload: Omit<ChecklistDoc, 'id'> = {
          id_usuario: uid,
          id_cartao: cartaoRef.id,
          titulo: tituloChecklist,
          prioridade,
          posicao: 0, // 0..4 em firestore.rules
          criado_em: nowIso,
          atualizado_em: nowIso,
        };

        operacoes.push({
          tipo: 'set',
          ref: checklistRef,
          data: sanitizarObjetoFirestore(checklistPayload),
        });
        checklistsCriados += 1;

        for (let idx = 0; idx < subtarefasLimpas.length; idx++) {
          const itemRef = doc(
            collection(firestore, COLECOES_FIRESTORE.ITENS_CHECKLIST)
          );
          const itemPayload: Omit<ItemChecklistDoc, 'id'> = {
            id_usuario: uid,
            id_cartao: cartaoRef.id,
            id_checklist: checklistRef.id,
            titulo: subtarefasLimpas[idx],
            esta_concluido: false,
            posicao: idx,
            criado_em: nowIso,
            atualizado_em: nowIso,
          };

          operacoes.push({
            tipo: 'set',
            ref: itemRef,
            data: sanitizarObjetoFirestore(itemPayload),
          });
          itensCriados += 1;
        }
      }
    }
  }

  if (cartoesCriados === 0) {
    throw new Error('Adicione ao menos uma tarefa válida antes de aplicar.');
  }

  horasTotaisAplicadas = Math.round(horasTotaisAplicadas * 100) / 100;

  if (entrada.atualizarHorasProjeto) {
    const horasProjetoAtualizadas = Math.min(
      100_000,
      Math.round(
        (Math.max(0, Number(entrada.horasExistentesProjeto ?? 0)) +
          horasTotaisAplicadas) *
          100
      ) / 100
    );
    const projetoRef = doc(firestore, COLECOES_FIRESTORE.PROJETOS, idProjeto);
    operacoes.push({
      tipo: 'update',
      ref: projetoRef,
      data: {
        horas_estimadas: horasProjetoAtualizadas,
        atualizado_em: nowIso,
      },
    });
  }

  const tituloProjetoLimpo = (
    String(entrada.tituloProjeto ?? '').trim() || 'Projeto'
  ).slice(0, 300);
  const nomeUsuario = (
    String(entrada.usuario.nome ?? '').trim() ||
    (entrada.usuario.email ? entrada.usuario.email.split('@')[0] : '') ||
    'Usuário'
  ).slice(0, 120);

  const logRef = doc(collection(firestore, COLECOES_FIRESTORE.LOGS_AUDITORIA));
  const metadadosLog: Record<string, unknown> = {
    id_projeto: idProjeto,
    cartoes_criados: cartoesCriados,
    checklists_criados: checklistsCriados,
    itens_criados: itensCriados,
    horas_totais_aplicadas: horasTotaisAplicadas,
    fases_qtd: entrada.fases.length,
    atualizou_horas_projeto: Boolean(entrada.atualizarHorasProjeto),
  };
  if (entrada.modeloIa) {
    metadadosLog.modelo_ia = entrada.modeloIa;
  }
  if (typeof entrada.tokensTotal === 'number') {
    metadadosLog.tokens_total = entrada.tokensTotal;
  }

  const logPayload: Omit<LogAuditoriaDoc, 'id'> = {
    id_usuario: uid,
    usuario_nome: nomeUsuario,
    usuario_email: normalizarEmailAuditoria(entrada.usuario.email),
    acao: 'IA_PLANEJAMENTO',
    entidade: 'IA',
    entidade_id: idProjeto,
    entidade_titulo: tituloProjetoLimpo,
    detalhes: `Planejamento com IA aplicado ao projeto '${tituloProjetoLimpo}': ${cartoesCriados} tarefa(s), ${checklistsCriados} checklist(s), ${itensCriados} subitem(ns) (${horasTotaisAplicadas}h estimadas).`.slice(
      0,
      2000
    ),
    metadados: metadadosLog,
    criado_em: nowIso,
  };

  operacoes.push({
    tipo: 'set',
    ref: logRef,
    data: sanitizarObjetoFirestore(logPayload),
  });

  // Commit atômico (chunks de até 450 ops para respeitar o teto de 500 ops/batch do Firestore)
  const TAMANHO_LOTE = 450;
  for (let i = 0; i < operacoes.length; i += TAMANHO_LOTE) {
    const batch = writeBatch(firestore);
    for (const op of operacoes.slice(i, i + TAMANHO_LOTE)) {
      if (op.tipo === 'set') {
        batch.set(op.ref, op.data);
      } else {
        batch.update(op.ref, op.data);
      }
    }
    await batch.commit();
  }

  return {
    cartoesCriados,
    checklistsCriados,
    itensCriados,
    horasTotaisAplicadas,
    idsCartoes,
    idLogAuditoria: logRef.id,
  };
}
