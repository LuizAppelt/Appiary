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
  writeBatch,
  type DocumentReference,
} from "firebase/firestore";
import { toast } from "sonner";
import {
  db,
  firebaseConfigurado,
  obterFirestoreObrigatorio,
} from "@/integracoes/firebase/cliente";
import {
  COLECOES_FIRESTORE,
  normalizarIso,
  type CartaoDoc,
  type ChecklistDoc,
  type ColunaConfigProjeto,
  type EstruturaTemplateProjeto,
  type ItemChecklistDoc,
  type ProjetoDoc,
  type TemplateDoc,
} from "@/integracoes/firebase/tipos";
import { useAuth } from "@/lib/autenticacao/provedor-autenticacao";
import { registrarLogAuditoria } from "@/lib/auditoria/servico-auditoria";
import {
  extrairUsuarioAuditoria,
  gerarTokenSeguro,
  sanitizarObjetoFirestore,
  stringOpcionalOuNula,
} from "../auxiliares";
import type {
  EntradaAtualizarProjeto,
  EntradaCriarProjeto,
  EntradaCriarProjetoDeTemplate,
  FiltrosProjetos,
  Projeto,
  ResultadoCriarProjetoDeTemplate,
} from "../tipos";

export const COLUNAS_CONFIG_PADRAO: ColunaConfigProjeto[] = [
  { id: "todo", label: "A fazer", icon: "circle-dashed" },
  { id: "in-progress", label: "Em andamento", icon: "progress" },
  { id: "done", label: "Concluído", icon: "circle-check" },
];

function sanitizarColunasConfig(
  colunas?: ColunaConfigProjeto[] | null
): ColunaConfigProjeto[] {
  if (!Array.isArray(colunas) || colunas.length === 0) {
    return [...COLUNAS_CONFIG_PADRAO];
  }
  const limpas = colunas
    .slice(0, 15)
    .map((c, idx) => {
      const idBruto = String(c?.id ?? `col_${idx + 1}`)
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .slice(0, 64);
      const id = idBruto.length > 0 ? idBruto : `col_${idx + 1}`;
      const label = String(c?.label ?? id).trim().slice(0, 64) || id;
      const icon = String(c?.icon ?? "circle-dashed").trim().slice(0, 64) || "circle-dashed";
      return { id, label, icon };
    });

  return limpas.length > 0 ? limpas : [...COLUNAS_CONFIG_PADRAO];
}

function mapearProjetoDoc(id: string, data: ProjetoDoc): Projeto {
  return {
    id,
    id_usuario: data.id_usuario,
    id_cliente: data.id_cliente,
    titulo: data.titulo ?? "",
    descricao: data.descricao ?? "",
    status: data.status ?? "em_andamento",
    tipo_cobranca: data.tipo_cobranca ?? "fixo",
    valor_total: Number(data.valor_total ?? 0),
    valor_hora_meta: Number(data.valor_hora_meta ?? 0),
    horas_estimadas: Number(data.horas_estimadas ?? 0),
    colunas_config: sanitizarColunasConfig(data.colunas_config),
    github_branch_padrao: data.github_branch_padrao || "main",
    github_sync_ativo: Boolean(data.github_sync_ativo),
    github_resumo_cache: data.github_resumo_cache ?? {},
    token_portal: data.token_portal ?? "",
    portal_ativo: Boolean(data.portal_ativo),
    data_inicio: data.data_inicio ?? null,
    data_entrega: data.data_entrega ?? null,
    github_repo_owner: data.github_repo_owner ?? null,
    github_repo_nome: data.github_repo_nome ?? null,
    github_repo_url: data.github_repo_url ?? null,
    github_ultimo_sync_em: data.github_ultimo_sync_em
      ? normalizarIso(data.github_ultimo_sync_em)
      : null,
    criado_em: normalizarIso(data.criado_em),
    atualizado_em: normalizarIso(data.atualizado_em ?? data.criado_em),
  };
}

export function criarModuloProjetos() {
  return {
    useProjetos: (filtros?: FiltrosProjetos) => {
      const { user } = useAuth();
      const idCliente = filtros?.idCliente;
      const statusFiltro = filtros?.status;
      const buscaFiltro = filtros?.busca?.trim().toLowerCase() ?? "";

      const { data, isLoading } = useQuery({
        queryKey: [
          "projetos",
          user?.uid,
          idCliente ?? null,
          statusFiltro ?? "todos",
          buscaFiltro,
        ],
        queryFn: async (): Promise<Projeto[]> => {
          if (!user?.uid || !firebaseConfigurado || !db) return [];

          const condicoes = [where("id_usuario", "==", user.uid)];
          if (idCliente) {
            condicoes.push(where("id_cliente", "==", idCliente));
          } else if (statusFiltro && statusFiltro !== "todos") {
            condicoes.push(where("status", "==", statusFiltro));
          }

          const snap = await getDocs(
            query(collection(db, COLECOES_FIRESTORE.PROJETOS), ...condicoes)
          );

          let lista = snap.docs
            .map((d) => mapearProjetoDoc(d.id, d.data() as ProjetoDoc))
            .sort(
              (a, b) =>
                new Date(b.criado_em).getTime() -
                new Date(a.criado_em).getTime()
            );

          if (idCliente && statusFiltro && statusFiltro !== "todos") {
            lista = lista.filter((p) => p.status === statusFiltro);
          }

          if (buscaFiltro) {
            lista = lista.filter(
              (p) =>
                p.titulo.toLowerCase().includes(buscaFiltro) ||
                p.descricao.toLowerCase().includes(buscaFiltro)
            );
          }

          return lista;
        },
        enabled: !!user?.uid && firebaseConfigurado && !!db,
        refetchOnWindowFocus: true,
      });

      return { data: data ?? [], isLoading };
    },

    useProjeto: (id: string) => {
      const { user } = useAuth();
      const { data, isLoading } = useQuery({
        queryKey: ["projeto", id],
        queryFn: async (): Promise<Projeto | null> => {
          if (!user?.uid || !id || !firebaseConfigurado || !db) return null;

          let snap;
          try {
            snap = await getDoc(doc(db, COLECOES_FIRESTORE.PROJETOS, id));
          } catch (err: any) {
            if (err?.code === "permission-denied") return null;
            throw err;
          }
          if (!snap.exists()) return null;

          const dados = snap.data() as ProjetoDoc;
          if (dados.id_usuario !== user.uid) return null;

          return mapearProjetoDoc(snap.id, dados);
        },
        enabled: !!user?.uid && !!id && firebaseConfigurado && !!db,
        refetchOnWindowFocus: true,
      });

      return { data: data ?? null, isLoading };
    },

    useCriarProjeto: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();

      const mutation = useMutation({
        mutationFn: async (input: EntradaCriarProjeto): Promise<Projeto> => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          const titulo = input.titulo.trim().slice(0, 200);
          const idCliente = input.id_cliente.trim().slice(0, 128);
          if (!titulo) throw new Error("O título do projeto é obrigatório.");
          if (!idCliente) throw new Error("Selecione um cliente para o projeto.");

          const nowIso = new Date().toISOString();
          const payload: Omit<ProjetoDoc, "id"> = {
            id_usuario: user.uid,
            id_cliente: idCliente,
            titulo,
            descricao: (input.descricao ?? "").slice(0, 10000),
            status: input.status ?? "em_andamento",
            tipo_cobranca: input.tipo_cobranca ?? "fixo",
            valor_total: Math.max(
              0,
              Math.min(100000000, Number(input.valor_total ?? 0))
            ),
            valor_hora_meta: Math.max(
              0,
              Math.min(1000000, Number(input.valor_hora_meta ?? 0))
            ),
            horas_estimadas: Math.max(
              0,
              Math.min(100000, Number(input.horas_estimadas ?? 0))
            ),
            colunas_config: sanitizarColunasConfig(input.colunas_config),
            github_branch_padrao: "main",
            github_sync_ativo: false,
            github_resumo_cache: {},
            token_portal: gerarTokenSeguro(),
            portal_ativo: Boolean(input.portal_ativo),
            data_inicio: stringOpcionalOuNula(input.data_inicio, 10),
            data_entrega: stringOpcionalOuNula(input.data_entrega, 10),
            criado_em: nowIso,
            atualizado_em: nowIso,
          };

          const docRef = await addDoc(
            collection(firestore, COLECOES_FIRESTORE.PROJETOS),
            sanitizarObjetoFirestore(payload)
          );

          try {
            void registrarLogAuditoria({
              acao: "CRIACAO",
              entidade: "Projeto",
              entidade_id: docRef.id,
              entidade_titulo: payload.titulo,
              detalhes: `Projeto '${payload.titulo}' criado (${payload.tipo_cobranca})`,
              metadados: {
                id: docRef.id,
                id_cliente: payload.id_cliente,
                status: payload.status,
              },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* não-bloqueante */
          }

          return { id: docRef.id, ...payload };
        },
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["projetos"] });
          toast.success("Projeto criado com sucesso");
        },
        onError: (err: any) => {
          console.error("Erro ao criar projeto:", err);
          toast.error(err?.message || "Falha ao criar projeto");
        },
      });

      return {
        mutate: (input: EntradaCriarProjeto) => mutation.mutate(input),
        mutateAsync: (input: EntradaCriarProjeto) => mutation.mutateAsync(input),
        isPending: mutation.isPending,
      };
    },

    useAtualizarProjeto: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();

      const mutation = useMutation({
        mutationFn: async ({
          id,
          dados,
        }: {
          id: string;
          dados: EntradaAtualizarProjeto;
        }) => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          const patch: Record<string, any> = {
            atualizado_em: new Date().toISOString(),
          };

          if (dados.id_cliente !== undefined) {
            patch.id_cliente = dados.id_cliente.trim().slice(0, 128);
          }
          if (dados.titulo !== undefined) {
            patch.titulo = dados.titulo.trim().slice(0, 200);
          }
          if (dados.descricao !== undefined) {
            patch.descricao = dados.descricao.slice(0, 10000);
          }
          if (dados.status !== undefined) {
            patch.status = dados.status;
          }
          if (dados.tipo_cobranca !== undefined) {
            patch.tipo_cobranca = dados.tipo_cobranca;
          }
          if (dados.valor_total !== undefined) {
            patch.valor_total = Math.max(
              0,
              Math.min(100000000, Number(dados.valor_total))
            );
          }
          if (dados.valor_hora_meta !== undefined) {
            patch.valor_hora_meta = Math.max(
              0,
              Math.min(1000000, Number(dados.valor_hora_meta))
            );
          }
          if (dados.horas_estimadas !== undefined) {
            patch.horas_estimadas = Math.max(
              0,
              Math.min(100000, Number(dados.horas_estimadas))
            );
          }
          if (dados.data_inicio !== undefined) {
            patch.data_inicio = stringOpcionalOuNula(dados.data_inicio, 10);
          }
          if (dados.data_entrega !== undefined) {
            patch.data_entrega = stringOpcionalOuNula(dados.data_entrega, 10);
          }
          if (dados.colunas_config !== undefined) {
            patch.colunas_config = sanitizarColunasConfig(dados.colunas_config);
          }
          if (dados.portal_ativo !== undefined) {
            patch.portal_ativo = Boolean(dados.portal_ativo);
          }
          if (dados.github_branch_padrao !== undefined) {
            patch.github_branch_padrao =
              dados.github_branch_padrao.trim().slice(0, 128) || "main";
          }
          if (dados.github_sync_ativo !== undefined) {
            patch.github_sync_ativo = Boolean(dados.github_sync_ativo);
          }
          if (dados.github_repo_owner !== undefined) {
            patch.github_repo_owner = stringOpcionalOuNula(
              dados.github_repo_owner,
              1,
              100
            );
          }
          if (dados.github_repo_nome !== undefined) {
            patch.github_repo_nome = stringOpcionalOuNula(
              dados.github_repo_nome,
              1,
              150
            );
          }
          if (dados.github_repo_url !== undefined) {
            patch.github_repo_url = stringOpcionalOuNula(
              dados.github_repo_url,
              8,
              2048
            );
          }
          if (dados.github_ultimo_sync_em !== undefined) {
            patch.github_ultimo_sync_em = dados.github_ultimo_sync_em
              ? normalizarIso(dados.github_ultimo_sync_em)
              : null;
          }
          if (dados.github_resumo_cache !== undefined) {
            patch.github_resumo_cache = sanitizarObjetoFirestore(
              dados.github_resumo_cache
            );
          }

          await updateDoc(
            doc(firestore, COLECOES_FIRESTORE.PROJETOS, id),
            sanitizarObjetoFirestore(patch)
          );

          try {
            void registrarLogAuditoria({
              acao: "ATUALIZACAO",
              entidade: "Projeto",
              entidade_id: id,
              entidade_titulo: patch.titulo ?? null,
              detalhes: "Projeto atualizado",
              metadados: { id, campos_alterados: Object.keys(dados) },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* não-bloqueante */
          }

          return { id, ...patch } as Partial<Projeto> & { id: string };
        },
        onSuccess: (_data, { id }) => {
          queryClient.invalidateQueries({ queryKey: ["projetos"] });
          queryClient.invalidateQueries({ queryKey: ["projeto", id] });
          toast.success("Projeto atualizado com sucesso");
        },
        onError: (err: any) => {
          console.error("Erro ao atualizar projeto:", err);
          toast.error(err?.message || "Falha ao atualizar projeto");
        },
      });

      return {
        mutate: (input: { id: string; dados: EntradaAtualizarProjeto }) =>
          mutation.mutate(input),
        mutateAsync: (input: { id: string; dados: EntradaAtualizarProjeto }) =>
          mutation.mutateAsync(input),
        isPending: mutation.isPending,
      };
    },

    useExcluirProjeto: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();

      const mutation = useMutation({
        mutationFn: async (id: string) => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          await deleteDoc(doc(firestore, COLECOES_FIRESTORE.PROJETOS, id));

          try {
            void registrarLogAuditoria({
              acao: "EXCLUSAO",
              entidade: "Projeto",
              entidade_id: id,
              entidade_titulo: null,
              detalhes: `Projeto #${id} excluído`,
              metadados: { id },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* não-bloqueante */
          }
        },
        onSuccess: (_data, id) => {
          queryClient.invalidateQueries({ queryKey: ["projetos"] });
          queryClient.removeQueries({ queryKey: ["projeto", id] });
          toast.success("Projeto excluído com sucesso");
        },
        onError: (err: any) => {
          console.error("Erro ao excluir projeto:", err);
          toast.error(err?.message || "Falha ao excluir projeto");
        },
      });

      return {
        mutate: (id: string) => mutation.mutate(id),
        mutateAsync: (id: string) => mutation.mutateAsync(id),
        isPending: mutation.isPending,
      };
    },

    useCriarProjetoDeTemplate: () => {
      const { user } = useAuth();
      const queryClient = useQueryClient();

      const mutation = useMutation({
        mutationFn: async (
          input: EntradaCriarProjetoDeTemplate
        ): Promise<ResultadoCriarProjetoDeTemplate> => {
          const firestore = obterFirestoreObrigatorio();
          if (!user?.uid) throw new Error("Usuário não autenticado.");

          const titulo = input.titulo.trim().slice(0, 200);
          const idCliente = input.id_cliente.trim().slice(0, 128);
          if (!titulo) throw new Error("O título do projeto é obrigatório.");
          if (!idCliente) throw new Error("Selecione um cliente para o projeto.");

          const tplSnap = await getDoc(
            doc(firestore, COLECOES_FIRESTORE.TEMPLATES, input.idTemplate)
          );
          if (!tplSnap.exists()) {
            throw new Error("Template não encontrado.");
          }
          const tplData = tplSnap.data() as TemplateDoc;
          if (tplData.id_usuario !== user.uid) {
            throw new Error("Sem permissão para usar este template.");
          }

          const estrutura = (tplData.estrutura_json ??
            {}) as EstruturaTemplateProjeto;
          const colunasConfig = sanitizarColunasConfig(estrutura.colunas_config);
          const idsColunasValidas = new Set(colunasConfig.map((c) => c.id));
          const colunaPadrao = colunasConfig[0].id;

          const nowIso = new Date().toISOString();
          const projetoRef = doc(
            collection(firestore, COLECOES_FIRESTORE.PROJETOS)
          );

          const cartoesTemplate = Array.isArray(estrutura.tarefas)
            ? estrutura.tarefas
            : Array.isArray(estrutura.cartoes)
            ? estrutura.cartoes
            : [];
          const horasSomadasTemplate = cartoesTemplate.reduce(
            (acc, c) => acc + Math.max(0, Number(c.horas_estimadas ?? 0)),
            0
          );

          const projetoPayload: Omit<ProjetoDoc, "id"> = {
            id_usuario: user.uid,
            id_cliente: idCliente,
            titulo,
            descricao: (input.descricao ?? tplData.descricao ?? "").slice(
              0,
              10000
            ),
            status: input.status ?? "em_andamento",
            tipo_cobranca:
              input.tipo_cobranca ?? estrutura.tipo_cobranca ?? "fixo",
            valor_total: Math.max(
              0,
              Math.min(100000000, Number(input.valor_total ?? 0))
            ),
            valor_hora_meta: Math.max(
              0,
              Math.min(
                1000000,
                Number(input.valor_hora_meta ?? estrutura.valor_hora_meta ?? 0)
              )
            ),
            horas_estimadas: Math.max(
              0,
              Math.min(
                100000,
                Number(
                  input.horas_estimadas ??
                    estrutura.horas_estimadas ??
                    horasSomadasTemplate
                )
              )
            ),
            colunas_config: colunasConfig,
            github_branch_padrao: "main",
            github_sync_ativo: false,
            github_resumo_cache: {},
            token_portal: gerarTokenSeguro(),
            portal_ativo: false,
            data_inicio: stringOpcionalOuNula(input.data_inicio, 10),
            data_entrega: stringOpcionalOuNula(input.data_entrega, 10),
            criado_em: nowIso,
            atualizado_em: nowIso,
          };

          const operacoes: Array<{
            ref: DocumentReference;
            data: Record<string, any>;
          }> = [
            {
              ref: projetoRef,
              data: sanitizarObjetoFirestore(projetoPayload),
            },
          ];

          const posicoesPorColuna: Record<string, number> = {};
          let cartoesCriados = 0;
          let checklistsCriados = 0;
          let itensCriados = 0;

          for (const cTpl of cartoesTemplate) {
            const tituloCartao = String(cTpl.titulo ?? "").trim().slice(0, 200);
            if (!tituloCartao) continue;

            const colunaCartao =
              cTpl.coluna && idsColunasValidas.has(cTpl.coluna)
                ? cTpl.coluna
                : colunaPadrao;
            const posCartao = posicoesPorColuna[colunaCartao] ?? 0;
            posicoesPorColuna[colunaCartao] = posCartao + 1;

            const cartaoRef = doc(
              collection(firestore, COLECOES_FIRESTORE.CARTOES)
            );
            const cartaoPayload: Omit<CartaoDoc, "id"> = {
              id_usuario: user.uid,
              id_projeto: projetoRef.id,
              titulo: tituloCartao,
              descricao: String(cTpl.descricao ?? "").slice(0, 10000),
              coluna: colunaCartao,
              prioridade: cTpl.prioridade ?? "medium",
              complexidade: cTpl.complexidade ?? "medium",
              horas_estimadas: Math.max(
                0,
                Math.min(100000, Number(cTpl.horas_estimadas ?? 0))
              ),
              fora_escopo: Boolean(cTpl.fora_escopo),
              origem: "template",
              visivel_cliente: false,
              aprovacao_cliente: "nao_requerida",
              data_vencimento: null,
              posicao: posCartao,
              ids_responsaveis: [],
              cor: null,
              criado_em: nowIso,
              atualizado_em: nowIso,
            };

            operacoes.push({
              ref: cartaoRef,
              data: sanitizarObjetoFirestore(cartaoPayload),
            });
            cartoesCriados += 1;

            // Máximo de 5 checklists por cartão (posicao 0..4 em firestore.rules)
            const checklistsTpl = Array.isArray(cTpl.checklists)
              ? cTpl.checklists.slice(0, 5)
              : [];
            for (let chkIdx = 0; chkIdx < checklistsTpl.length; chkIdx++) {
              const chkTpl = checklistsTpl[chkIdx];
              const tituloChk = String(chkTpl.titulo ?? "Checklist")
                .trim()
                .slice(0, 200);
              if (!tituloChk) continue;

              const chkRef = doc(
                collection(firestore, COLECOES_FIRESTORE.CHECKLISTS)
              );
              const chkPayload: Omit<ChecklistDoc, "id"> = {
                id_usuario: user.uid,
                id_cartao: cartaoRef.id,
                titulo: tituloChk,
                prioridade: chkTpl.prioridade ?? "medium",
                posicao: chkIdx,
                criado_em: nowIso,
                atualizado_em: nowIso,
              };

              operacoes.push({
                ref: chkRef,
                data: sanitizarObjetoFirestore(chkPayload),
              });
              checklistsCriados += 1;

              const itensTpl = Array.isArray(chkTpl.itens) ? chkTpl.itens : [];
              for (let itemIdx = 0; itemIdx < itensTpl.length; itemIdx++) {
                const tituloItem = String(itensTpl[itemIdx] ?? "")
                  .trim()
                  .slice(0, 500);
                if (!tituloItem) continue;

                const itemRef = doc(
                  collection(firestore, COLECOES_FIRESTORE.ITENS_CHECKLIST)
                );
                const itemPayload: Omit<ItemChecklistDoc, "id"> = {
                  id_usuario: user.uid,
                  id_cartao: cartaoRef.id,
                  id_checklist: chkRef.id,
                  titulo: tituloItem,
                  esta_concluido: false,
                  posicao: itemIdx,
                  criado_em: nowIso,
                  atualizado_em: nowIso,
                };

                operacoes.push({
                  ref: itemRef,
                  data: sanitizarObjetoFirestore(itemPayload),
                });
                itensCriados += 1;
              }
            }
          }

          // Commit atômico (writeBatch, com suporte a chunks caso exceda 450 ops)
          const TAMANHO_LOTE = 450;
          for (let i = 0; i < operacoes.length; i += TAMANHO_LOTE) {
            const batch = writeBatch(firestore);
            for (const op of operacoes.slice(i, i + TAMANHO_LOTE)) {
              batch.set(op.ref, op.data);
            }
            await batch.commit();
          }

          try {
            void registrarLogAuditoria({
              acao: "CRIACAO",
              entidade: "Projeto",
              entidade_id: projetoRef.id,
              entidade_titulo: projetoPayload.titulo,
              detalhes: `Projeto '${projetoPayload.titulo}' instanciado a partir do template '${tplData.titulo}' (${cartoesCriados} tarefas)`,
              metadados: {
                id_projeto: projetoRef.id,
                id_template: input.idTemplate,
                cartoes_criados: cartoesCriados,
                checklists_criados: checklistsCriados,
                itens_criados: itensCriados,
              },
              usuario: extrairUsuarioAuditoria(user),
            });
          } catch {
            /* não-bloqueante */
          }

          return {
            projeto: { id: projetoRef.id, ...projetoPayload },
            cartoesCriados,
            checklistsCriados,
            itensCriados,
          };
        },
        onSuccess: (res) => {
          queryClient.invalidateQueries({ queryKey: ["projetos"] });
          queryClient.invalidateQueries({ queryKey: ["cards"] });
          queryClient.invalidateQueries({ queryKey: ["dashboard-kpis"] });
          toast.success(
            `Projeto criado com ${res.cartoesCriados} tarefa(s) do template`
          );
        },
        onError: (err: any) => {
          console.error("Erro ao criar projeto a partir de template:", err);
          toast.error(err?.message || "Falha ao criar projeto do template");
        },
      });

      return {
        mutate: (input: EntradaCriarProjetoDeTemplate) => mutation.mutate(input),
        mutateAsync: (input: EntradaCriarProjetoDeTemplate) =>
          mutation.mutateAsync(input),
        isPending: mutation.isPending,
      };
    },
  };
}
