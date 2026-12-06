import {
  IconLayoutDashboard,
  IconUsers,
  IconBriefcase,
  IconLayoutKanban,
  IconFileDescription,
  IconTemplate,
  IconHistory,
  IconSettings,
} from '@tabler/icons-react';

export interface ItemNavegacaoSidebar {
  label: string;
  path: string;
  icon: typeof IconLayoutDashboard;
  grupo: 'gestao' | 'sistema';
}

export const ITENS_SIDEBAR_FMS: readonly ItemNavegacaoSidebar[] = [
  { label: 'Dashboard', path: '/dashboard', icon: IconLayoutDashboard, grupo: 'gestao' },
  { label: 'Clientes', path: '/clientes', icon: IconUsers, grupo: 'gestao' },
  { label: 'Projetos', path: '/projetos', icon: IconBriefcase, grupo: 'gestao' },
  { label: 'Tarefas', path: '/board', icon: IconLayoutKanban, grupo: 'gestao' },
  { label: 'Contratos', path: '/contratos', icon: IconFileDescription, grupo: 'gestao' },
  { label: 'Templates', path: '/templates', icon: IconTemplate, grupo: 'gestao' },
  { label: 'Auditoria', path: '/logs', icon: IconHistory, grupo: 'sistema' },
  { label: 'Configurações', path: '/settings', icon: IconSettings, grupo: 'sistema' },
];
