import { useEffect, useState } from 'react';
import { getDatabase } from '../services';

export interface DatabaseStatus {
  ready: boolean;
  error: string | null;
}

/**
 * Initializes the local SQLite database connection on startup and exposes its status.
 */
export function useDatabaseStatus(): DatabaseStatus {
  const [status, setStatus] = useState<DatabaseStatus>({
    ready: false,
    error: null,
  });

  useEffect(() => {
    let active = true;
    getDatabase()
      .then(() => {
        if (active) setStatus({ ready: true, error: null });
      })
      .catch((err: unknown) => {
        if (active) {
          const message = err instanceof Error ? err.message : String(err);
          setStatus({ ready: false, error: message });
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return status;
}
