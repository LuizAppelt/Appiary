/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  type DocumentReference,
} from "firebase/firestore";
import {
  auth,
  db,
  firebaseConfigurado,
  obterAuthObrigatorio,
  obterFirestoreObrigatorio,
} from "@/integracoes/firebase/cliente";
import {
  COLECOES_FIRESTORE,
  normalizarIso,
  type UsuarioDoc,
} from "@/integracoes/firebase/tipos";
import {
  normalizarUrlAvatar,
  obterNomeExibicaoFirebase,
  useAuth,
} from "@/lib/autenticacao/provedor-autenticacao";
import { toast } from "sonner";
import type {
  Profile,
  Theme,
  UpdateProfileInput,
  UpdatePasswordInput,
  Tema,
} from "../tipos";
import { excluirDocumentosEmLote } from "../auxiliares";
import { salvarChecklistsLocais, salvarMetadadosLocais } from "../storage-local";

function mapearUsuarioParaPerfil(id: string, data: Partial<UsuarioDoc>, uidFallback: string): Profile {
  const nome = data.nome_completo || "Usuário";
  const iniciais = data.iniciais || nome.slice(0, 2).toUpperCase() || "U";
  const tema = ((data.tema as Tema | undefined) ?? "system") as Tema;
  const criadoEm = data.criado_em ? normalizarIso(data.criado_em) : undefined;

  return {
    id: String(id),
    nome_completo: nome,
    iniciais,
    email: data.email ?? "",
    tema,
    url_avatar: data.url_avatar ?? null,
    cores_colunas: data.cores_colunas ?? null,
    criado_em: criadoEm,
    // Campos extras preservados para retrocompatibilidade
    ...(data.id_usuario ? { id_usuario: data.id_usuario } : { id_usuario: uidFallback }),
    ...(data.funcao ? { funcao: data.funcao, role: data.funcao } : {}),
    ...(data.status ? { status: data.status } : {}),
    full_name: nome,
    initials: iniciais,
    theme: tema,
    avatar_url: data.url_avatar ?? null,
    created_at: criadoEm,
  } as Profile;
}

export function criarModuloPerfil() {
  return {
    useCurrentUser: () => {
      const { user } = useAuth();
      const { data, isLoading } = useQuery({
        queryKey: ["profile", user?.uid],
        queryFn: async () => {
          if (!user || !firebaseConfigurado || !db) return null;

          const snap = await getDoc(doc(db, COLECOES_FIRESTORE.USUARIOS, user.uid));
          if (!snap.exists()) {
            const nomeFallback = obterNomeExibicaoFirebase(user);
            return mapearUsuarioParaPerfil(
              user.uid,
              {
                id_usuario: user.uid,
                nome_completo: nomeFallback,
                iniciais: nomeFallback.slice(0, 2).toUpperCase() || "U",
                email: user.email ?? "",
                tema: "dark",
                url_avatar: normalizarUrlAvatar(user.photoURL),
                funcao: "Membro",
                status: "active",
              },
              user.uid
            );
          }

          return mapearUsuarioParaPerfil(
            snap.id,
            snap.data() as UsuarioDoc,
            user.uid
          );
        },
        enabled: !!user && firebaseConfigurado && !!db,
      });
      return { data: data ?? null, isLoading };
    },

    useProfiles: () => {
      const { user } = useAuth();
      const { data, isLoading } = useQuery({
        queryKey: ["profiles", user?.uid],
        queryFn: async () => {
          if (!user || !firebaseConfigurado || !db) return [];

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
            /* fallback para leitura direta do próprio perfil */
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
            .map((entry) =>
              mapearUsuarioParaPerfil(entry.id, entry.data, user.uid)
            )
            .sort((a, b) => a.nome_completo.localeCompare(b.nome_completo));
        },
        enabled: !!user && firebaseConfigurado && !!db,
      });
      return { data: data ?? [], isLoading };
    },

    useUpdateProfile: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();
      const mutation = useMutation({
        mutationFn: async (fields: UpdateProfileInput) => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          const nome = (fields.nomeCompleto ?? fields.fullName ?? "").trim();
          const inic =
            (fields.iniciais ?? fields.initials ?? nome.slice(0, 2)).toUpperCase() || "U";
          const agoraIso = new Date().toISOString();

          const patch: Record<string, any> = {
            nome_completo: nome,
            iniciais: inic,
            atualizado_em: agoraIso,
          };
          if (fields.email) patch.email = fields.email.trim().toLowerCase();

          const refUsuario = doc(firestore, COLECOES_FIRESTORE.USUARIOS, user.uid);
          const snap = await getDoc(refUsuario);
          if (snap.exists()) {
            await updateDoc(refUsuario, patch);
          } else {
            await setDoc(refUsuario, {
              id_usuario: user.uid,
              nome_completo: nome || obterNomeExibicaoFirebase(user),
              iniciais: inic,
              email: fields.email?.trim().toLowerCase() || user.email || "",
              funcao: "Membro",
              status: "active",
              tema: "dark",
              url_avatar: normalizarUrlAvatar(user.photoURL),
              convidado_em: null,
              criado_em: agoraIso,
              atualizado_em: agoraIso,
            });
          }

          if (auth?.currentUser && nome) {
            try {
              await updateProfile(auth.currentUser, { displayName: nome });
            } catch (errProfile) {
              console.warn("Aviso ao atualizar displayName no Firebase Auth:", errProfile);
            }
          }

          return { id: user.uid, ...patch };
        },
        onMutate: async (fields) => {
          await queryClient.cancelQueries({ queryKey: ["profile", user?.uid] });
          const previous = queryClient.getQueryData<Profile>(["profile", user?.uid]);
          if (previous) {
            const nome = fields.nomeCompleto ?? fields.fullName ?? previous.nome_completo;
            const inic = fields.iniciais ?? fields.initials ?? previous.iniciais;
            queryClient.setQueryData<Profile>(["profile", user?.uid], {
              ...previous,
              nome_completo: nome,
              iniciais: inic,
              email: fields.email,
              full_name: nome,
              initials: inic,
            });
          }
          return { previous };
        },
        onError: (_err, _vars, context) => {
          if (context?.previous) {
            queryClient.setQueryData(["profile", user?.uid], context.previous);
          }
          toast.error("Falha ao atualizar perfil");
        },
        onSettled: () => {
          queryClient.invalidateQueries({ queryKey: ["profile", user?.uid] });
          queryClient.invalidateQueries({ queryKey: ["profiles"] });
          queryClient.invalidateQueries({ queryKey: ["team_members"] });
        },
      });
      return {
        mutate: (fields: UpdateProfileInput) => mutation.mutate(fields),
        isPending: mutation.isPending,
      };
    },

    useUpdatePassword: () => {
      const mutation = useMutation({
        mutationFn: async (fields: UpdatePasswordInput) => {
          const authInst = obterAuthObrigatorio();
          const currentUser = authInst.currentUser;
          if (!currentUser || !currentUser.email) {
            throw new Error("Usuário autenticado por e-mail não encontrado.");
          }

          const credencial = EmailAuthProvider.credential(
            currentUser.email,
            fields.currentPassword
          );
          await reauthenticateWithCredential(currentUser, credencial);
          await updatePassword(currentUser, fields.newPassword);
        },
        onSuccess: () => {
          toast.success("Senha atualizada com sucesso");
        },
        onError: (err: any) => {
          const codigo = err?.code ?? "";
          if (
            codigo === "auth/wrong-password" ||
            codigo === "auth/invalid-credential"
          ) {
            toast.error("Senha atual incorreta.");
          } else if (codigo === "auth/weak-password") {
            toast.error("A nova senha deve ter pelo menos 6 caracteres.");
          } else if (codigo === "auth/requires-recent-login") {
            toast.error("Faça login novamente antes de alterar sua senha.");
          } else {
            toast.error("Falha ao atualizar senha");
          }
        },
      });
      return {
        mutate: (fields: UpdatePasswordInput) => mutation.mutate(fields),
        isPending: mutation.isPending,
      };
    },

    useUpdateTheme: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();
      const mutation = useMutation({
        mutationFn: async (theme: Theme) => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          const agoraIso = new Date().toISOString();
          const refUsuario = doc(firestore, COLECOES_FIRESTORE.USUARIOS, user.uid);
          const snap = await getDoc(refUsuario);
          if (snap.exists()) {
            await updateDoc(refUsuario, { tema: theme, atualizado_em: agoraIso });
          } else {
            const nome = obterNomeExibicaoFirebase(user);
            await setDoc(refUsuario, {
              id_usuario: user.uid,
              nome_completo: nome,
              iniciais: nome.slice(0, 2).toUpperCase() || "U",
              email: user.email ?? "",
              funcao: "Membro",
              status: "active",
              tema: theme,
              url_avatar: normalizarUrlAvatar(user.photoURL),
              convidado_em: null,
              criado_em: agoraIso,
              atualizado_em: agoraIso,
            });
          }
          return { tema: theme };
        },
        onMutate: async (theme) => {
          await queryClient.cancelQueries({ queryKey: ["profile", user?.uid] });
          const previous = queryClient.getQueryData<Profile>(["profile", user?.uid]);
          if (previous) {
            queryClient.setQueryData<Profile>(["profile", user?.uid], {
              ...previous,
              tema: theme,
              theme,
            });
          }
          const root = document.documentElement;
          root.classList.remove("dark");
          if (
            theme === "dark" ||
            (theme === "system" &&
              window.matchMedia("(prefers-color-scheme: dark)").matches)
          ) {
            root.classList.add("dark");
          }
          localStorage.setItem("theme", theme);
          return { previous };
        },
        onError: (_err, _vars, context) => {
          if (context?.previous) {
            queryClient.setQueryData(["profile", user?.uid], context.previous);
            const prev = context.previous.tema ?? context.previous.theme ?? "system";
            const root = document.documentElement;
            root.classList.remove("dark");
            if (
              prev === "dark" ||
              (prev === "system" &&
                window.matchMedia("(prefers-color-scheme: dark)").matches)
            ) {
              root.classList.add("dark");
            }
            localStorage.setItem("theme", prev);
          }
          toast.error("Falha ao atualizar tema");
        },
        onSettled: () => {
          queryClient.invalidateQueries({ queryKey: ["profile", user?.uid] });
        },
      });
      return {
        mutate: (theme: Theme) => mutation.mutate(theme),
        isPending: mutation.isPending,
      };
    },

    useUpdateColumnColors: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();
      const mutation = useMutation({
        mutationFn: async (coresColunas: Record<string, string>) => {
          if (!user?.uid || !firebaseConfigurado || !db) return coresColunas;
          const agoraIso = new Date().toISOString();
          const refUsuario = doc(db, COLECOES_FIRESTORE.USUARIOS, user.uid);
          const snap = await getDoc(refUsuario);
          if (snap.exists()) {
            await updateDoc(refUsuario, {
              cores_colunas: coresColunas,
              atualizado_em: agoraIso,
            });
          } else {
            const nome = obterNomeExibicaoFirebase(user);
            await setDoc(refUsuario, {
              id_usuario: user.uid,
              nome_completo: nome,
              iniciais: nome.slice(0, 2).toUpperCase() || "U",
              email: user.email ?? "",
              funcao: "Membro",
              status: "active",
              tema: "dark",
              url_avatar: normalizarUrlAvatar(user.photoURL),
              convidado_em: null,
              cores_colunas: coresColunas,
              criado_em: agoraIso,
              atualizado_em: agoraIso,
            });
          }
          return coresColunas;
        },
        onMutate: async (coresColunas) => {
          const previous = queryClient.getQueryData<Profile>(["profile", user?.uid]);
          if (previous) {
            queryClient.setQueryData<Profile>(["profile", user?.uid], {
              ...previous,
              cores_colunas: coresColunas,
            });
          }
          return { previous };
        },
        onError: (err: any) => {
          console.warn("Aviso ao salvar cores_colunas no Firestore:", err?.message ?? err);
        },
        onSettled: () => {
          queryClient.invalidateQueries({ queryKey: ["profile", user?.uid] });
        },
      });

      return {
        mutate: (coresColunas: Record<string, string>) => mutation.mutate(coresColunas),
        isPending: mutation.isPending,
      };
    },

    useDeleteBoardData: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();
      const mutation = useMutation({
        mutationFn: async () => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          const colecoesParaLimpar = [
            COLECOES_FIRESTORE.COMENTARIOS,
            COLECOES_FIRESTORE.ITENS_CHECKLIST,
            COLECOES_FIRESTORE.CHECKLISTS,
            COLECOES_FIRESTORE.CARTOES,
          ];

          const snaps = await Promise.all(
            colecoesParaLimpar.map((col) =>
              getDocs(
                query(
                  collection(firestore, col),
                  where("id_usuario", "==", user.uid)
                )
              )
            )
          );

          const refs: DocumentReference[] = [];
          for (const snap of snaps) {
            snap.docs.forEach((d) => refs.push(d.ref));
          }

          await excluirDocumentosEmLote(firestore, refs);
          salvarChecklistsLocais({});
          salvarMetadadosLocais({});
        },
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["cards"] });
          queryClient.invalidateQueries({ queryKey: ["comments"] });
          queryClient.invalidateQueries({ queryKey: ["comment-counts"] });
          queryClient.invalidateQueries({ queryKey: ["dashboard-kpis"] });
          queryClient.invalidateQueries({ queryKey: ["completion-by-week"] });
          queryClient.invalidateQueries({ queryKey: ["priority-donut"] });
          queryClient.invalidateQueries({ queryKey: ["velocity-by-day"] });
          toast.success("Dados do quadro excluídos");
        },
        onError: (err: any) => {
          console.error("Erro ao excluir dados do quadro:", err);
          toast.error(err?.message || "Falha ao excluir dados do quadro");
        },
      });
      return {
        mutate: () => mutation.mutate(),
        isPending: mutation.isPending,
      };
    },
  };
}
