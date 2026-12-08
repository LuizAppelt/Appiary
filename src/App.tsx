import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from '@/lib/autenticacao/provedor-autenticacao';
import { AppData } from '@/lib/provedor-dados';
import { LayoutApp } from '@/componentes/layout/layout-app';

// Lazy loading das páginas para divisão de bundle (Code-Splitting)
const PaginaAutenticacao = lazy(() => import('@/paginas/autenticacao'));
const RetornoOAuth = lazy(() => import('@/paginas/autenticacao/retorno-oauth'));
const PaginaDashboard = lazy(() => import('@/paginas/dashboard'));
const PaginaClientes = lazy(() => import('@/paginas/clientes/pagina-clientes'));
const PaginaDetalheCliente = lazy(() => import('@/paginas/clientes/pagina-detalhe-cliente'));
const PaginaProjetos = lazy(() => import('@/paginas/projetos/pagina-projetos'));
const PaginaHubProjeto = lazy(() => import('@/paginas/projetos/pagina-hub-projeto'));
const PaginaQuadro = lazy(() => import('@/paginas/quadro'));
const DetalhesCartaoPagina = lazy(() =>
  import('@/paginas/quadro/componentes/detalhes-cartao-pagina').then((m) => ({
    default: m.PaginaDetalhesCartao,
  }))
);
const PaginaContratos = lazy(() => import('@/paginas/contratos/pagina-contratos'));
const PaginaEditorContrato = lazy(() => import('@/paginas/contratos/pagina-editor-contrato'));
const PaginaTemplates = lazy(() => import('@/paginas/templates/pagina-templates'));
const PaginaLogs = lazy(() => import('@/paginas/logs'));
const PaginaConfiguracoes = lazy(() => import('@/paginas/configuracoes'));
const PaginaNaoEncontrada = lazy(() => import('@/paginas/nao-encontrado'));

const clienteConsulta = new QueryClient();

function CarregandoFallback() {
  return (
    <div className="flex h-dvh items-center justify-center bg-background">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
    </div>
  );
}

function RedirecionamentoInicial() {
  const { usuario, carregando } = useAuth();
  if (carregando) {
    return <CarregandoFallback />;
  }
  return usuario ? <Navigate to="/dashboard" replace /> : <Navigate to="/auth" replace />;
}

// Layout que mantém o Provedor de Dados (Firestore onSnapshot) persistentemente montado entre as rotas protegidas
function LayoutAutenticado() {
  const { usuario, carregando } = useAuth();

  if (carregando) {
    return <CarregandoFallback />;
  }

  if (!usuario) {
    return <Navigate to="/auth" replace />;
  }

  return (
    <AppData>
      <LayoutApp>
        <Outlet />
      </LayoutApp>
    </AppData>
  );
}

export function RotasApp() {
  return (
    <Suspense fallback={<CarregandoFallback />}>
      <Routes>
        {/* Rota inicial */}
        <Route path="/" element={<RedirecionamentoInicial />} />
        <Route path="/auth" element={<PaginaAutenticacao />} />

        {/* Retorno OAuth gerenciado para Google */}
        <Route path="/auth/callback" element={<RetornoOAuth />} />

        {/* Rotas protegidas envolvidas no Provedor de Dados persistente e LayoutApp */}
        <Route element={<LayoutAutenticado />}>
          <Route path="/dashboard" element={<PaginaDashboard />} />
          <Route path="/clientes" element={<PaginaClientes />} />
          <Route path="/clientes/:clienteId" element={<PaginaDetalheCliente />} />
          <Route path="/projetos" element={<PaginaProjetos />} />
          <Route path="/projetos/:projetoId" element={<PaginaHubProjeto />} />
          <Route path="/board" element={<PaginaQuadro />} />
          <Route
            path="/board/:cardId"
            element={<DetalhesCartaoPagina caminhoBase="/board" basePath="/board" />}
          />
          <Route path="/contratos" element={<PaginaContratos />} />
          <Route path="/contratos/novo" element={<PaginaEditorContrato />} />
          <Route path="/contratos/:contratoId" element={<PaginaEditorContrato />} />
          <Route path="/templates" element={<PaginaTemplates />} />
          <Route path="/logs" element={<PaginaLogs />} />
          <Route path="/settings" element={<PaginaConfiguracoes />} />
        </Route>

        <Route path="*" element={<PaginaNaoEncontrada />} />
      </Routes>
    </Suspense>
  );
}

const App = () => (
  <QueryClientProvider client={clienteConsulta}>
    <AuthProvider>
      <BrowserRouter>
        <RotasApp />
      </BrowserRouter>
      <Toaster
        position="bottom-right"
        richColors
        closeButton
        toastOptions={{
          style: {
            background: 'var(--color-popover)',
            color: 'var(--color-popover-foreground)',
            border: 'none',
            boxShadow: 'var(--shadow-popover)',
            borderRadius: 'var(--radius)',
            fontFamily: 'inherit',
          },
        }}
      />
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
