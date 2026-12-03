import { useEffect, useState } from 'react';
import './App.css';
import { Sidebar } from './components';
import {
  useDarkMode,
  useDatabaseStatus,
  useSubjects,
  useUniDeskWorkspace,
  useUniversity,
} from './hooks';
import {
  CalendarPage,
  ExplorerPage,
  GradesPage,
  NotesPage,
  SchedulePage,
} from './pages';
import { checkAndSendDueNotifications } from './services';
import type { NavView } from './types';

function App() {
  const [activeView, setActiveView] = useState<NavView>('explorer');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const dbStatus = useDatabaseStatus();
  const { subjects, refresh, addSubject, removeSubject } = useSubjects();
  const { rootPath, initError, syncWorkspace } = useUniDeskWorkspace(subjects);
  const { university } = useUniversity();
  const { isDark, toggleDark } = useDarkMode();

  useEffect(() => {
    if (!dbStatus.ready) return;

    void checkAndSendDueNotifications();
    const intervalId = window.setInterval(() => {
      void checkAndSendDueNotifications();
    }, 3_600_000);

    return () => window.clearInterval(intervalId);
  }, [dbStatus.ready]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#F7F7F6] text-zinc-900 selection:bg-zinc-900 selection:text-white dark:bg-[#0C0C0E] dark:text-zinc-100 dark:selection:bg-zinc-100 dark:selection:text-zinc-950">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        dbReady={dbStatus.ready}
        dbError={dbStatus.error}
        isDark={isDark}
        onToggleDark={toggleDark}
      />

      <main className="min-w-0 flex-1 overflow-hidden">
        {activeView === 'explorer' && (
          <ExplorerPage
            subjects={subjects}
            rootPath={rootPath}
            workspaceError={initError}
            onRefreshSubjects={refresh}
            onSyncWorkspace={syncWorkspace}
          />
        )}
        {activeView === 'notes' && (
          <NotesPage subjects={subjects} rootPath={rootPath} />
        )}
        {activeView === 'grades' && (
          <GradesPage
            subjects={subjects}
            university={university}
            onAddSubject={addSubject}
            onRemoveSubject={removeSubject}
          />
        )}
        {activeView === 'calendar' && <CalendarPage subjects={subjects} />}
        {activeView === 'schedule' && <SchedulePage subjects={subjects} />}
      </main>
    </div>
  );
}

export default App;