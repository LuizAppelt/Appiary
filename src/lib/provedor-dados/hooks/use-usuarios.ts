/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQuery } from "@tanstack/react-query";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { db, firebaseConfigurado } from "@/integracoes/firebase/cliente";
import {
  COLECOES_FIRESTORE,
  normalizarIso,
  type UsuarioDoc,
} from "@/integracoes/firebase/tipos";
import { useAuth } from "@/lib/autenticacao/provedor-autenticacao";
import type { TeamMember } from "../tipos";

function mapearParaMembroEquipe(id: string, m: UsuarioDoc): TeamMember {
  const criadoEm = m.criado_em ? normalizarIso(m.criado_em) : undefined;
  return {
    id: String(id),
    id_usuario: m.id_usuario ?? undefined,
    id_usuario_membro: m.id_usuario ?? null,
    nome_completo: m.nome_completo ?? "Usuário",
    iniciais: m.iniciais ?? "U",
    email: m.email ?? "",
    funcao: (m.funcao ?? "member") as any,
    status: (m.status ?? "active") as any,
    url_avatar: m.url_avatar ?? null,
    convidado_em: m.convidado_em ?? null,
    criado_em: criadoEm,
    // Aliases de compatibilidade
    full_name: m.nome_completo ?? "Usuário",
    initials: m.iniciais ?? "U",
    role: (m.funcao ?? "member") as any,
    avatar_url: m.url_avatar ?? null,
    invited_at: m.convidado_em ?? null,
    created_at: criadoEm,
    user_id: m.id_usuario ?? undefined,
    member_user_id: m.id_usuario ?? null,
  };
}

export function criarModuloUsuarios() {
  return {
    useTeamMembers: () => {
      const { user } = useAuth();
      const { data, isLoading } = useQuery({
        queryKey: ["team_members", user?.uid],
        queryFn: async () => {
          if (!user?.uid || !firebaseConfigurado || !db) return [];

          let docs: Array<{ id: string; data: UsuarioDoc }> = [];
          try {
            const snap = await getDocs(
              query(
                collection(db, COLECOES_FIRESTORE.USUARIOS),
                where("id_usuario", "==", user.uid)
              )
            );
            docs = snap.docs.map((d) => ({
              id: d.id,
              data: d.data() as UsuarioDoc,
            }));
          } catch {
            /* fallback para leitura direta do próprio documento usuarios/{uid} */
          }

          if (docs.length === 0) {
            try {
              const selfSnap = await getDoc(
                doc(db, COLECOES_FIRESTORE.USUARIOS, user.uid)
              );
              if (selfSnap.exists()) {
                docs = [{ id: selfSnap.id, data: selfSnap.data() as UsuarioDoc }];
              }
            } catch {
              return [];
            }
          }

          return docs
            .filter((entry) => entry.data.status !== "removed")
            .map((entry) => mapearParaMembroEquipe(entry.id, entry.data))
            .sort((a, b) => {
              const cmpFuncao = String(b.funcao ?? "").localeCompare(
                String(a.funcao ?? "")
              );
              if (cmpFuncao !== 0) return cmpFuncao;
              return a.nome_completo.localeCompare(b.nome_completo);
            });
        },
        enabled: !!user?.uid && firebaseConfigurado && !!db,
        refetchOnWindowFocus: true,
      });
      return { data: data ?? [], isLoading };
    },
  };
}
