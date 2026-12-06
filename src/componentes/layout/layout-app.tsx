import { useEffect, useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { IconMenu2 } from '@tabler/icons-react';
import { Button } from '@/componentes/base/botao';
import { SidebarNavegacao } from './sidebar-navegacao';
import { ITENS_SIDEBAR_FMS } from './itens-navegacao';
import './layout-app.css';

const CHAVE_STORAGE_SIDEBAR = 'sgdi-fms-sidebar-colapsada-v1';

export function LayoutApp({ children }: { children?: ReactNode }) {
  const localizacao = useLocation();
  const [colapsada, setColapsada] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CHAVE_STORAGE_SIDEBAR) === '1';
    } catch {
      return false;
    }
  });
  const [drawerMobileAberto, setDrawerMobileAberto] = useState(false);

  useEffect(() => {
    setDrawerMobileAberto(false);
  }, [localizacao.pathname]);

  const alternarColapso = () => {
    setColapsada((anterior) => {
      const proximo = !anterior;
      try {
        localStorage.setItem(CHAVE_STORAGE_SIDEBAR, proximo ? '1' : '0');
      } catch {
        /* ignore */
      }
      return proximo;
    });
  };

  const itemAtual = ITENS_SIDEBAR_FMS.find(
    (item) =>
      localizacao.pathname === item.path ||
      localizacao.pathname.startsWith(`${item.path}/`)
  );

  return (
    <div className="fms-layout-root">
      {/* Sidebar Desktop */}
      <SidebarNavegacao
        colapsada={colapsada}
        aoAlternarColapso={alternarColapso}
      />

      {/* Drawer Mobile */}
      {drawerMobileAberto && (
        <>
          <div
            className="fms-drawer-overlay"
            onClick={() => setDrawerMobileAberto(false)}
            aria-hidden="true"
          />
          <SidebarNavegacao
            modoMobile
            aoFecharMobile={() => setDrawerMobileAberto(false)}
          />
        </>
      )}

      {/* Área Principal */}
      <div className="fms-main-wrapper">
        {/* Barra Superior Compacta em Mobile */}
        <header className="fms-mobile-topbar">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setDrawerMobileAberto(true)}
              aria-label="Abrir menu de navegação"
            >
              <IconMenu2 className="size-5" />
            </Button>
            <Link
              to="/dashboard"
              className="flex items-center gap-2 text-sm font-semibold text-foreground truncate"
            >
              <span className="fms-sidebar-logo" style={{ width: '1.625rem', height: '1.625rem', fontSize: '0.75rem' }}>
                SF
              </span>
              <span className="truncate">{itemAtual?.label ?? 'SGDI Freela'}</span>
            </Link>
          </div>
        </header>

        <main className="fms-main-content">{children ?? <Outlet />}</main>
      </div>
    </div>
  );
}
