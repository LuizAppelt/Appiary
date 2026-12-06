import { useCallback, useMemo, useRef, useState } from "react";
import { chamarApiIa, ErroApiIa, lerStreamContrato } from "@/lib/ia/cliente-ia";
import {
  BLOCOS_ENTREVISTA_CONTRATO,
  ROTAS_API_IA,
  type BlocoEntrevistaContrato,
  type ClausulaContratoIa,
  type ContextoProjetoContratoIa,
  type EntradaEntrevistaContrato,
  type EntradaExplicarClausula,
  type EntradaGerarContrato,
  type EntradaRefinarContrato,
  type PerfilContratoIa,
  type SaidaEntrevistaContrato,
  type SaidaExplicarClausula,
  type SaidaGerarContrato,
  type SaidaRefinarContrato,
  type TurnoHistoricoEntrevista,
  type UsoTokensIa,
} from "@/lib/ia/tipos-ia";
import { AVISO_LEGAL_CONTRATO_PADRAO } from "@/componentes/ia/contrato/BannerAvisoLegal";

export type FaseAssistenteContrato = "entrevista" | "gerando" | "refinamento";

export interface ResumoBlocoEntrevista {
  bloco: BlocoEntrevistaContrato;
  resumo: string;
}

export interface MensagemRefinamentoContrato {
  id: string;
  autor: "usuario" | "ia";
  texto: string;
  clausulaAlvoId?: string | null;
  alertaRisco?: string | null;
  criadoEm: string;
}

export interface SnapshotContratoIa {
  titulo: string;
  preambuloMarkdown: string;
  clausulas: ClausulaContratoIa[];
  blocoAssinaturasMarkdown: string;
  markdownManual: string | null;
}

export interface MetadadosContratoIa {
  modelo?: string;
  tokens_total?: number;
  gerado_em: string;
  tom: PerfilContratoIa;
  respostas_entrevista: Record<string, string>;
}

export interface OpcoesUseContratoIa {
  contextoProjeto?: ContextoProjetoContratoIa;
  perfilInicial?: PerfilContratoIa;
  tituloInicial?: string;
  markdownInicial?: string;
}

/**
 * Monta o Markdown completo do contrato a partir do preâmbulo, cláusulas e assinaturas.
 */
export function montarMarkdownContrato(params: {
  titulo?: string;
  preambuloMarkdown: string;
  clausulas: ClausulaContratoIa[];
  blocoAssinaturasMarkdown: string;
}): string {
  const partes: string[] = [];
  const preambulo = params.preambuloMarkdown.trim();

  if (preambulo) {
    partes.push(preambulo);
  } else if (params.titulo?.trim()) {
    partes.push(`# ${params.titulo.trim()}`);
  }

  for (const clausula of params.clausulas) {
    const corpo = clausula.conteudo_markdown.trim();
    const temCabecalho = /^#{1,3}\s+/m.test(corpo);
    if (temCabecalho) {
      partes.push(corpo);
    } else {
      partes.push(
        `## CLÁUSULA ${clausula.numero} — ${clausula.titulo}\n\n${corpo}`
      );
    }
  }

  const assinaturas = params.blocoAssinaturasMarkdown.trim();
  if (assinaturas) {
    partes.push(assinaturas);
  }

  return partes.join("\n\n").trim();
}

/**
 * Extrai estrutura aproximada de preâmbulo, cláusulas e bloco de assinaturas
 * de um contrato Markdown existente para habilitar refinamento imediato.
 */
export function extrairEstruturaDeMarkdown(markdown: string): {
  preambuloMarkdown: string;
  clausulas: ClausulaContratoIa[];
  blocoAssinaturasMarkdown: string;
} {
  const texto = markdown.replace(/\r\n/g, "\n").trim();
  if (!texto) {
    return {
      preambuloMarkdown: "",
      clausulas: [],
      blocoAssinaturasMarkdown: "",
    };
  }

  const secoes = texto.split(/\n(?=##\s+)/g);
  const preambuloMarkdown = secoes[0]?.startsWith("## ") ? "" : (secoes.shift() ?? "").trim();

  const clausulas: ClausulaContratoIa[] = [];
  let blocoAssinaturasMarkdown = "";

  secoes.forEach((secao, indice) => {
    const linhas = secao.trim().split("\n");
    const primeiraLinha = linhas[0] ?? "";
    const tituloBruto = primeiraLinha.replace(/^##\s+/, "").trim();
    const corpoBruto = linhas.slice(1).join("\n").trim();

    // Separa bloco de assinaturas caso esteja após '---' na última cláusula
    let corpoFinal = corpoBruto;
    if (indice === secoes.length - 1 && /\n-{3,}\n/.test(corpoBruto)) {
      const partesAssinatura = corpoBruto.split(/\n-{3,}\n/);
      corpoFinal = partesAssinatura[0].trim();
      blocoAssinaturasMarkdown = `---\n\n${partesAssinatura.slice(1).join("\n---\n").trim()}`;
    }

    const numeroMatch = /cl[aá]usula\s+(\d+)/i.exec(tituloBruto);
    const numero = numeroMatch ? Number(numeroMatch[1]) : indice + 1;
    const tituloLimpo = tituloBruto
      .replace(/^cl[aá]usula\s+\d+\s*[—–-]\s*/i, "")
      .trim();

    clausulas.push({
      id: `clausula-${numero}`,
      numero,
      titulo: tituloLimpo || tituloBruto || `Cláusula ${numero}`,
      conteudo_markdown: corpoFinal,
      resumo_leigo: `Cláusula ${numero}: ${tituloLimpo || tituloBruto || "disposição contratual"}.`,
    });
  });

  return {
    preambuloMarkdown,
    clausulas,
    blocoAssinaturasMarkdown,
  };
}

function extrairMensagemErro(err: unknown): string {
  if (err instanceof ErroApiIa) {
    return err.message;
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return "Não foi possível completar a operação de IA. Tente novamente.";
}

function extrairTokensTotais(usage?: UsoTokensIa): number | undefined {
  if (!usage) return undefined;
  return usage.tokens_total ?? usage.total_tokens ?? usage.totalTokenCount;
}

export function useContratoIa(opcoes: OpcoesUseContratoIa = {}) {
  const estruturaInicial = useMemo(() => {
    if (!opcoes.markdownInicial?.trim()) return null;
    const extraido = extrairEstruturaDeMarkdown(opcoes.markdownInicial);
    return extraido.clausulas.length > 0 ? extraido : null;
  }, [opcoes.markdownInicial]);

  const [fase, setFase] = useState<FaseAssistenteContrato>(
    estruturaInicial ? "refinamento" : "entrevista"
  );
  const [tom, setTom] = useState<PerfilContratoIa>(
    opcoes.perfilInicial ?? "equilibrado"
  );

  // Estado da entrevista (9 blocos)
  const [perguntaAtual, setPerguntaAtual] =
    useState<SaidaEntrevistaContrato | null>(null);
  const [respostasEntrevista, setRespostasEntrevista] = useState<
    Record<string, string>
  >({});
  const [historicoEntrevista, setHistoricoEntrevista] = useState<
    TurnoHistoricoEntrevista[]
  >([]);
  const [resumosParciais, setResumosParciais] = useState<
    ResumoBlocoEntrevista[]
  >([]);
  const [carregandoEntrevista, setCarregandoEntrevista] = useState(false);
  const [erroEntrevista, setErroEntrevista] = useState<string | null>(null);

  // Estado da geração / streaming SSE
  const [statusStream, setStatusStream] = useState<string>(
    "Preparando minuta contratual..."
  );
  const [textoStream, setTextoStream] = useState<string>("");
  const [erroGeracao, setErroGeracao] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Estado do contrato estruturado
  const [titulo, setTitulo] = useState<string>(
    opcoes.tituloInicial?.trim() || "Contrato de Prestação de Serviços"
  );
  const [preambuloMarkdown, setPreambuloMarkdown] = useState<string>(
    estruturaInicial?.preambuloMarkdown ?? ""
  );
  const [clausulas, setClausulas] = useState<ClausulaContratoIa[]>(
    estruturaInicial?.clausulas ?? []
  );
  const [blocoAssinaturasMarkdown, setBlocoAssinaturasMarkdown] =
    useState<string>(estruturaInicial?.blocoAssinaturasMarkdown ?? "");
  const [markdownManual, setMarkdownManual] = useState<string | null>(null);
  const [variaveisUtilizadas, setVariaveisUtilizadas] = useState<string[]>([]);
  const [checklistRevisao, setChecklistRevisao] = useState<string[]>([]);
  const [avisoLegal, setAvisoLegal] = useState<string>(
    AVISO_LEGAL_CONTRATO_PADRAO
  );
  const [metadadosIa, setMetadadosIa] = useState<MetadadosContratoIa | null>(
    null
  );

  // Estado do refinamento conversacional + undo
  const [mensagensRefinamento, setMensagensRefinamento] = useState<
    MensagemRefinamentoContrato[]
  >([]);
  const [clausulaAlvoId, setClausulaAlvoId] = useState<string | null>(null);
  const [alertaRiscoAtivo, setAlertaRiscoAtivo] = useState<string | null>(null);
  const [pilhaUndo, setPilhaUndo] = useState<SnapshotContratoIa[]>([]);
  const [refinando, setRefinando] = useState(false);
  const [erroRefinamento, setErroRefinamento] = useState<string | null>(null);

  // Cache em memória para explicações de cláusulas ("🔍 Entenda")
  const cacheExplicacoesRef = useRef<Map<string, SaidaExplicarClausula>>(
    new Map()
  );

  const markdownCompleto = useMemo(() => {
    if (markdownManual !== null) {
      return markdownManual;
    }
    if (clausulas.length === 0 && !preambuloMarkdown.trim()) {
      return "";
    }
    return montarMarkdownContrato({
      titulo,
      preambuloMarkdown,
      clausulas,
      blocoAssinaturasMarkdown,
    });
  }, [
    markdownManual,
    titulo,
    preambuloMarkdown,
    clausulas,
    blocoAssinaturasMarkdown,
  ]);

  const iniciarEntrevista = useCallback(
    async () => {
      setCarregandoEntrevista(true);
      setErroEntrevista(null);

      try {
        const payload: EntradaEntrevistaContrato = {
          bloco_atual: BLOCOS_ENTREVISTA_CONTRATO[0],
          respostas_parciais: {},
          historico: [],
          contexto_projeto: opcoes.contextoProjeto,
        };

        const resposta = await chamarApiIa<
          EntradaEntrevistaContrato,
          SaidaEntrevistaContrato
        >(ROTAS_API_IA.CONTRATO_ENTREVISTA, payload);

        setPerguntaAtual(resposta);
        setFase("entrevista");
        return resposta;
      } catch (err) {
        const mensagem = extrairMensagemErro(err);
        setErroEntrevista(mensagem);
        return null;
      } finally {
        setCarregandoEntrevista(false);
      }
    },
    [opcoes.contextoProjeto]
  );

  const responderBloco = useCallback(
    async (respostaUsuario: string) => {
      const textoLimpo = respostaUsuario.trim();
      if (!textoLimpo || !perguntaAtual) return null;

      setCarregandoEntrevista(true);
      setErroEntrevista(null);

      const blocoAtual = perguntaAtual.bloco;
      const novasRespostas: Record<string, string> = {
        ...respostasEntrevista,
        [blocoAtual]: textoLimpo,
      };
      const novosTurnos: TurnoHistoricoEntrevista[] = [
        ...(perguntaAtual.pergunta.trim()
          ? [
              {
                papel: "assistente" as const,
                bloco: blocoAtual,
                conteudo: perguntaAtual.pergunta.trim(),
              },
            ]
          : []),
        {
          papel: "usuario" as const,
          bloco: blocoAtual,
          conteudo: textoLimpo,
        },
      ];
      const novoHistorico: TurnoHistoricoEntrevista[] = [
        ...historicoEntrevista,
        ...novosTurnos,
      ].slice(-20);

      setRespostasEntrevista(novasRespostas);
      setHistoricoEntrevista(novoHistorico);

      try {
        const payload: EntradaEntrevistaContrato = {
          bloco_atual: blocoAtual,
          respostas_parciais: novasRespostas,
          resposta_atual: textoLimpo,
          historico: novoHistorico,
          contexto_projeto: opcoes.contextoProjeto,
        };

        const proxima = await chamarApiIa<
          EntradaEntrevistaContrato,
          SaidaEntrevistaContrato
        >(ROTAS_API_IA.CONTRATO_ENTREVISTA, payload);

        if (proxima.resumo_parcial_clausula?.trim()) {
          setResumosParciais((prev) => {
            const semDuplicado = prev.filter((item) => item.bloco !== blocoAtual);
            return [
              ...semDuplicado,
              {
                bloco: blocoAtual,
                resumo: proxima.resumo_parcial_clausula.trim(),
              },
            ];
          });
        }

        setPerguntaAtual(proxima);
        return proxima;
      } catch (err) {
        const mensagem = extrairMensagemErro(err);
        setErroEntrevista(mensagem);
        return null;
      } finally {
        setCarregandoEntrevista(false);
      }
    },
    [
      perguntaAtual,
      respostasEntrevista,
      historicoEntrevista,
      opcoes.contextoProjeto,
    ]
  );

  const gerarContrato = useCallback(
    async (respostasOverride?: Record<string, string>) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const respostasFinais = respostasOverride ?? respostasEntrevista;
      setFase("gerando");
      setErroGeracao(null);
      setTextoStream("");
      setStatusStream("Estruturando cláusulas e variáveis do contrato...");

      const payload: EntradaGerarContrato = {
        respostas_entrevista: respostasFinais,
        tom,
        incluir_variaveis_template: true,
        contexto_projeto: opcoes.contextoProjeto,
      };

      try {
        const resultado = await lerStreamContrato(
          payload,
          {
            onStatus: (mensagem) => {
              setStatusStream(mensagem);
            },
            onDelta: (delta) => {
              setTextoStream((prev) => prev + delta);
            },
            onErro: (erro) => {
              setErroGeracao(erro.mensagem);
            },
          },
          { signal: controller.signal }
        );

        setTitulo(
          resultado.titulo_sugerido?.trim() ||
            "Contrato de Prestação de Serviços"
        );
        setPreambuloMarkdown(resultado.preambulo_markdown ?? "");
        setClausulas(resultado.clausulas ?? []);
        setBlocoAssinaturasMarkdown(resultado.bloco_assinaturas_markdown ?? "");
        setMarkdownManual(null);
        setVariaveisUtilizadas(resultado.variaveis_utilizadas ?? []);
        setChecklistRevisao(resultado.checklist_revisao_humana ?? []);
        setAvisoLegal(
          resultado.aviso_legal?.trim() || AVISO_LEGAL_CONTRATO_PADRAO
        );
        setMetadadosIa({
          modelo: resultado.usage?.modelo,
          tokens_total: extrairTokensTotais(resultado.usage),
          gerado_em: new Date().toISOString(),
          tom,
          respostas_entrevista: respostasFinais,
        });
        setPilhaUndo([]);
        setAlertaRiscoAtivo(null);
        setFase("refinamento");
        return resultado;
      } catch (err) {
        if (err instanceof ErroApiIa && err.cancelado) {
          setFase(clausulas.length > 0 ? "refinamento" : "entrevista");
          return null;
        }
        const mensagem = extrairMensagemErro(err);
        setErroGeracao(mensagem);
        setFase(clausulas.length > 0 ? "refinamento" : "entrevista");
        return null;
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [respostasEntrevista, tom, opcoes.contextoProjeto, clausulas.length]
  );

  const cancelarGeracao = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setFase(clausulas.length > 0 ? "refinamento" : "entrevista");
  }, [clausulas.length]);

  const refinarContrato = useCallback(
    async (instrucao: string, alvoOverride?: string | null) => {
      const instrucaoLimpa = instrucao.trim();
      if (!instrucaoLimpa || clausulas.length === 0) return null;

      const alvoEfetivo =
        alvoOverride !== undefined ? alvoOverride : clausulaAlvoId;

      setRefinando(true);
      setErroRefinamento(null);

      const snapshotAnterior: SnapshotContratoIa = {
        titulo,
        preambuloMarkdown,
        clausulas: clausulas.map((c) => ({ ...c })),
        blocoAssinaturasMarkdown,
        markdownManual,
      };

      const idMsgUsuario = `user-${Date.now()}`;
      setMensagensRefinamento((prev) => [
        ...prev,
        {
          id: idMsgUsuario,
          autor: "usuario",
          texto: instrucaoLimpa,
          clausulaAlvoId: alvoEfetivo,
          criadoEm: new Date().toISOString(),
        },
      ]);

      try {
        const clausulasNormalizadas = clausulas.map((c) => ({
          ...c,
          resumo_leigo:
            c.resumo_leigo.trim() ||
            `Cláusula ${c.numero}: ${c.titulo || "disposição contratual"}.`,
        }));
        const payload: EntradaRefinarContrato = {
          clausulas_atuais: clausulasNormalizadas,
          clausula_alvo_id: alvoEfetivo || undefined,
          instrucao: instrucaoLimpa,
        };

        const resposta = await chamarApiIa<
          EntradaRefinarContrato,
          SaidaRefinarContrato
        >(ROTAS_API_IA.CONTRATO_REFINAR, payload);

        setPilhaUndo((prev) => [...prev, snapshotAnterior]);
        setClausulas(resposta.clausulas_atualizadas);
        setMarkdownManual(null);
        setAlertaRiscoAtivo(resposta.alerta_risco ?? null);

        setMensagensRefinamento((prev) => [
          ...prev,
          {
            id: `ia-${Date.now()}`,
            autor: "ia",
            texto:
              resposta.resumo_alteracoes?.trim() ||
              "Alterações aplicadas às cláusulas do contrato.",
            clausulaAlvoId: alvoEfetivo,
            alertaRisco: resposta.alerta_risco,
            criadoEm: new Date().toISOString(),
          },
        ]);

        return resposta;
      } catch (err) {
        const mensagem = extrairMensagemErro(err);
        setErroRefinamento(mensagem);
        return null;
      } finally {
        setRefinando(false);
      }
    },
    [
      clausulas,
      clausulaAlvoId,
      titulo,
      preambuloMarkdown,
      blocoAssinaturasMarkdown,
      markdownManual,
    ]
  );

  const desfazerRefinamento = useCallback(() => {
    setPilhaUndo((prev) => {
      if (prev.length === 0) return prev;
      const ultimo = prev[prev.length - 1];
      setTitulo(ultimo.titulo);
      setPreambuloMarkdown(ultimo.preambuloMarkdown);
      setClausulas(ultimo.clausulas);
      setBlocoAssinaturasMarkdown(ultimo.blocoAssinaturasMarkdown);
      setMarkdownManual(ultimo.markdownManual);
      setAlertaRiscoAtivo(null);
      return prev.slice(0, -1);
    });
  }, []);

  const explicarClausula = useCallback(
    async (
      entrada: EntradaExplicarClausula
    ): Promise<SaidaExplicarClausula> => {
      const chaveCache = `${entrada.titulo_clausula.trim()}::${entrada.texto_clausula.trim()}::${entrada.duvida_usuario?.trim() ?? ""}`;
      const emCache = cacheExplicacoesRef.current.get(chaveCache);
      if (emCache) {
        return emCache;
      }

      const resultado = await chamarApiIa<
        EntradaExplicarClausula,
        SaidaExplicarClausula
      >(ROTAS_API_IA.CONTRATO_EXPLICAR_CLAUSULA, entrada);

      cacheExplicacoesRef.current.set(chaveCache, resultado);
      return resultado;
    },
    []
  );

  const atualizarMarkdownManual = useCallback((novoMarkdown: string) => {
    setMarkdownManual(novoMarkdown);
  }, []);

  const resetarEntrevista = useCallback(() => {
    abortControllerRef.current?.abort();
    setPerguntaAtual(null);
    setRespostasEntrevista({});
    setHistoricoEntrevista([]);
    setResumosParciais([]);
    setErroEntrevista(null);
    setErroGeracao(null);
    setTextoStream("");
    setFase("entrevista");
  }, []);

  return {
    // Fase & Tom
    fase,
    setFase,
    tom,
    setTom,

    // Entrevista
    perguntaAtual,
    respostasEntrevista,
    historicoEntrevista,
    resumosParciais,
    carregandoEntrevista,
    erroEntrevista,
    iniciarEntrevista,
    responderBloco,
    resetarEntrevista,

    // Geração / Streaming
    gerando: fase === "gerando",
    statusStream,
    textoStream,
    erroGeracao,
    gerarContrato,
    cancelarGeracao,

    // Contrato estruturado
    titulo,
    setTitulo,
    preambuloMarkdown,
    clausulas,
    blocoAssinaturasMarkdown,
    markdownCompleto,
    markdownManual,
    atualizarMarkdownManual,
    variaveisUtilizadas,
    checklistRevisao,
    avisoLegal,
    metadadosIa,

    // Refinamento & Undo
    mensagensRefinamento,
    clausulaAlvoId,
    setClausulaAlvoId,
    alertaRiscoAtivo,
    descartarAlertaRisco: () => setAlertaRiscoAtivo(null),
    refinando,
    erroRefinamento,
    refinarContrato,
    desfazerRefinamento,
    podeDesfazer: pilhaUndo.length > 0,
    totalUndoDisponivel: pilhaUndo.length,

    // Explicação de cláusula com cache
    explicarClausula,
  };
}
