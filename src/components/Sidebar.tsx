import {
  Award,
  BookOpen,
  Calendar,
  Clock,
  FolderOpen,
  GraduationCap,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
} from 'lucide-react';
import type { NavItem, NavView } from '../types';
import logoApp_mini from '../assets/logoApp_mini.png';
import logoApp from '../assets/logoApp.png';
import logo from '../assets/logoApp_Og.png'


export const NAV_ITEMS: NavItem[] = [
  {
    id: 'explorer',
    label: 'Explorador',
    description: 'Carpetas y archivos por materia',
  },
  {
    id: 'notes',
    label: 'Apuntes',
    description: 'Cuaderno digital y exportación PDF',
  },
  {
    id: 'grades',
    label: 'Notas',
    description: 'Evaluaciones por cortes (UGMA)',
  },
  {
    id: 'calendar',
    label: 'Calendario',
    description: 'Fechas de exámenes y entregas',
  },
  {
    id: 'schedule',
    label: 'Horarios',
    description: 'Bloques semanales de clases',
  },
];

const NAV_ICONS: Record<NavView, typeof FolderOpen> = {
  explorer: FolderOpen,
  notes: BookOpen,
  grades: Award,
  calendar: Calendar,
  schedule: Clock,
};

interface SidebarProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  dbReady: boolean;
  dbError: string | null;
  isDark: boolean;
  onToggleDark: () => void;
}

export function Sidebar({
  activeView,
  onSelectView,
  collapsed,
  onToggleCollapse,
  dbReady,
  dbError,
  isDark,
  onToggleDark,
}: SidebarProps) {
  return (
    <aside
      className={`flex h-full shrink-0 flex-col border-r border-zinc-200/90 bg-[#FBFBFA] text-zinc-700 transition-[width] duration-200 dark:border-zinc-800/90 dark:bg-[#111114] dark:text-zinc-300 ${
        collapsed ? 'w-[60px]' : 'w-[224px]'
      }`}
    >
      {/* Top window horizon aligned to 52px */}
      <div
        className={`flex h-[52px] shrink-0 items-center border-b border-zinc-200/90 dark:border-zinc-800/90 ${
          collapsed ? 'justify-center px-2' : 'justify-between px-3.5'
        }`}
      >
        {!collapsed && (
  <div className="flex items-center gap-2.5 overflow-hidden">
    <img
      src={logo}
      alt="UniDesk"
      className="h-8 w-8 shrink-0 object-contain dark:drop-shadow-[0_0_1px_rgba(255,255,255,0.25)]"
    />
    <span className="truncate text-[13px] font-semibold tracking-[-0.015em] text-zinc-900 dark:text-zinc-100">
      UniDesk
    </span>
  </div>
)}

        <button
          type="button"
          onClick={onToggleCollapse}
          title={collapsed ? 'Expandir barra lateral' : 'Colapsar barra lateral'}
          aria-label={collapsed ? 'Expandir barra lateral' : 'Colapsar barra lateral'}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Clean navigation stack without AI uppercase kickers */}
      <nav className="flex-1 space-y-0.5 p-2" aria-label="Navegación principal">
        {NAV_ITEMS.map((item) => {
          const Icon = NAV_ICONS[item.id];
          const isActive = activeView === item.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              title={collapsed ? item.label : item.description}
              className={`group flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none ${
                isActive
                  ? 'bg-zinc-900/[0.06] font-medium text-zinc-950 dark:bg-white/[0.08] dark:text-white'
                  : 'font-normal text-zinc-600 hover:bg-zinc-900/[0.035] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[0.04] dark:hover:text-zinc-200'
              } ${collapsed ? 'justify-center px-0' : ''}`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 transition-colors ${
                  isActive
                    ? 'text-zinc-900 dark:text-white'
                    : 'text-zinc-400 group-hover:text-zinc-700 dark:text-zinc-500 dark:group-hover:text-zinc-300'
                }`}
              />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Bottom status bar */}
      <div
        className={`flex border-t border-zinc-200/90 p-2 dark:border-zinc-800/90 ${
          collapsed ? 'flex-col items-center gap-1.5' : 'items-center gap-1.5'
        }`}
      >
        <div
          title={
            dbError
              ? `Error SQLite: ${dbError}`
              : dbReady
                ? 'unidesk.db conectado'
                : 'Conectando a unidesk.db...'
          }
          className={`flex h-8 items-center gap-2 rounded-md border border-zinc-200/80 bg-white text-xs dark:border-zinc-800 dark:bg-[#17171B] ${
            collapsed ? 'w-8 justify-center' : 'min-w-0 flex-1 px-2.5'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
              dbError
                ? 'bg-amber-500'
                : dbReady
                  ? 'bg-emerald-500'
                  : 'bg-zinc-400'
            }`}
          />
          {!collapsed && (
            <span className="truncate font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
              unidesk.db
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleDark}
          title={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-zinc-200/80 bg-white text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-800 dark:bg-[#17171B] dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>
      </div>
    </aside>
  );
}