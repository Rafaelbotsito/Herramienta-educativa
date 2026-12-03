import { useEffect, useState } from 'react';
import {
  DEFAULT_UNIVERSITY_ID,
  getUniversity,
  UNIVERSITIES,
  type UniversityConfig,
  type UniversityId,
} from '../types';

const STORAGE_KEY = 'unidesk-university';

function readStoredUniversity(): UniversityId {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) as UniversityId | null;
    if (raw && UNIVERSITIES.some((u) => u.id === raw)) {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_UNIVERSITY_ID;
}

export function useUniversity() {
  const [universityId, setUniversityId] = useState<UniversityId>(readStoredUniversity);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, universityId);
    } catch {
      // Ignore storage errors
    }
  }, [universityId]);

  const university: UniversityConfig = getUniversity(universityId);

  return {
    universityId,
    university,
    setUniversityId,
  };
}
