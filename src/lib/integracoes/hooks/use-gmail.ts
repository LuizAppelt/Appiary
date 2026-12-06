import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  alterarLeituraThreadGmail,
  baixarAnexoGmail,
  desconectarGmail,
  enviarEmailGmail,
  listarThreadsGmail,
  obterThreadGmail,
  obterUrlAuthGmail,
  responderThreadGmail,
  type EntradaEnviarEmailGmail,
  type EntradaResponderThreadGmail,
  type ParametrosListarThreadsGmail,
} from '../cliente-gmail';
import { CHAVES_GITHUB } from './use-github';

export const CHAVES_GMAIL = {
  threads: (params: ParametrosListarThreadsGmail) =>
    ['integracoes', 'gmail', 'threads', params] as const,
  thread: (threadId: string) =>
    ['integracoes', 'gmail', 'thread', threadId] as const,
};

export function useIniciarAuthGmail() {
  return useMutation({
    mutationFn: () => obterUrlAuthGmail(),
  });
}

export function useDesconectarGmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => desconectarGmail(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CHAVES_GITHUB.status });
      void queryClient.invalidateQueries({
        queryKey: ['integracoes', 'gmail'],
      });
    },
  });
}

export function useThreadsGmail(
  params: ParametrosListarThreadsGmail,
  habilitado = true
) {
  return useQuery({
    queryKey: CHAVES_GMAIL.threads(params),
    queryFn: () => listarThreadsGmail(params),
    enabled: habilitado,
    staleTime: 30_000,
    retry: false,
  });
}

export function useThreadGmail(threadId: string | null, habilitado = true) {
  return useQuery({
    queryKey: CHAVES_GMAIL.thread(threadId ?? ''),
    queryFn: () => obterThreadGmail(threadId ?? ''),
    enabled: habilitado && Boolean(threadId),
    staleTime: 30_000,
    retry: false,
  });
}

export function useEnviarEmailGmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (entrada: EntradaEnviarEmailGmail) => enviarEmailGmail(entrada),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['integracoes', 'gmail', 'threads'],
      });
    },
  });
}

export function useResponderThreadGmail(threadId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (entrada: EntradaResponderThreadGmail) =>
      responderThreadGmail(threadId, entrada),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: CHAVES_GMAIL.thread(threadId),
      });
      void queryClient.invalidateQueries({
        queryKey: ['integracoes', 'gmail', 'threads'],
      });
    },
  });
}

export function useAlterarLeituraThreadGmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ threadId, lida }: { threadId: string; lida: boolean }) =>
      alterarLeituraThreadGmail(threadId, lida),
    onSuccess: (_data, variaveis) => {
      void queryClient.invalidateQueries({
        queryKey: CHAVES_GMAIL.thread(variaveis.threadId),
      });
      void queryClient.invalidateQueries({
        queryKey: ['integracoes', 'gmail', 'threads'],
      });
    },
  });
}

export function useBaixarAnexoGmail() {
  return useMutation({
    mutationFn: ({
      messageId,
      attachmentId,
    }: {
      messageId: string;
      attachmentId: string;
      filename?: string;
    }) => baixarAnexoGmail(messageId, attachmentId),
  });
}
