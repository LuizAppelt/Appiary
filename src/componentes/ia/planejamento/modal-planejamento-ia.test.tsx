// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { Projeto, Cliente } from '@/lib/provedor-dados/tipos';
import type { SaidaPlanejarProjeto } from '@/lib/ia/tipos-ia';

// Mocks de Firebase, Auth, Sonner e cliente IA
const mockChamarApiIa = vi.fn();
const mockObterIdToken = vi.fn();

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock('@/lib/autenticacao/provedor-autenticacao', () => ({
  useAuth: () => ({
    user: {
      uid: 'uid-freelancer-1',
      displayName: 'Ana Freelancer',
      email: 'ana@freela.dev',
    },
    usuario: {
      uid: 'uid-freelancer-1',
      displayName: 'Ana Freelancer',
      email: 'ana@freela.dev',
    },
    obterIdToken: mockObterIdToken,
    getIdToken: mockObterIdToken,
  }),
}));

vi.mock('@/lib/ia/cliente-ia', async (importOriginal) => {
  const atual = await importOriginal<typeof import('@/lib/ia/cliente-ia')>();
  return {
    ...atual,
    chamarApiIa: (...args: unknown[]) => mockChamarApiIa(...args),
  };
});

// Mock de Firestore para testar aplicarPlanejamentoIa de forma determinística
const mockBatchSet = vi.fn();
const mockBatchUpdate = vi.fn();
const mockBatchCommit = vi.fn().mockResolvedValue(undefined);
let docIdSeq = 0;

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, nome: string) => ({ __colecao: nome }),
  doc: (alvo: { __colecao?: string } | unknown, colecaoOuId?: string, idExplicito?: string) => {
    if (typeof colecaoOuId === 'string' && typeof idExplicito === 'string') {
      return { id: idExplicito, colecao: colecaoOuId };
    }
    docIdSeq += 1;
    const col = (alvo as { __colecao?: string })?.__colecao ?? 'doc';
    return { id: `${col}-${docIdSeq}`, colecao: col };
  },
  writeBatch: () => ({
    set: mockBatchSet,
    update: mockBatchUpdate,
    commit: mockBatchCommit,
  }),
}));

vi.mock('@/integracoes/firebase/cliente', () => ({
  auth: null,
  db: { __mockDb: true },
  firebaseConfigurado: true,
  obterFirestoreObrigatorio: () => ({ __mockDb: true }),
}));

import { ModalPlanejamentoIA } from './ModalPlanejamentoIA';
import { aplicarPlanejamentoIa } from '@/lib/ia/aplicar-planejamento-ia';

const PROJETO_MOCK: Projeto = {
  id: 'proj-101',
  id_usuario: 'uid-freelancer-1',
  id_cliente: 'cli-1',
  titulo: 'Portal B2B Acme',
  descricao:
    'Desenvolvimento de portal B2B com autenticação, catálogo e checkout PIX.',
  status: 'em_andamento',
  tipo_cobranca: 'fixo',
  valor_total: 6000,
  valor_hora_meta: 150,
  horas_estimadas: 40,
  colunas_config: [
    { id: 'todo', label: 'A Fazer', icon: 'circle-dashed' },
    { id: 'in_progress', label: 'Em Andamento', icon: 'loader' },
    { id: 'completed', label: 'Concluído', icon: 'circle-check' },
  ],
  github_branch_padrao: 'main',
  github_sync_ativo: false,
  github_resumo_cache: {},
  token_portal: 'token_seguro_1234567890',
  portal_ativo: false,
  data_inicio: '2026-12-01',
  data_entrega: '2026-12-30',
  criado_em: '2026-12-01T10:00:00.000Z',
  atualizado_em: '2026-12-01T10:00:00.000Z',
};

const CLIENTE_MOCK: Cliente = {
  id: 'cli-1',
  id_usuario: 'uid-freelancer-1',
  nome: 'Carlos Silva',
  empresa: 'Acme Ltda',
  email: 'carlos@acme.com.br',
  email_lower: 'carlos@acme.com.br',
  status: 'ativo',
  notas: '',
  criado_em: '2026-12-01T10:00:00.000Z',
  atualizado_em: '2026-12-01T10:00:00.000Z',
};

const PLANO_MOCK: SaidaPlanejarProjeto = {
  resumo_executivo:
    'Plano em 2 fases priorizando arquitetura, autenticação e fluxo de checkout.',
  horas_totais_estimadas: 20,
  viabilidade_prazo: {
    status: 'confortavel',
    justificativa: 'Prazo de 30 dias comporta com folga as 20h planejadas.',
  },
  fases: [
    {
      ordem: 1,
      nome: 'Arquitetura & Autenticação',
      objetivo: 'Preparar base e login seguro',
      data_marco_sugerida: '2026-12-10',
      tarefas: [
        {
          titulo: 'Configurar autenticação e perfis',
          descricao: 'Implementar login e controle de sessão.',
          prioridade: 'high',
          complexidade: 'high',
          horas_estimadas: 8,
          data_vencimento: '2026-12-08',
          coluna_inicial: 'todo',
          checklist_titulo: 'Critérios de Entrega',
          subtarefas: ['Fluxo de login', 'Proteção de rotas'],
        },
      ],
    },
    {
      ordem: 2,
      nome: 'Catálogo & Checkout',
      objetivo: 'Entregar jornada de compra PIX',
      data_marco_sugerida: '2026-12-22',
      tarefas: [
        {
          titulo: 'Implementar checkout PIX',
          descricao: 'Tela de pagamento e confirmação.',
          prioridade: 'medium',
          complexidade: 'very-high',
          horas_estimadas: 12,
          data_vencimento: '2026-12-20',
          coluna_inicial: 'todo',
          checklist_titulo: 'Checklist Checkout',
          subtarefas: ['Gerar QR Code PIX', 'Webhook de pagamento'],
        },
      ],
    },
  ],
  riscos_e_premissas: ['Atraso no envio das credenciais do gateway PIX.'],
};

function renderComQuery(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  );
}

describe('ModalPlanejamentoIA e persistência atômica', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    docIdSeq = 0;
    mockObterIdToken.mockResolvedValue('fake-jwt-token');
  });

  afterEach(() => {
    cleanup();
  });

  it('exibe contexto pré-carregado do projeto e valida escopo mínimo', () => {
    renderComQuery(
      <ModalPlanejamentoIA
        aberto={true}
        aoMudarAberto={vi.fn()}
        projeto={PROJETO_MOCK}
        cliente={CLIENTE_MOCK}
      />
    );

    expect(screen.getByText('Planejar Projeto com IA')).toBeTruthy();
    expect(screen.getByText('Portal B2B Acme')).toBeTruthy();
    expect(screen.getByText('Carlos Silva')).toBeTruthy();

    const textareaEscopo = screen.getByLabelText(
      /Escopo e entregáveis do projeto/i
    );
    fireEvent.change(textareaEscopo, { target: { value: 'Curto' } });

    fireEvent.click(
      screen.getByRole('button', { name: /Gerar planejamento com IA/i })
    );

    expect(screen.getByRole('alert').textContent).toContain(
      'pelo menos 10 caracteres'
    );
    expect(mockChamarApiIa).not.toHaveBeenCalled();
  });

  it('gera plano, exibe viabilidade/rentabilidade, permite editar tarefas e aplicar atomicamente', async () => {
    mockChamarApiIa.mockResolvedValueOnce(PLANO_MOCK);
    const aoAplicar = vi.fn();
    const aoMudarAberto = vi.fn();

    renderComQuery(
      <ModalPlanejamentoIA
        aberto={true}
        aoMudarAberto={aoMudarAberto}
        projeto={PROJETO_MOCK}
        cliente={CLIENTE_MOCK}
        aoAplicar={aoAplicar}
      />
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Gerar planejamento com IA/i })
    );

    // Aguarda renderização do preview
    await waitFor(() => {
      expect(screen.getByText(/Resumo Executivo Sugerido/i)).toBeTruthy();
    });

    // Verifica Radar de Rentabilidade projetado (R$ 6.000 / 20h = R$ 300,00/h)
    expect(screen.getByText(/Rentabilidade Saudável/i)).toBeTruthy();
    expect(screen.getByText(/R\$ 300,00\/h/)).toBeTruthy();
    expect(screen.getByText(/Prazo Confortável/i)).toBeTruthy();

    // Edita título da primeira tarefa no preview
    const inputTitulo1 = screen.getByDisplayValue(
      'Configurar autenticação e perfis'
    );
    fireEvent.change(inputTitulo1, {
      target: { value: 'Configurar Firebase Auth e perfis' },
    });

    // Aplica o planejamento no Firestore
    fireEvent.click(
      screen.getByRole('button', { name: /Aplicar no Projeto \(2 tarefas\)/i })
    );

    await waitFor(() => {
      expect(mockBatchCommit).toHaveBeenCalledTimes(1);
    });

    expect(aoAplicar).toHaveBeenCalledWith(
      expect.objectContaining({
        cartoesCriados: 2,
        checklistsCriados: 2,
        itensCriados: 4,
        horasTotaisAplicadas: 20,
      })
    );
    expect(aoMudarAberto).toHaveBeenCalledWith(false);
  });

  it('permite cancelar a geração em andamento via AbortController', async () => {
    let signalCapturado: AbortSignal | undefined;
    mockChamarApiIa.mockImplementationOnce(
      (_rota: string, _payload: unknown, opcoes?: { signal?: AbortSignal }) => {
        signalCapturado = opcoes?.signal;
        return new Promise((_resolve, reject) => {
          opcoes?.signal?.addEventListener('abort', () => {
            const err = new DOMException('Abortado', 'AbortError');
            reject(err);
          });
        });
      }
    );

    renderComQuery(
      <ModalPlanejamentoIA
        aberto={true}
        aoMudarAberto={vi.fn()}
        projeto={PROJETO_MOCK}
        cliente={CLIENTE_MOCK}
      />
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Gerar planejamento com IA/i })
    );

    await waitFor(() => {
      expect(screen.getByRole('status')).toBeTruthy();
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Cancelar geração/i })
    );

    expect(signalCapturado?.aborted).toBe(true);
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Gerar planejamento com IA/i })
      ).toBeTruthy();
    });
  });

  it('aplicarPlanejamentoIa grava cartoes (origem=ia), checklists, itens, projeto e log IA_PLANEJAMENTO aderentes às rules', async () => {
    const resultado = await aplicarPlanejamentoIa({
      idProjeto: 'proj-101',
      tituloProjeto: 'Portal B2B Acme',
      fases: PLANO_MOCK.fases,
      colunasProjeto: PROJETO_MOCK.colunas_config,
      atualizarHorasProjeto: true,
      horasExistentesProjeto: 10,
      usuario: {
        uid: 'uid-freelancer-1',
        nome: 'Ana Freelancer',
        email: 'ana@freela.dev',
      },
    });

    expect(resultado.cartoesCriados).toBe(2);
    expect(resultado.checklistsCriados).toBe(2);
    expect(resultado.itensCriados).toBe(4);
    expect(resultado.horasTotaisAplicadas).toBe(20);
    expect(mockBatchCommit).toHaveBeenCalledTimes(1);

    // Verifica cartões criados com origem: 'ia'
    const cartoesSet = mockBatchSet.mock.calls.filter(
      ([ref]) => ref.colecao === 'cartoes'
    );
    expect(cartoesSet).toHaveLength(2);
    for (const [, data] of cartoesSet) {
      expect(data.origem).toBe('ia');
      expect(data.id_usuario).toBe('uid-freelancer-1');
      expect(data.id_projeto).toBe('proj-101');
      expect(data.fora_escopo).toBe(false);
    }

    // Verifica atualização de projetos.horas_estimadas (10 + 20 = 30)
    expect(mockBatchUpdate).toHaveBeenCalledTimes(1);
    const [refProj, patchProj] = mockBatchUpdate.mock.calls[0];
    expect(refProj.colecao).toBe('projetos');
    expect(refProj.id).toBe('proj-101');
    expect(patchProj.horas_estimadas).toBe(30);

    // Verifica log de auditoria IA_PLANEJAMENTO
    const logsSet = mockBatchSet.mock.calls.filter(
      ([ref]) => ref.colecao === 'logs_auditoria'
    );
    expect(logsSet).toHaveLength(1);
    const [, logData] = logsSet[0];
    expect(logData.entidade).toBe('IA');
    expect(logData.acao).toBe('IA_PLANEJAMENTO');
    expect(logData.id_usuario).toBe('uid-freelancer-1');
    expect(logData.entidade_id).toBe('proj-101');
  });
});
