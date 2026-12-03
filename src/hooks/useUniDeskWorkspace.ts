import { useCallback, useEffect, useState } from 'react';
import {
  ensureSubjectDirectories,
  ensureUniDeskRoot,
} from '../services';
import type { Subject } from '../types';

/**
 * Ensures `Documents/UniDesk_Archivos` exists on app startup and keeps
 * semester/subject folders synchronized whenever subjects change.
 */
export function useUniDeskWorkspace(subjects: Subject[]) {
  const [rootPath, setRootPath] = useState<string | null>(null);
  const [initError, setInitError] = useState<string | null>(null);

  const initialize = useCallback(async () => {
    try {
      const root = await ensureUniDeskRoot();
      setRootPath(root);
      setInitError(null);
      if (subjects.length > 0) {
        await ensureSubjectDirectories(root, subjects);
      }
    } catch (err: unknown) {
      setInitError(err instanceof Error ? err.message : String(err));
    }
  }, [subjects]);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  return { rootPath, initError, syncWorkspace: initialize };
}
