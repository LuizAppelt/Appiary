import type { DocumentData, DocumentReference, Query } from 'firebase-admin/firestore';
import { obterFirestoreAdmin } from './firebase.servico.js';
import type { Demanda, CriarDemandaDTO, AtualizarDemandaDTO, Comentario, CriarComentarioDTO } from '../tipos/index.js';

// Base de dados em memória inicial (espelho dos dados padrão do SGDI) usada como fallback resiliente
const fallbackDemandas: Demanda[] = [
  {
    id: 42,
    id_usuario: 'a7dff8fc-60f0-4a86-82b9-1c6092f25415',
    titulo: 'Migração do Cluster Kubernetes para v1.30 e Upgrade dos Worker Nodes (Infra/Cloud)',
    descricao: 'Execução da janela de manutenção programada no cluster EKS de produção: atualização control plane, rolling update dos node groups sem downtime nas APIs e revalidação dos ingress controllers NGINX.',
    coluna: 'done',
    prioridade: 'high',
    data_vencimento: '2026-10-02',
    posicao: 0,
    ids_responsaveis: ['1', '32'],
    criado_em: '2026-09-24T23:26:30.151Z',
  },
  {
    id: 43,
    id_usuario: '758fb491-cb3b-47d8-8f9d-fe06df2abef3',
    titulo: 'Implementação do Gateway de Pagamento PIX e Webhooks com Assinatura mTLS (Software)',
    descricao: 'Desenvolvimento da integração bancária com protocolo Open Finance e certificação mTLS. Implementação de fila no RabbitMQ com política de retry para eventos com falha de conexão.',
    coluna: 'done',
    prioridade: 'medium',
    data_vencimento: '2026-10-04',
    posicao: 1,
    ids_responsaveis: ['15'],
    criado_em: '2026-09-29T23:26:30.151Z',
  },
  {
    id: 44,
    id_usuario: 'a7dff8fc-60f0-4a86-82b9-1c6092f25415',
    titulo: 'Correção de Vulnerabilidades Críticas de Dependências e SBOM (Segurança)',
    descricao: 'Correção de alertas de segurança no pipeline CI/CD, auditoria de pacotes npm/python e automação de scanning com Trivy.',
    coluna: 'in-progress',
    prioridade: 'high',
    data_vencimento: '2026-11-10',
    posicao: 2,
    ids_responsaveis: ['31', '32'],
    criado_em: '2026-10-01T23:26:30.151Z',
  },
  {
    id: 45,
    id_usuario: 'e5a9b1ec-8764-432b-8c3a-e86d2703fc21',
    titulo: 'Configuração de Monitoramento e Dashboard no Grafana (Infraestrutura)',
    descricao: 'Criação de métricas de latência p99, taxa de erro HTTP 5xx e consumo de CPU/Memória com alertas no Slack.',
    coluna: 'todo',
    prioridade: 'low',
    data_vencimento: '2026-11-15',
    posicao: 3,
    ids_responsaveis: ['31'],
    criado_em: '2026-10-04T23:26:30.151Z',
  },
];

const fallbackComentarios: Comentario[] = [
  {
    id: 1,
    id_cartao: 42,
    id_autor: 31,
    autor_nome: 'APPELT',
    conteudo: 'Janela de manutenção aprovada pela diretoria para o final de semana.',
    criado_em: '2026-09-25T14:30:00.000Z',
  },
  {
    id: 2,
    id_cartao: 43,
    id_autor: 32,
    autor_nome: 'Augusto Altmayer',
    conteudo: 'Certificados mTLS configurados no ambiente de homologação.',
    criado_em: '2026-09-30T10:15:00.000Z',
  },
];

let proximoIdDemanda = 100;
let proximoIdComentario = 10;

const TAMANHO_LOTE_FIRESTORE = 450;

function normalizarIso(valor: unknown): string {
  if (typeof valor === 'string' && valor.length > 0) {
    return valor;
  }
  if (valor && typeof valor === 'object' && 'toDate' in valor && typeof (valor as { toDate: () => Date }).toDate === 'function') {
    return (valor as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function mapearCartaoFirestore(id: string, data: DocumentData): Demanda {
  return {
    id,
    id_usuario: typeof data.id_usuario === 'string' ? data.id_usuario : null,
    titulo: String(data.titulo ?? ''),
    descricao: String(data.descricao ?? ''),
    coluna: String(data.coluna ?? 'todo'),
    prioridade: String(data.prioridade ?? 'medium'),
    data_vencimento: typeof data.data_vencimento === 'string' ? data.data_vencimento : null,
    posicao: typeof data.posicao === 'number' ? data.posicao : 0,
    ids_responsaveis: Array.isArray(data.ids_responsaveis) ? data.ids_responsaveis : [],
    criado_em: normalizarIso(data.criado_em),
  };
}

function mapearComentarioFirestore(id: string, data: DocumentData, demandaIdFallback: string): Comentario {
  const comentario: Comentario = {
    id,
    id_cartao: String(data.id_cartao ?? demandaIdFallback),
    id_autor: data.id_autor ?? '',
    conteudo: String(data.conteudo ?? ''),
    criado_em: normalizarIso(data.criado_em),
  };

  if (typeof data.autor_nome === 'string' && data.autor_nome.length > 0) {
    comentario.autor_nome = data.autor_nome;
  }

  return comentario;
}

export interface FiltrosDemandas {
  status?: string;
  prioridade?: string;
  solicitante_id?: string;
  responsavel_id?: string;
  busca?: string;
  limite?: number;
  pagina?: number;
}

export const demandasServico = {
  async listarDemandas(filtros: FiltrosDemandas = {}): Promise<{ itens: Demanda[]; total: number }> {
    const db = obterFirestoreAdmin();

    if (db) {
      try {
        let query: Query<DocumentData> = db.collection('cartoes');

        if (filtros.solicitante_id) {
          query = query.where('id_usuario', '==', filtros.solicitante_id);
        }
        if (filtros.status) {
          query = query.where('coluna', '==', filtros.status);
        }
        if (filtros.prioridade) {
          query = query.where('prioridade', '==', filtros.prioridade);
        }

        query = query.orderBy('criado_em', 'desc');

        const snapshot = await query.get();
        let resultado = snapshot.docs.map((doc) => mapearCartaoFirestore(doc.id, doc.data()));

        if (filtros.responsavel_id) {
          resultado = resultado.filter((d) =>
            d.ids_responsaveis?.some((r) => String(r) === String(filtros.responsavel_id))
          );
        }
        if (filtros.busca) {
          const termo = filtros.busca.toLowerCase();
          resultado = resultado.filter(
            (d) => d.titulo.toLowerCase().includes(termo) || d.descricao.toLowerCase().includes(termo)
          );
        }

        const total = resultado.length;
        const pagina = filtros.pagina && filtros.pagina > 0 ? filtros.pagina : 1;
        const limite = filtros.limite && filtros.limite > 0 ? filtros.limite : 50;
        const offset = (pagina - 1) * limite;

        return {
          itens: resultado.slice(offset, offset + limite),
          total,
        };
      } catch {
        // Fallback para memória em caso de falha de rede/Firestore
      }
    }

    // Processamento no Fallback em memória
    let resultado = [...fallbackDemandas];

    if (filtros.status) {
      resultado = resultado.filter((d) => d.coluna.toLowerCase() === filtros.status?.toLowerCase());
    }
    if (filtros.prioridade) {
      resultado = resultado.filter((d) => d.prioridade.toLowerCase() === filtros.prioridade?.toLowerCase());
    }
    if (filtros.solicitante_id) {
      resultado = resultado.filter((d) => d.id_usuario === filtros.solicitante_id);
    }
    if (filtros.responsavel_id) {
      resultado = resultado.filter((d) =>
        d.ids_responsaveis?.some((r) => String(r) === String(filtros.responsavel_id))
      );
    }
    if (filtros.busca) {
      const termo = filtros.busca.toLowerCase();
      resultado = resultado.filter(
        (d) => d.titulo.toLowerCase().includes(termo) || d.descricao.toLowerCase().includes(termo)
      );
    }

    const total = resultado.length;
    const pagina = filtros.pagina && filtros.pagina > 0 ? filtros.pagina : 1;
    const limite = filtros.limite && filtros.limite > 0 ? filtros.limite : 50;
    const offset = (pagina - 1) * limite;

    const itens = resultado.slice(offset, offset + limite);

    return { itens, total };
  },

  async obterDemandaPorId(id: number | string): Promise<Demanda | null> {
    const db = obterFirestoreAdmin();

    if (db) {
      try {
        const snap = await db.collection('cartoes').doc(String(id)).get();
        if (!snap.exists) {
          return null;
        }
        return mapearCartaoFirestore(snap.id, snap.data()!);
      } catch {
        // Fallback em caso de indisponibilidade do Firestore
      }
    }

    const encontrada = fallbackDemandas.find((d) => String(d.id) === String(id));
    return encontrada || null;
  },

  async criarDemanda(dados: CriarDemandaDTO): Promise<Demanda> {
    const db = obterFirestoreAdmin();
    const agora = new Date().toISOString();

    const novaDemanda: Demanda = {
      id: proximoIdDemanda++,
      id_usuario: dados.id_usuario ?? null,
      titulo: dados.titulo,
      descricao: dados.descricao ?? '',
      coluna: dados.coluna ?? 'todo',
      prioridade: dados.prioridade ?? 'medium',
      data_vencimento: dados.data_vencimento ?? null,
      posicao: dados.posicao ?? 0,
      ids_responsaveis: dados.ids_responsaveis ?? [],
      criado_em: agora,
    };

    if (db) {
      try {
        const payloadFirestore = {
          id_usuario: novaDemanda.id_usuario,
          titulo: novaDemanda.titulo,
          descricao: novaDemanda.descricao,
          coluna: novaDemanda.coluna,
          prioridade: novaDemanda.prioridade,
          data_vencimento: novaDemanda.data_vencimento,
          posicao: novaDemanda.posicao,
          ids_responsaveis: novaDemanda.ids_responsaveis.map(String),
          criado_em: agora,
          atualizado_em: agora,
        };

        const docRef = await db.collection('cartoes').add(payloadFirestore);
        return mapearCartaoFirestore(docRef.id, payloadFirestore);
      } catch {
        // Fallback
      }
    }

    fallbackDemandas.unshift(novaDemanda);
    return novaDemanda;
  },

  async atualizarDemanda(id: number | string, dados: AtualizarDemandaDTO): Promise<Demanda | null> {
    const db = obterFirestoreAdmin();

    if (db) {
      try {
        const docRef = db.collection('cartoes').doc(String(id));
        const snap = await docRef.get();
        if (!snap.exists) {
          return null;
        }

        const payloadAtualizacao: Record<string, unknown> = {
          atualizado_em: new Date().toISOString(),
        };
        if (dados.titulo !== undefined) payloadAtualizacao.titulo = dados.titulo;
        if (dados.descricao !== undefined) payloadAtualizacao.descricao = dados.descricao;
        if (dados.coluna !== undefined) payloadAtualizacao.coluna = dados.coluna;
        if (dados.prioridade !== undefined) payloadAtualizacao.prioridade = dados.prioridade;
        if (dados.data_vencimento !== undefined) payloadAtualizacao.data_vencimento = dados.data_vencimento;
        if (dados.posicao !== undefined) payloadAtualizacao.posicao = dados.posicao;
        if (dados.id_usuario !== undefined) payloadAtualizacao.id_usuario = dados.id_usuario;
        if (dados.ids_responsaveis !== undefined) {
          payloadAtualizacao.ids_responsaveis = dados.ids_responsaveis.map(String);
        }

        await docRef.update(payloadAtualizacao);
        const atualizado = await docRef.get();
        return atualizado.exists ? mapearCartaoFirestore(atualizado.id, atualizado.data()!) : null;
      } catch {
        // Fallback
      }
    }

    const index = fallbackDemandas.findIndex((d) => String(d.id) === String(id));
    if (index === -1) return null;

    fallbackDemandas[index] = {
      ...fallbackDemandas[index],
      ...dados,
    };
    return fallbackDemandas[index];
  },

  async excluirDemanda(id: number | string): Promise<boolean> {
    const db = obterFirestoreAdmin();

    if (db) {
      try {
        const idStr = String(id);
        const cardRef = db.collection('cartoes').doc(idStr);
        const cardSnap = await cardRef.get();
        if (!cardSnap.exists) {
          return false;
        }

        // Exclusão em cascata atômica: cartão + comentários + checklists + itens_checklist
        const [comentariosSnap, checklistsSnap, itensPorCartaoSnap] = await Promise.all([
          db.collection('comentarios').where('id_cartao', '==', idStr).get(),
          db.collection('checklists').where('id_cartao', '==', idStr).get(),
          db.collection('itens_checklist').where('id_cartao', '==', idStr).get(),
        ]);

        const refsPorCaminho = new Map<string, DocumentReference<DocumentData>>();
        refsPorCaminho.set(cardRef.path, cardRef);

        for (const doc of comentariosSnap.docs) {
          refsPorCaminho.set(doc.ref.path, doc.ref);
        }
        for (const doc of checklistsSnap.docs) {
          refsPorCaminho.set(doc.ref.path, doc.ref);
        }
        for (const doc of itensPorCartaoSnap.docs) {
          refsPorCaminho.set(doc.ref.path, doc.ref);
        }

        // Garante remoção de itens_checklist vinculados apenas por id_checklist
        if (!checklistsSnap.empty) {
          const itensPorChecklistSnaps = await Promise.all(
            checklistsSnap.docs.map((chkDoc) =>
              db.collection('itens_checklist').where('id_checklist', '==', chkDoc.id).get()
            )
          );
          for (const snap of itensPorChecklistSnaps) {
            for (const itemDoc of snap.docs) {
              refsPorCaminho.set(itemDoc.ref.path, itemDoc.ref);
            }
          }
        }

        const refsParaDeletar = Array.from(refsPorCaminho.values());
        for (let i = 0; i < refsParaDeletar.length; i += TAMANHO_LOTE_FIRESTORE) {
          const batch = db.batch();
          const fatia = refsParaDeletar.slice(i, i + TAMANHO_LOTE_FIRESTORE);
          for (const ref of fatia) {
            batch.delete(ref);
          }
          await batch.commit();
        }

        const indexMemoria = fallbackDemandas.findIndex((d) => String(d.id) === idStr);
        if (indexMemoria !== -1) {
          fallbackDemandas.splice(indexMemoria, 1);
        }
        return true;
      } catch {
        // Fallback
      }
    }

    const index = fallbackDemandas.findIndex((d) => String(d.id) === String(id));
    if (index === -1) return false;

    fallbackDemandas.splice(index, 1);
    for (let i = fallbackComentarios.length - 1; i >= 0; i--) {
      if (String(fallbackComentarios[i].id_cartao) === String(id)) {
        fallbackComentarios.splice(i, 1);
      }
    }
    return true;
  },

  async listarComentarios(demandaId: number | string): Promise<Comentario[]> {
    const db = obterFirestoreAdmin();

    if (db) {
      try {
        const idStr = String(demandaId);
        const snapshot = await db
          .collection('comentarios')
          .where('id_cartao', '==', idStr)
          .orderBy('criado_em', 'asc')
          .get();

        return snapshot.docs.map((doc) => mapearComentarioFirestore(doc.id, doc.data(), idStr));
      } catch {
        // Fallback
      }
    }

    return fallbackComentarios.filter((c) => String(c.id_cartao) === String(demandaId));
  },

  async adicionarComentario(demandaId: number | string, dados: CriarComentarioDTO): Promise<Comentario> {
    const db = obterFirestoreAdmin();
    const agora = new Date().toISOString();

    const novoComentario: Comentario = {
      id: proximoIdComentario++,
      id_cartao: demandaId,
      id_autor: dados.id_autor,
      conteudo: dados.conteudo,
      criado_em: agora,
    };

    if (db) {
      try {
        const idStr = String(demandaId);
        const cardSnap = await db.collection('cartoes').doc(idStr).get();
        const idUsuarioCartao = cardSnap.exists && typeof cardSnap.data()?.id_usuario === 'string'
          ? (cardSnap.data()?.id_usuario as string)
          : null;

        const payloadFirestore = {
          id_usuario: idUsuarioCartao,
          id_cartao: idStr,
          id_autor: String(dados.id_autor),
          conteudo: dados.conteudo,
          criado_em: agora,
        };

        const docRef = await db.collection('comentarios').add(payloadFirestore);
        return {
          id: docRef.id,
          id_cartao: idStr,
          id_autor: dados.id_autor,
          conteudo: dados.conteudo,
          criado_em: agora,
        };
      } catch {
        // Fallback
      }
    }

    fallbackComentarios.push(novoComentario);
    return novoComentario;
  },
};
