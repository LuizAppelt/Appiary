/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytes,
} from "firebase/storage";
import { toast } from "sonner";
import {
  db,
  firebaseConfigurado,
  obterFirestoreObrigatorio,
  storage,
} from "@/integracoes/firebase/cliente";
import {
  COLECOES_FIRESTORE,
  normalizarIso,
  type AnexoDoc,
  type BucketAnexo,
} from "@/integracoes/firebase/tipos";
import { useAuth } from "@/lib/autenticacao/provedor-autenticacao";
import { sanitizarObjetoFirestore, stringOpcionalOuNula } from "../auxiliares";
import type {
  Anexo,
  EntradaUploadAnexo,
  EntradaUploadContratoPdf,
  FiltrosAnexos,
  ResultadoUploadContratoPdf,
} from "../tipos";

const LIMITE_BYTES_GERAL = 25 * 1024 * 1024; // 25 MB (storage.rules / firestore.rules)
const LIMITE_BYTES_PDF = 15 * 1024 * 1024; // 15 MB (storage.rules contratos-pdf)

function sanitizarNomeArquivo(nome: string): string {
  const limpo = nome
    .replace(/\.\./g, "")
    .replace(/[/\\]/g, "_")
    .replace(/\s+/g, "_")
    .replace(/[^a-zA-Z0-9._-]/g, "")
    .slice(0, 180);
  return limpo.length > 0 ? limpo : "arquivo";
}

function obterStorageObrigatorioAmigavel() {
  if (!storage) {
    throw new Error(
      "Firebase Storage não está habilitado neste ambiente (Plano Spark). Configure VITE_FIREBASE_STORAGE_BUCKET ou ative os Firebase Emulators para enviar arquivos."
    );
  }
  return storage;
}

function mapearAnexoDoc(id: string, data: AnexoDoc): Anexo {
  return {
    id,
    id_usuario: data.id_usuario,
    entidade_tipo: data.entidade_tipo,
    entidade_id: data.entidade_id,
    nome_arquivo: data.nome_arquivo,
    mime_type: data.mime_type ?? null,
    tamanho_bytes: Math.max(0, Math.round(Number(data.tamanho_bytes ?? 0))),
    bucket: data.bucket,
    storage_path: data.storage_path,
    visivel_cliente: Boolean(data.visivel_cliente),
    criado_em: normalizarIso(data.criado_em),
    ...(data.atualizado_em
      ? { atualizado_em: normalizarIso(data.atualizado_em) }
      : {}),
  };
}

export function criarModuloAnexos() {
  return {
    useAnexos: (filtros?: FiltrosAnexos) => {
      const { user } = useAuth();
      const entidadeTipo = filtros?.entidadeTipo;
      const entidadeId = filtros?.entidadeId;

      const { data, isLoading } = useQuery({
        queryKey: [
          "anexos",
          user?.uid,
          entidadeTipo ?? null,
          entidadeId ?? null,
        ],
        queryFn: async (): Promise<Anexo[]> => {
          if (!user?.uid || !firebaseConfigurado || !db) return [];

          const condicoes = [where("id_usuario", "==", user.uid)];
          if (entidadeTipo) {
            condicoes.push(where("entidade_tipo", "==", entidadeTipo));
          }
          if (entidadeId) {
            condicoes.push(where("entidade_id", "==", entidadeId));
          }

          const snap = await getDocs(
            query(collection(db, COLECOES_FIRESTORE.ANEXOS), ...condicoes)
          );

          return snap.docs
            .map((d) => mapearAnexoDoc(d.id, d.data() as AnexoDoc))
            .sort(
              (a, b) =>
                new Date(b.criado_em).getTime() -
                new Date(a.criado_em).getTime()
            );
        },
        enabled: !!user?.uid && firebaseConfigurado && !!db,
        refetchOnWindowFocus: true,
      });

      return { data: data ?? [], isLoading };
    },

    useUploadAnexo: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();

      const mutation = useMutation({
        mutationFn: async (input: EntradaUploadAnexo): Promise<Anexo> => {
          const firestore = obterFirestoreObrigatorio();
          const storageInst = obterStorageObrigatorioAmigavel();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          const bucket: BucketAnexo =
            input.bucket ??
            (input.entidade_tipo === "contrato"
              ? "contratos-pdf"
              : "entregaveis-projetos");

          const limite =
            bucket === "contratos-pdf" ? LIMITE_BYTES_PDF : LIMITE_BYTES_GERAL;
          if (input.arquivo.size > limite) {
            const limiteMb = Math.round(limite / (1024 * 1024));
            throw new Error(
              `Arquivo excede o tamanho máximo permitido de ${limiteMb} MB.`
            );
          }

          const nomeSeguro = sanitizarNomeArquivo(input.arquivo.name);
          const entidadeIdSeguro = input.entidade_id.trim().slice(0, 128);
          const storagePath = `${bucket}/${user.uid}/${entidadeIdSeguro}/${Date.now()}-${nomeSeguro}`;
          const mimeType = stringOpcionalOuNula(
            input.arquivo.type || "application/octet-stream",
            1,
            128
          );

          const storageRef = ref(storageInst, storagePath);
          await uploadBytes(storageRef, input.arquivo, {
            contentType: mimeType ?? "application/octet-stream",
          });

          const nowIso = new Date().toISOString();
          const payload: Omit<AnexoDoc, "id"> = {
            id_usuario: user.uid,
            entidade_tipo: input.entidade_tipo,
            entidade_id: entidadeIdSeguro,
            nome_arquivo: input.arquivo.name.trim().slice(0, 255) || nomeSeguro,
            mime_type: mimeType,
            tamanho_bytes: Math.max(0, Math.round(input.arquivo.size)),
            bucket,
            storage_path: storagePath,
            visivel_cliente: Boolean(input.visivel_cliente),
            criado_em: nowIso,
            atualizado_em: nowIso,
          };

          const docRef = await addDoc(
            collection(firestore, COLECOES_FIRESTORE.ANEXOS),
            sanitizarObjetoFirestore(payload)
          );

          return { id: docRef.id, ...payload };
        },
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["anexos"] });
          toast.success("Arquivo enviado com sucesso");
        },
        onError: (err: any) => {
          console.error("Erro ao enviar anexo:", err);
          toast.error(err?.message || "Falha ao enviar arquivo");
        },
      });

      return {
        mutate: (input: EntradaUploadAnexo) => mutation.mutate(input),
        mutateAsync: (input: EntradaUploadAnexo) => mutation.mutateAsync(input),
        isPending: mutation.isPending,
      };
    },

    useExcluirAnexo: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();

      const mutation = useMutation({
        mutationFn: async (anexoOuId: Anexo | string) => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          const id = typeof anexoOuId === "string" ? anexoOuId : anexoOuId.id;
          let storagePath: string | null =
            typeof anexoOuId === "string" ? null : anexoOuId.storage_path;

          if (!storagePath) {
            const snap = await getDoc(
              doc(firestore, COLECOES_FIRESTORE.ANEXOS, id)
            );
            if (snap.exists()) {
              storagePath = (snap.data() as AnexoDoc).storage_path ?? null;
            }
          }

          if (storage && storagePath) {
            try {
              await deleteObject(ref(storage, storagePath));
            } catch (err: any) {
              if (err?.code !== "storage/object-not-found") {
                console.warn("Aviso ao remover objeto no Storage:", err);
              }
            }
          }

          await deleteDoc(doc(firestore, COLECOES_FIRESTORE.ANEXOS, id));
        },
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["anexos"] });
          toast.success("Arquivo excluído com sucesso");
        },
        onError: (err: any) => {
          console.error("Erro ao excluir anexo:", err);
          toast.error(err?.message || "Falha ao excluir arquivo");
        },
      });

      return {
        mutate: (anexo: Anexo | string) => mutation.mutate(anexo),
        mutateAsync: (anexo: Anexo | string) => mutation.mutateAsync(anexo),
        isPending: mutation.isPending,
      };
    },

    useUploadContratoPdf: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();

      const mutation = useMutation({
        mutationFn: async (
          input: EntradaUploadContratoPdf
        ): Promise<ResultadoUploadContratoPdf> => {
          const firestore = obterFirestoreObrigatorio();
          const storageInst = obterStorageObrigatorioAmigavel();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          if (input.blob.size > LIMITE_BYTES_PDF) {
            throw new Error("O PDF do contrato excede o limite de 15 MB.");
          }

          const idContrato = input.idContrato.trim().slice(0, 128);
          const nomeBase = sanitizarNomeArquivo(
            input.nomeArquivo ?? `contrato-${Date.now()}.pdf`
          );
          const nomeFinal = nomeBase.toLowerCase().endsWith(".pdf")
            ? nomeBase
            : `${nomeBase}.pdf`;
          const storagePath = `contratos-pdf/${user.uid}/${idContrato}/${nomeFinal}`;

          const storageRef = ref(storageInst, storagePath);
          await uploadBytes(storageRef, input.blob, {
            contentType: "application/pdf",
          });
          const downloadUrl = await getDownloadURL(storageRef);

          const nowIso = new Date().toISOString();
          const payloadAnexo: Omit<AnexoDoc, "id"> = {
            id_usuario: user.uid,
            entidade_tipo: "contrato",
            entidade_id: idContrato,
            nome_arquivo: nomeFinal.slice(0, 255),
            mime_type: "application/pdf",
            tamanho_bytes: Math.max(0, Math.round(input.blob.size)),
            bucket: "contratos-pdf",
            storage_path: storagePath,
            visivel_cliente: true,
            criado_em: nowIso,
            atualizado_em: nowIso,
          };

          const anexoRef = await addDoc(
            collection(firestore, COLECOES_FIRESTORE.ANEXOS),
            sanitizarObjetoFirestore(payloadAnexo)
          );

          await updateDoc(
            doc(firestore, COLECOES_FIRESTORE.CONTRATOS, idContrato),
            {
              arquivo_pdf_path: storagePath,
              atualizado_em: nowIso,
            }
          );

          return {
            anexo: { id: anexoRef.id, ...payloadAnexo },
            storagePath,
            downloadUrl,
          };
        },
        onSuccess: (_res, { idContrato }) => {
          queryClient.invalidateQueries({ queryKey: ["anexos"] });
          queryClient.invalidateQueries({ queryKey: ["contratos"] });
          queryClient.invalidateQueries({ queryKey: ["contrato", idContrato] });
          toast.success("PDF do contrato salvo no projeto");
        },
        onError: (err: any) => {
          console.error("Erro ao enviar PDF do contrato:", err);
          toast.error(err?.message || "Falha ao salvar PDF do contrato");
        },
      });

      return {
        mutate: (input: EntradaUploadContratoPdf) => mutation.mutate(input),
        mutateAsync: (input: EntradaUploadContratoPdf) =>
          mutation.mutateAsync(input),
        isPending: mutation.isPending,
      };
    },
  };
}
