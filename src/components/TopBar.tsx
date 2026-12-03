import { GraduationCap, Moon, Sun } from 'lucide-react';
import { UNIVERSITIES, type UniversityConfig, type UniversityId } from '../types';

interface TopBarProps {
  university: UniversityConfig;
  onChangeUniversity: (id: UniversityId) => void;
  isDark: boolean;
  onToggleDark: () => void;
}

export function TopBar({
  university,
  onChangeUniversity,
  isDark,
  onToggleDark,
}: TopBarProps) {
  return (
    <header className="flex h-11 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span className="font-semibold text-slate-700 dark:text-slate-200">
          UniDesk
        </span>
        <span>·</span>
        <span>
          Escala {university.minScore}-{university.maxScore} (Mín.{' '}
          {university.passingScore})
        </span>
      </div>

      <div className="flex items-center gap-2.5">
        {/* University selector */}
        <label className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-500">
          <GraduationCap className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
          <span className="hidden sm:inline text-slate-500 dark:text-slate-400">
            Universidad:
          </span>
          <select
            value={university.id}
            onChange={(e) => onChangeUniversity(e.target.value as UniversityId)}
            aria-label="Seleccionar universidad"
            className="cursor-pointer bg-transparent font-semibold text-slate-900 focus:outline-none dark:text-slate-100"
          >
            {UNIVERSITIES.map((u) => (
              <option
                key={u.id}
                value={u.id}
                className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100"
              >
                {u.name} ({u.minScore}-{u.maxScore})
              </option>
            ))}
          </select>
        </label>

        {/* Dark mode toggle */}
        <button
          type="button"
          onClick={onToggleDark}
          aria-label={isDark ? 'Activar modo claro' : 'Activar modo oscuro'}
          title={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-400 dark:hover:bg-slate-700 dark:hover:text-amber-300"
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>
    </header>
  );
}
