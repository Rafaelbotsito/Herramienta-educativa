// ─── University configuration types ──────────────────────────────────────────

export type UniversityId = 'UNEG' | 'UNEXPO' | 'UCAB' | 'UGMA';

export interface UniversityConfig {
  id: UniversityId;
  name: string;
  fullName: string;
  minScore: number;
  maxScore: number;
  passingScore: number;
}

export const UNIVERSITIES: UniversityConfig[] = [
  {
    id: 'UNEG',
    name: 'UNEG',
    fullName: 'Universidad Nacional Experimental de Guayana',
    minScore: 1,
    maxScore: 10,
    passingScore: 6,
  },
  {
    id: 'UNEXPO',
    name: 'UNEXPO',
    fullName: 'Universidad Nacional Experimental Politécnica',
    minScore: 1,
    maxScore: 9,
    passingScore: 5,
  },
  {
    id: 'UCAB',
    name: 'UCAB',
    fullName: 'Universidad Católica Andrés Bello',
    minScore: 0,
    maxScore: 20,
    passingScore: 10,
  },
  {
    id: 'UGMA',
    name: 'UGMA',
    fullName: 'Universidad Gran Mariscal de Ayacucho',
    minScore: 1,
    maxScore: 20,
    passingScore: 10,
  },
];

export const DEFAULT_UNIVERSITY_ID: UniversityId = 'UCAB';

export function getUniversity(id: UniversityId): UniversityConfig {
  return UNIVERSITIES.find((u) => u.id === id) ?? UNIVERSITIES[2];
}
