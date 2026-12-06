import { Link, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  IconLogout,
  IconSun,
  IconMoon,
  IconDeviceDesktop,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconX,
} from '@tabler/icons-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/componentes/ui/avatar';
import { Button } from '@/componentes/base/botao';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/componentes/ui/menu-suspenso';
import { useDataProvider } from '@/lib/provedor-dados';
import { useAuth } from '@/lib/autenticacao/provedor-autenticacao';
import { cn } from '@/lib/utilitarios';
import type { Tema } from '@/tipos/quadro';
import { ITENS_SIDEBAR_FMS } from './itens-navegacao';

export interface SidebarNavegacaoProps {
  colapsada?: boolean;
  aoAlternarColapso?: () => void;
  modoMobile?: boolean;
  aoFecharMobile?: () => void;
}

export function SidebarNavegacao({
  colapsada = false,
  aoAlternarColapso,
  modoMobile = false,
  aoFecharMobile,
}: SidebarNavegacaoProps) {
  const localizacao = useLocation();
  const { signOut, usuario } = useAuth();
  const clienteConsulta = useQueryClient();
  const { useCurrentUser, useUpdateTheme } = useDataProvider();
  const { data: usuarioAtual } = useCurrentUser();
  const { mutate: atualizarTema } = useUpdateTheme();

  const compacto = colapsada && !modoMobile;
  const temaAtual: Tema = usuarioAtual?.theme ?? 'system';

  const nomeExibicao =
    usuarioAtual?.nome_completo ||
    usuarioAtual?.full_name ||
    usuario?.displayName ||
    usuario?.email?.split('@')[0] ||
    'Freelancer';
  const emailExibicao = usuarioAtual?.email || usuario?.email || '';
  const iniciais =
    usuarioAtual?.iniciais ||
    usuarioAtual?.initials ||
    nomeExibicao.slice(0, 2).toUpperCase();
  const avatarUrl = usuarioAtual?.url_avatar || usuarioAtual?.avatar_url || usuario?.photoURL || undefined;

  const rotaEstaAtiva = (path: string) => {
    if (localizacao.pathname === path) return true;
    return localizacao.pathname.startsWith(`${path}/`);
  };

  const lidarComSair = async () => {
    try {
      await signOut();
    } finally {
      clienteConsulta.clear();
      window.location.href = '/auth';
    }
  };

  const itensGestao = ITENS_SIDEBAR_FMS.filter((item) => item.grupo === 'gestao');
  const itensSistema = ITENS_SIDEBAR_FMS.filter((item) => item.grupo === 'sistema');

  return (
    <aside
      className={cn(
        modoMobile ? 'fms-drawer-panel' : 'fms-sidebar-desktop',
        compacto && 'colapsada'
      )}
      aria-label="Navegação principal"
    >
      {/* Cabeçalho da Marca */}
      <div className="fms-sidebar-header">
        <Link
          to="/dashboard"
          className="fms-sidebar-brand"
          onClick={aoFecharMobile}
          title="SGDI Freela — Gestão Freelance"
        >
          <span className="fms-sidebar-logo" aria-hidden="true">
            SF
          </span>
          {!compacto && (
            <span className="fms-sidebar-brand-text">
              <span className="fms-sidebar-brand-title">SGDI Freela</span>
              <span className="fms-sidebar-brand-sub">Workspace FMS</span>
            </span>
          )}
        </Link>

        {modoMobile ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={aoFecharMobile}
            aria-label="Fechar menu"
          >
            <IconX className="size-4" />
          </Button>
        ) : (
          aoAlternarColapso && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={aoAlternarColapso}
              aria-label={compacto ? 'Expandir barra lateral' : 'Recolher barra lateral'}
              title={compacto ? 'Expandir barra lateral' : 'Recolher barra lateral'}
              className="h-8 w-8 shrink-0"
            >
              {compacto ? (
                <IconLayoutSidebarLeftExpand className="size-4" />
              ) : (
                <IconLayoutSidebarLeftCollapse className="size-4" />
              )}
            </Button>
          )
        )}
      </div>

      {/* Links de Navegação */}
      <nav className="fms-sidebar-nav">
        {!compacto && <div className="fms-sidebar-section-label">Gestão</div>}
        {itensGestao.map((item) => {
          const ativo = rotaEstaAtiva(item.path);
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={aoFecharMobile}
              title={compacto ? item.label : undefined}
              className={cn(
                'fms-sidebar-link',
                ativo && 'ativo',
                compacto && 'centralizado'
              )}
            >
              <item.icon className="size-4 shrink-0" />
              {!compacto && <span>{item.label}</span>}
            </Link>
          );
        })}

        {!compacto && <div className="fms-sidebar-section-label mt-3">Sistema</div>}
        {itensSistema.map((item) => {
          const ativo = rotaEstaAtiva(item.path);
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={aoFecharMobile}
              title={compacto ? item.label : undefined}
              className={cn(
                'fms-sidebar-link',
                ativo && 'ativo',
                compacto && 'centralizado'
              )}
            >
              <item.icon className="size-4 shrink-0" />
              {!compacto && <span>{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      {/* Rodapé: Usuário, Tema e Sair */}
      <div className="fms-sidebar-footer">
        <div
          className={cn('fms-sidebar-user', compacto && 'justify-center px-0')}
          title={compacto ? `${nomeExibicao} (${emailExibicao})` : undefined}
        >
          <Avatar className="h-8 w-8 shrink-0 border border-border">
            {avatarUrl && <AvatarImage src={avatarUrl} alt={nomeExibicao} />}
            <AvatarFallback className="text-xs font-semibold bg-primary/10 text-primary">
              {iniciais}
            </AvatarFallback>
          </Avatar>
          {!compacto && (
            <div className="fms-sidebar-user-info">
              <span className="fms-sidebar-user-name">{nomeExibicao}</span>
              {emailExibicao && (
                <span className="fms-sidebar-user-email">{emailExibicao}</span>
              )}
            </div>
          )}
        </div>

        <div className={cn('fms-sidebar-footer-actions', compacto && 'colapsada')}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={cn(compacto ? 'w-9 px-0' : 'flex-1 justify-start gap-2')}
                title="Alterar tema"
              >
                {temaAtual === 'dark' ? (
                  <IconMoon className="size-4 text-sky-400" />
                ) : temaAtual === 'light' ? (
                  <IconSun className="size-4 text-amber-500" />
                ) : (
                  <IconDeviceDesktop className="size-4 text-muted-foreground" />
                )}
                {!compacto && (
                  <span className="text-xs">
                    {temaAtual === 'dark'
                      ? 'Escuro'
                      : temaAtual === 'light'
                      ? 'Claro'
                      : 'Sistema'}
                  </span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-36">
              <DropdownMenuItem onClick={() => atualizarTema('light')} className="gap-2">
                <IconSun className="size-4 text-amber-500" />
                Claro
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => atualizarTema('dark')} className="gap-2">
                <IconMoon className="size-4 text-sky-400" />
                Escuro
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => atualizarTema('system')} className="gap-2">
                <IconDeviceDesktop className="size-4 text-muted-foreground" />
                Sistema
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={lidarComSair}
            title="Sair da conta"
            className={cn(
              'text-destructive hover:text-destructive',
              compacto ? 'w-9 px-0' : 'gap-1.5'
            )}
          >
            <IconLogout className="size-4" />
            {!compacto && <span className="text-xs">Sair</span>}
          </Button>
        </div>
      </div>
    </aside>
  );
}
