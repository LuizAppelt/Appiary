import type { DocumentData, Query } from 'firebase-admin/firestore';
import { obterFirestoreAdmin } from './firebase.servico.js';
import type { Usuario, CriarUsuarioDTO } from '../tipos/index.js';

const fallbackUsuarios: Usuario[] = [
  {
    id: 31,
    id_usuario: 'e5a9b1ec-8764-432b-8c3a-e86d2703fc21',
    nome_completo: 'APPELT',
    iniciais: 'AP',
    email: 'appelt.dev@gmail.com',
    funcao: 'Membro',
    status: 'active',
    url_avatar: null,
    criado_em: '2026-10-06T22:53:28.885Z',
  },
  {
    id: 32,
    id_usuario: '758fb491-cb3b-47d8-8f9d-fe06df2abef3',
    nome_completo: 'Augusto Wolfart Altmayer',
    iniciais: 'AU',
    email: '1138100@atitus.edu.br',
    funcao: 'Membro',
    status: 'active',
    url_avatar: null,
    criado_em: '2026-10-06T22:53:54.239Z',
  },
  {
    id: 1,
    id_usuario: 'a7dff8fc-60f0-4a86-82b9-1c6092f25415',
    nome_completo: 'ENIO NETO',
    iniciais: 'EN',
    email: 'enio.neto@empresa.com',
    funcao: 'Administrador',
    status: 'active',
    url_avatar: null,
    criado_em: '2026-09-20T12:00:00.000Z',
  },
  {
    id: 15,
    id_usuario: 'b8eef2ab-92c1-41d3-9f12-0e81c72f1092',
    nome_completo: 'Ricardo Drews',
    iniciais: 'RD',
    email: 'ricardo.drews@empresa.com',
    funcao: 'Membro',
    status: 'active',
    url_avatar: null,
    criado_em: '2026-09-22T15:20:00.000Z',
  },
];

let proximoIdUsuario = 50;

function normalizarIso(valor: unknown): string {
  if (typeof valor === 'string' && valor.length > 0) {
    return valor;
  }
  if (valor && typeof valor === 'object' && 'toDate' in valor && typeof (valor as { toDate: () => Date }).toDate === 'function') {
    return (valor as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function mapearUsuarioFirestore(id: string, data: DocumentData): Usuario {
  return {
    id,
    id_usuario: typeof data.id_usuario === 'string' ? data.id_usuario : null,
    nome_completo: String(data.nome_completo ?? ''),
    iniciais: String(data.iniciais ?? ''),
    email: String(data.email ?? ''),
    funcao: String(data.funcao ?? 'Membro'),
    status: String(data.status ?? 'active'),
    url_avatar: typeof data.url_avatar === 'string' ? data.url_avatar : null,
    criado_em: normalizarIso(data.criado_em),
  };
}

export interface FiltrosUsuarios {
  status?: string;
  funcao?: string;
  busca?: string;
}

export const usuariosServico = {
  async listarUsuarios(filtros: FiltrosUsuarios = {}): Promise<Usuario[]> {
    const db = obterFirestoreAdmin();

    if (db) {
      try {
        let query: Query<DocumentData> = db.collection('usuarios');

        if (filtros.status) {
          query = query.where('status', '==', filtros.status);
        }
        if (filtros.funcao) {
          query = query.where('funcao', '==', filtros.funcao);
        }

        query = query.orderBy('nome_completo', 'asc');

        const snapshot = await query.get();
        let resultado = snapshot.docs.map((doc) => mapearUsuarioFirestore(doc.id, doc.data()));

        if (filtros.busca) {
          const termo = filtros.busca.toLowerCase();
          resultado = resultado.filter(
            (u) => u.nome_completo.toLowerCase().includes(termo) || u.email.toLowerCase().includes(termo)
          );
        }

        return resultado;
      } catch {
        // Fallback
      }
    }

    let resultado = [...fallbackUsuarios];
    if (filtros.status) {
      resultado = resultado.filter((u) => u.status.toLowerCase() === filtros.status?.toLowerCase());
    }
    if (filtros.funcao) {
      resultado = resultado.filter((u) => u.funcao.toLowerCase() === filtros.funcao?.toLowerCase());
    }
    if (filtros.busca) {
      const termo = filtros.busca.toLowerCase();
      resultado = resultado.filter(
        (u) => u.nome_completo.toLowerCase().includes(termo) || u.email.toLowerCase().includes(termo)
      );
    }
    return resultado;
  },

  async obterUsuarioPorId(id: number | string): Promise<Usuario | null> {
    const db = obterFirestoreAdmin();

    if (db) {
      try {
        const idStr = String(id);
        const snap = await db.collection('usuarios').doc(idStr).get();
        if (snap.exists) {
          return mapearUsuarioFirestore(snap.id, snap.data()!);
        }

        const porUid = await db.collection('usuarios').where('id_usuario', '==', idStr).limit(1).get();
        if (!porUid.empty) {
          const doc = porUid.docs[0];
          return mapearUsuarioFirestore(doc.id, doc.data());
        }

        return null;
      } catch {
        // Fallback
      }
    }

    const usuario = fallbackUsuarios.find((u) => String(u.id) === String(id));
    return usuario || null;
  },

  async criarUsuario(dados: CriarUsuarioDTO): Promise<Usuario> {
    const db = obterFirestoreAdmin();
    const agora = new Date().toISOString();

    const gerarIniciais = (nome: string) => {
      const partes = nome.trim().split(/\s+/);
      if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
      return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
    };

    const novoUsuario: Usuario = {
      id: proximoIdUsuario++,
      id_usuario: null,
      nome_completo: dados.nome_completo,
      iniciais: dados.iniciais || gerarIniciais(dados.nome_completo),
      email: dados.email,
      funcao: dados.funcao || 'Membro',
      status: dados.status || 'active',
      url_avatar: dados.url_avatar || null,
      criado_em: agora,
    };

    if (db) {
      try {
        const payloadFirestore = {
          id_usuario: null,
          nome_completo: novoUsuario.nome_completo,
          iniciais: novoUsuario.iniciais,
          email: novoUsuario.email,
          funcao: novoUsuario.funcao,
          status: novoUsuario.status,
          tema: 'dark',
          url_avatar: novoUsuario.url_avatar ?? null,
          convidado_em: null,
          criado_em: agora,
          atualizado_em: agora,
        };

        const docRef = await db.collection('usuarios').add(payloadFirestore);
        return mapearUsuarioFirestore(docRef.id, payloadFirestore);
      } catch {
        // Fallback
      }
    }

    fallbackUsuarios.push(novoUsuario);
    return novoUsuario;
  },
};
