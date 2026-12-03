import { useCallback, useEffect, useState } from 'react';
import { subjectsRepo } from '../services';
import type { NewSubject, Subject } from '../types';

/**
 * Provides reactive access to the `subjects` table in unidesk.db.
 */
export function useSubjects() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await subjectsRepo.list();
      setSubjects(rows);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const addSubject = useCallback(
    async (input: NewSubject) => {
      await subjectsRepo.create(input);
      await refresh();
    },
    [refresh],
  );

  const removeSubject = useCallback(
    async (id: number) => {
      await subjectsRepo.remove(id);
      await refresh();
    },
    [refresh],
  );

  return { subjects, loading, error, refresh, addSubject, removeSubject };
}
