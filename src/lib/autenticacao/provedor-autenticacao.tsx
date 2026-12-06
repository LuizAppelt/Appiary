import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  onAuthStateChanged,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, firebaseConfigurado } from '@/integracoes/firebase/cliente';
import { COLECOES_FIRESTORE, type UsuarioDoc } from '@/integracoes/firebase/tipos';

export interface SessaoFirebase {
  uid: string;
  email: string | null;
  usuario: User;
  user: User;
}

export interface ContextoAutenticacao {
  usuario: User | null;
  sessao: SessaoFirebase | null;
  carregando: boolean;
  desconectar: () => Promise<void>;
  obterIdToken: (forcarAtualizacao?: boolean) => Promise<string | null>;
  firebaseConfigurado: boolean;
  // Aliases de compatibilidade
  user: User | null;
  session: SessaoFirebase | null;
  loading: boolean;
  signOut: () => Promise<void>;
  getIdToken: (forcarAtualizacao?: boolean) => Promise<string | null>;
}

const ContextoAuth = createContext<ContextoAutenticacao | null>(null);

export function normalizarUrlAvatar(url: string | null | undefined): string | null {
  if (typeof url !== 'string') return null;
  const limpa = url.trim();
  if (limpa.length < 8 || limpa.length > 2048) return null;
  if (!/^https?:\/\//i.test(limpa)) return null;
  return limpa;
}

export function obterNomeExibicaoFirebase(
  u: User | null | undefined,
  nomeOverride?: string
): string {
  const nome =
    nomeOverride?.trim() ||
    u?.displayName?.trim() ||
    u?.email?.split('@')[0]?.trim() ||
    'Usuário';
  return nome;
}

export async function sincronizarPerfilUsuarioFirestore(
  u: User,
  nomeOverride?: string
): Promise<void> {
  if (!db || !u.uid) return;

  const emailNormalizado = (u.email ?? '').trim().toLowerCase();
  const nomeCompleto = obterNomeExibicaoFirebase(u, nomeOverride);
  const iniciais = nomeCompleto.slice(0, 2).toUpperCase() || 'U';
  const avatar = normalizarUrlAvatar(u.photoURL);
  const agoraIso = new Date().toISOString();

  try {
    const refUsuario = doc(db, COLECOES_FIRESTORE.USUARIOS, u.uid);
    const snap = await getDoc(refUsuario);

    if (!snap.exists()) {
      const novoUsuario: UsuarioDoc = {
        id_usuario: u.uid,
        nome_completo: nomeCompleto,
        iniciais,
        email: emailNormalizado,
        funcao: 'Membro',
        status: 'active',
        tema: 'dark',
        url_avatar: avatar,
        convidado_em: null,
        criado_em: agoraIso,
        atualizado_em: agoraIso,
      };
      await setDoc(refUsuario, novoUsuario);
    } else {
      const dados = snap.data() as Partial<UsuarioDoc>;
      const patch: Record<string, unknown> = {};

      if (avatar && !dados.url_avatar) {
        patch.url_avatar = avatar;
      }
      if (nomeCompleto && !dados.nome_completo) {
        patch.nome_completo = nomeCompleto;
        patch.iniciais = iniciais;
      }
      if (emailNormalizado && !dados.email) {
        patch.email = emailNormalizado;
      }

      if (Object.keys(patch).length > 0) {
        patch.atualizado_em = agoraIso;
        await updateDoc(refUsuario, patch);
      }
    }
  } catch (err) {
    console.warn('Aviso ao sincronizar perfil do usuário no Firestore:', err);
  }
}

export function ProvedorAutenticacao({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<User | null>(null);
  const [sessao, setSessao] = useState<SessaoFirebase | null>(null);
  const [carregando, setCarregando] = useState(firebaseConfigurado && Boolean(auth));

  useEffect(() => {
    if (!firebaseConfigurado || !auth) {
      setUsuario(null);
      setSessao(null);
      setCarregando(false);
      return;
    }

    const cancelarInscricao = onAuthStateChanged(auth, (usuarioAtual) => {
      setUsuario(usuarioAtual);
      setSessao(
        usuarioAtual
          ? {
              uid: usuarioAtual.uid,
              email: usuarioAtual.email,
              usuario: usuarioAtual,
              user: usuarioAtual,
            }
          : null
      );
      setCarregando(false);

      if (usuarioAtual) {
        void sincronizarPerfilUsuarioFirestore(usuarioAtual);
      }
    });

    return () => cancelarInscricao();
  }, []);

  const desconectar = async () => {
    try {
      if (auth) {
        await firebaseSignOut(auth);
      }
    } finally {
      setUsuario(null);
      setSessao(null);
    }
  };

  const obterIdToken = async (forcarAtualizacao = false): Promise<string | null> => {
    const alvo = auth?.currentUser ?? usuario;
    if (!alvo) return null;
    try {
      return await alvo.getIdToken(forcarAtualizacao);
    } catch (err) {
      console.warn('Aviso ao obter Firebase ID Token:', err);
      return null;
    }
  };

  const valorContexto: ContextoAutenticacao = {
    usuario,
    sessao,
    carregando,
    desconectar,
    obterIdToken,
    firebaseConfigurado,
    user: usuario,
    session: sessao,
    loading: carregando,
    signOut: desconectar,
    getIdToken: obterIdToken,
  };

  return (
    <ContextoAuth.Provider value={valorContexto}>
      {children}
    </ContextoAuth.Provider>
  );
}

export const AuthProvider = ProvedorAutenticacao;

export function useAutenticacao() {
  const ctx = useContext(ContextoAuth);
  if (!ctx) throw new Error('useAutenticacao deve ser usado dentro de ProvedorAutenticacao');
  return ctx;
}

export const useAuth = useAutenticacao;
export const usarAutenticacao = useAutenticacao;
