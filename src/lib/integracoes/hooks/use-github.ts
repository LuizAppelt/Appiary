import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  conectarGithub,
  desconectarGithub,
  desvincularRepositorioGithub,
  listarRepositoriosGithub,
  obterProgressoGithub,
  obterStatusIntegracoes,
  publicarCartaoGithub,
  publicarLoteGithub,
  sincronizarGithub,
  vincularRepositorioGithub,
  type EntradaConectarGithub,
  type EntradaPublicarLote,
  type EntradaSincronizarGithub,
  type EntradaVincularRepositorio,
  type ParametrosRepositoriosGithub,
} from '../cliente-github';

export const CHAVES_GITHUB = {
  status: ['integracoes', 'status'] as const,
  repositorios: (params: ParametrosRepositoriosGithub) =>
    ['integracoes', 'github', 'repositorios', params] as const,
  progresso: (projetoId: string) =>
    ['integracoes', 'github', 'progresso', projetoId] as const,
};

export function useStatusIntegracoes(habilitado = true) {
  return useQuery({
    queryKey: CHAVES_GITHUB.status,
    queryFn: obterStatusIntegracoes,
    enabled: habilitado,
    staleTime: 60_000,
    retry: false,
  });
}

export function useConectarGithub() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (entrada: EntradaConectarGithub) => conectarGithub(entrada),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CHAVES_GITHUB.status });
      void queryClient.invalidateQueries({
        queryKey: ['integracoes', 'github', 'repositorios'],
      });
    },
  });
}

export function useDesconectarGithub() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => desconectarGithub(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CHAVES_GITHUB.status });
      void queryClient.invalidateQueries({
        queryKey: ['integracoes', 'github'],
      });
    },
  });
}

export function useRepositoriosGithub(
  params: ParametrosRepositoriosGithub = {},
  habilitado = true
) {
  return useQuery({
    queryKey: CHAVES_GITHUB.repositorios(params),
    queryFn: () => listarRepositoriosGithub(params),
    enabled: habilitado,
    staleTime: 60_000,
  });
}

export function useVincularRepositorioGithub(projetoId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (entrada: EntradaVincularRepositorio) =>
      vincularRepositorioGithub(projetoId, entrada),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: CHAVES_GITHUB.progresso(projetoId),
      });
    },
  });
}

export function useDesvincularRepositorioGithub(projetoId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => desvincularRepositorioGithub(projetoId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: CHAVES_GITHUB.progresso(projetoId),
      });
    },
  });
}

export function useProgressoGithub(projetoId: string, habilitado = true) {
  return useQuery({
    queryKey: CHAVES_GITHUB.progresso(projetoId),
    queryFn: () => obterProgressoGithub(projetoId),
    enabled: habilitado && Boolean(projetoId),
    staleTime: 30_000,
  });
}

export function useSincronizarGithub(projetoId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (entrada: EntradaSincronizarGithub = {}) =>
      sincronizarGithub(projetoId, entrada),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: CHAVES_GITHUB.progresso(projetoId),
      });
    },
  });
}

export function usePublicarCartaoGithub(projetoId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (cartaoId: string) => publicarCartaoGithub(projetoId, cartaoId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: CHAVES_GITHUB.progresso(projetoId),
      });
    },
  });
}

export function usePublicarLoteGithub(projetoId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (entrada: EntradaPublicarLote) =>
      publicarLoteGithub(projetoId, entrada),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: CHAVES_GITHUB.progresso(projetoId),
      });
    },
  });
}
