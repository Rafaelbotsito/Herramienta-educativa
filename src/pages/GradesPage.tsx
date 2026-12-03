import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Palette,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { PageHeader } from '../components';
import { gradesRepo } from '../services';
import type { Grade, NewSubject, Subject, UniversityConfig } from '../types';

const PRESET_COLORS = [
  '#3b82f6', // cobalt
  '#06b6d4', // cyan
  '#10b981', // emerald
  '#f59e0b', // amber
  '#ec4899', // pink
  '#8b5cf6', // violet
  '#ef4444', // red
  '#14b8a6', // teal
  '#f97316', // orange
  '#84cc16', // lime
];

interface CorteConfig {
  id: 1 | 2 | 3;
  label: string;
  maxPoints: number;
}

const UGMA_CORTES: CorteConfig[] = [
  { id: 1, label: 'Corte I', maxPoints: 6 },
  { id: 2, label: 'Corte II', maxPoints: 6 },
  { id: 3, label: 'Corte III', maxPoints: 8 },
];

const TOTAL_SUBJECT_POINTS = 20;

function getGradeCorte(grade: Grade): 1 | 2 | 3 {
  if (grade.weight === 1 || grade.weight === 2 || grade.weight === 3) {
    return grade.weight;
  }
  return 1;
}

function totalEarnedPoints(grades: Grade[]): number {
  return grades.reduce((sum, g) => sum + (g.score ?? 0), 0);
}

function totalEvaluatedPoints(grades: Grade[]): number {
  return grades
    .filter((g) => g.score !== null)
    .reduce((sum, g) => sum + g.max_score, 0);
}

function roundDefinitive(points: number): number {
  return Math.round(points);
}

function pointsBadgeColour(
  earned: number,
  hasGraded: boolean,
  passingScore: number,
): string {
  if (!hasGraded) {
    return 'text-zinc-500 bg-zinc-100 border-zinc-200/80 dark:text-zinc-400 dark:bg-[#17171B] dark:border-zinc-800';
  }
  const definitive = roundDefinitive(earned);
  if (earned >= 16) {
    return 'text-emerald-700 bg-emerald-50 border-emerald-200/80 dark:text-emerald-300 dark:bg-emerald-950/50 dark:border-emerald-800/70';
  }
  if (definitive >= passingScore) {
    return 'text-sky-700 bg-sky-50 border-sky-200/80 dark:text-sky-300 dark:bg-sky-950/50 dark:border-sky-800/70';
  }
  return 'text-rose-700 bg-rose-50 border-rose-200/80 dark:text-rose-300 dark:bg-rose-950/50 dark:border-rose-800/70';
}

// ─── Sub-components ──────────────────────────────────────────────────────────

interface AddSubjectModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: NewSubject) => Promise<void>;
  currentCount: number;
}

function AddSubjectModal({
  open,
  onClose,
  onSubmit,
  currentCount,
}: AddSubjectModalProps) {
  const [name, setName] = useState('');
  const [professor, setProfessor] = useState('');
  const [credits, setCredits] = useState(3);
  const [semester, setSemester] = useState('2026-2');
  const [color, setColor] = useState(
    PRESET_COLORS[currentCount % PRESET_COLORS.length],
  );
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onSubmit({
        name: name.trim(),
        code: null,
        professor: professor.trim() || null,
        credits,
        color,
        semester: semester.trim() || null,
        folder_path: null,
      });
      setName('');
      setProfessor('');
      setCredits(3);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#141417]">
        <div className="flex items-center justify-between border-b border-zinc-200/80 px-5 py-3.5 dark:border-zinc-800">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Nueva materia
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Nombre <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Sistemas de Control"
              className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:focus:border-zinc-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Unidades de crédito
              </label>
              <input
                type="number"
                min={1}
                max={12}
                value={credits}
                onChange={(e) => setCredits(Number(e.target.value))}
                className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm tabular-nums text-zinc-900 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:focus:border-zinc-400"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Semestre
              </label>
              <input
                type="text"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                placeholder="2026-2"
                className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm tabular-nums text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:focus:border-zinc-400"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Docente
            </label>
            <input
              type="text"
              value={professor}
              onChange={(e) => setProfessor(e.target.value)}
              placeholder="Prof. García"
              className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:focus:border-zinc-400"
            />
          </div>

          <div>
            <label className="mb-2 flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <Palette className="h-3.5 w-3.5" />
              Color identificador
            </label>
            <div className="flex flex-wrap gap-2">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className="h-6 w-6 rounded-full transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none"
                  style={{ backgroundColor: c }}
                  title={c}
                >
                  {color === c && (
                    <span className="flex h-full w-full items-center justify-center">
                      <CheckCircle2 className="h-3.5 w-3.5 text-white drop-shadow" />
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-zinc-200 px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-md bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Crear materia
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface AddGradeRowProps {
  subjectId: number;
  corte: CorteConfig;
  remainingInCorte: number;
  onAdded: () => void;
  onCancel: () => void;
}

function AddGradeRow({
  subjectId,
  corte,
  remainingInCorte,
  onAdded,
  onCancel,
}: AddGradeRowProps) {
  const defaultWorth = Math.min(2, remainingInCorte);
  const [title, setTitle] = useState('');
  const [worthPoints, setWorthPoints] = useState<number>(defaultWorth);
  const [earnedPoints, setEarnedPoints] = useState('');
  const [evaluatedAt, setEvaluatedAt] = useState('');
  const [busy, setBusy] = useState(false);

  const handleWorthChange = (raw: string) => {
    const val = Number(raw);
    if (Number.isNaN(val)) return;
    const clamped = Math.min(remainingInCorte, Math.max(0.1, val));
    setWorthPoints(clamped);

    if (earnedPoints !== '' && Number(earnedPoints) > clamped) {
      setEarnedPoints(String(clamped));
    }
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || remainingInCorte <= 0) return;

    const clampedWorth = Math.min(
      remainingInCorte,
      Math.max(0.1, Number(worthPoints)),
    );

    let parsedScore: number | null = null;
    if (earnedPoints !== '') {
      const n = Number(earnedPoints);
      parsedScore = Math.min(clampedWorth, Math.max(0, n));
    }

    setBusy(true);
    try {
      await gradesRepo.create({
        subject_id: subjectId,
        title: title.trim(),
        score: parsedScore,
        max_score: clampedWorth,
        weight: corte.id,
        evaluated_at: evaluatedAt || null,
        notes: null,
      });
      setTitle('');
      setEarnedPoints('');
      setEvaluatedAt('');
      onAdded();
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleAdd(e)}
      className="mt-2.5 flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-3 py-2 dark:border-zinc-700 dark:bg-[#16161A]"
    >
      <input
        type="text"
        required
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={`Evaluación en ${corte.label} (ej. Taller)`}
        className="h-8 min-w-[160px] flex-1 rounded-md border border-zinc-200 bg-white px-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:focus:border-zinc-400"
      />
      <input
        type="date"
        value={evaluatedAt}
        onChange={(e) => setEvaluatedAt(e.target.value)}
        title="Fecha de evaluación (opcional, aparece en el Calendario)"
        className="h-8 rounded-md border border-zinc-200 bg-white px-2 text-xs tabular-nums text-zinc-700 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-[#0C0C0E] dark:text-zinc-200 dark:[color-scheme:dark]"
      />
      <div className="flex items-center gap-1 tabular-nums" title="Valor máximo en puntos">
        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Vale:
        </span>
        <input
          type="number"
          min={0.1}
          max={remainingInCorte}
          step={0.1}
          value={worthPoints}
          onChange={(e) => handleWorthChange(e.target.value)}
          className="h-8 w-16 rounded-md border border-zinc-200 bg-white px-2 text-center text-xs text-zinc-900 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-[#0C0C0E] dark:text-zinc-100"
        />
        <span className="text-xs text-zinc-500 dark:text-zinc-400">pts</span>
      </div>
      <div
        className="flex items-center gap-1 tabular-nums"
        title={`Puntos obtenidos (0 a ${worthPoints})`}
      >
        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Sacado:
        </span>
        <input
          type="number"
          min={0}
          max={worthPoints}
          step={0.01}
          value={earnedPoints}
          onChange={(e) => setEarnedPoints(e.target.value)}
          placeholder="Pend."
          className="h-8 w-16 rounded-md border border-zinc-200 bg-white px-2 text-center text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-[#0C0C0E] dark:text-zinc-100"
        />
        <span className="text-xs text-zinc-500 dark:text-zinc-400">
          /{worthPoints}
        </span>
      </div>
      <button
        type="submit"
        disabled={busy}
        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md bg-zinc-900 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
      >
        <Plus className="h-3.5 w-3.5" />
        Añadir
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="h-8 rounded-md px-2.5 text-xs text-zinc-500 transition-colors hover:bg-zinc-200/70 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
      >
        Cancelar
      </button>
    </form>
  );
}

// ─── Subject card (no AI side-tab border) ───────────────────────────────────

interface SubjectCardProps {
  subject: Subject;
  university: UniversityConfig;
  onRemove: (id: number) => Promise<void>;
}

function SubjectCard({ subject, university, onRemove }: SubjectCardProps) {
  const [grades, setGrades] = useState<Grade[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [addingCorteId, setAddingCorteId] = useState<1 | 2 | 3 | null>(null);

  const loadGrades = useCallback(async () => {
    try {
      const rows = await gradesRepo.listBySubject(subject.id);
      setGrades(rows);
    } catch {
      setGrades([]);
    }
  }, [subject.id]);

  useEffect(() => {
    void loadGrades();
  }, [loadGrades]);

  const passingScore = university.passingScore || 10;
  const gradedCount = grades.filter((g) => g.score !== null).length;
  const hasGraded = gradedCount > 0;

  const earned = totalEarnedPoints(grades);
  const evaluated = totalEvaluatedPoints(grades);
  const remainingToEvaluate = Math.max(0, TOTAL_SUBJECT_POINTS - evaluated);
  const definitive = roundDefinitive(earned);

  const isPassing = hasGraded && definitive >= passingScore;
  const pointsMissing = Math.max(0, passingScore - earned);
  const maxPossibleFinal = earned + remainingToEvaluate;
  const mathematicallyPossible = maxPossibleFinal >= passingScore - 0.5;
  const progressBarPct = Math.min(100, (evaluated / TOTAL_SUBJECT_POINTS) * 100);

  const handleScoreChange = async (grade: Grade, raw: string) => {
    const newScore =
      raw === ''
        ? null
        : Math.min(grade.max_score, Math.max(0, Number(raw)));
    await gradesRepo.updateScore(grade.id, newScore);
    await loadGrades();
  };

  const handleRemoveGrade = async (id: number) => {
    await gradesRepo.remove(id);
    await loadGrades();
  };

  return (
    <article className="overflow-hidden rounded-lg border border-zinc-200/90 bg-white transition-colors dark:border-zinc-800/90 dark:bg-[#111114]">
      {/* Header row with clean circular color dot instead of side-tab border */}
      <div
        className="flex cursor-pointer items-center gap-3 px-4 py-3.5 transition-colors hover:bg-zinc-50/90 dark:hover:bg-white/[0.025]"
        onClick={() => setExpanded((p) => !p)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') setExpanded((p) => !p);
        }}
      >
        <span className="shrink-0 text-zinc-400">
          {expanded ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          )}
        </span>

        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: subject.color }}
        />

        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
            {subject.name}
          </h3>
          <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">
            {subject.professor ?? 'Docente por definir'} ·{' '}
            <span className="tabular-nums">{subject.credits} UC</span> ·{' '}
            <span className="tabular-nums">
              {grades.length} evaluaci{grades.length === 1 ? 'ón' : 'ones'}
            </span>
          </p>
        </div>

        <div
          className={`shrink-0 rounded-md border px-2.5 py-1 text-xs font-medium tabular-nums ${pointsBadgeColour(
            earned,
            hasGraded,
            passingScore,
          )}`}
          title={
            hasGraded
              ? `Puntos acumulados: ${earned.toFixed(2)} / 20 | Definitiva redondeada: ${definitive}`
              : 'Sin puntos registrados'
          }
        >
          {hasGraded ? (
            <>
              <span>{earned.toFixed(2)}</span>
              <span className="mx-1 opacity-40">→</span>
              <span className="font-bold">{definitive}</span>
              <span className="ml-0.5 text-[11px] opacity-70">
                /{TOTAL_SUBJECT_POINTS}
              </span>
            </>
          ) : (
            <>
              <span>0.00</span>
              <span className="ml-0.5 text-[11px] opacity-70">
                /{TOTAL_SUBJECT_POINTS}
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void onRemove(subject.id);
          }}
          className="shrink-0 rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
          title="Eliminar materia"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Hairline progress track */}
      <div className="h-[2px] w-full bg-zinc-100 dark:bg-zinc-800/80">
        <div
          className="h-full transition-all duration-500"
          style={{
            width: `${progressBarPct}%`,
            backgroundColor: subject.color,
          }}
        />
      </div>

      {/* Expanded details */}
      {expanded && (
        <div className="border-t border-zinc-100 px-5 py-4 dark:border-zinc-800/80">
          {/* Metric strip */}
          <div className="mb-5 grid grid-cols-1 divide-y divide-zinc-200/80 overflow-hidden rounded-lg border border-zinc-200/80 bg-[#FBFBFA] sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-zinc-800/80 dark:border-zinc-800/80 dark:bg-[#0D0D10]">
            <div className="px-4 py-3 tabular-nums">
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Acumulado / Definitiva
              </p>
              <p
                className={`mt-1 text-lg font-semibold ${
                  !hasGraded
                    ? 'text-zinc-400'
                    : isPassing
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {hasGraded
                  ? `${earned.toFixed(2)} (${definitive})`
                  : `0.00 / ${TOTAL_SUBJECT_POINTS}`}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                de {TOTAL_SUBJECT_POINTS} pts · ≥0.5 sube
              </p>
            </div>

            <div className="px-4 py-3 tabular-nums">
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Evaluado
              </p>
              <p className="mt-1 text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                {evaluated.toFixed(1)}{' '}
                <span className="text-xs font-normal text-zinc-400">
                  / {TOTAL_SUBJECT_POINTS} pts
                </span>
              </p>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${progressBarPct}%`,
                    backgroundColor: subject.color,
                  }}
                />
              </div>
              <p className="mt-1 text-[11px] text-zinc-400 dark:text-zinc-500">
                quedan {remainingToEvaluate.toFixed(1)} pts por evaluar
              </p>
            </div>

            <div className="px-4 py-3 tabular-nums">
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Estado ({passingScore} pts mín.)
              </p>
              {isPassing ? (
                <div className="mt-1">
                  <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span className="text-base font-semibold">Aprobado</span>
                  </div>
                  {remainingToEvaluate > 0 && (
                    <p className="mt-0.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                      máx. posible: {maxPossibleFinal.toFixed(1)} pts
                    </p>
                  )}
                </div>
              ) : !mathematicallyPossible ? (
                <div className="mt-1">
                  <div className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span className="text-base font-semibold">Sin alcance</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                    máx. posible: {maxPossibleFinal.toFixed(2)} pts
                  </p>
                </div>
              ) : (
                <>
                  <p className="mt-1 text-lg font-semibold text-amber-600 dark:text-amber-400">
                    Faltan {pointsMissing.toFixed(2)}{' '}
                    <span className="text-xs font-normal">pts</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                    en {remainingToEvaluate.toFixed(1)} pts restantes
                  </p>
                </>
              )}
            </div>
          </div>

          {/* 3 Cortes */}
          <div className="space-y-3">
            {UGMA_CORTES.map((corte) => {
              const corteGrades = grades.filter(
                (g) => getGradeCorte(g) === corte.id,
              );
              const assignedInCorte = corteGrades.reduce(
                (s, g) => s + g.max_score,
                0,
              );
              const earnedInCorte = corteGrades.reduce(
                (s, g) => s + (g.score ?? 0),
                0,
              );
              const remainingInCorte = Math.max(
                0,
                Number((corte.maxPoints - assignedInCorte).toFixed(2)),
              );

              return (
                <section
                  key={corte.id}
                  className="rounded-lg border border-zinc-200/75 bg-[#FBFBFA] p-3.5 dark:border-zinc-800/75 dark:bg-[#0D0D10]"
                >
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {corte.label}
                      </span>
                      <span className="rounded border border-zinc-200/80 bg-white px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-zinc-600 dark:border-zinc-800 dark:bg-[#17171B] dark:text-zinc-400">
                        {corte.maxPoints} pts
                      </span>
                    </div>

                    <div className="flex items-center gap-4 text-xs tabular-nums">
                      <span className="text-zinc-500 dark:text-zinc-400">
                        Asignado:{' '}
                        <strong className="font-medium text-zinc-800 dark:text-zinc-200">
                          {assignedInCorte.toFixed(1)}/{corte.maxPoints}
                        </strong>
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400">
                        Obtenido:{' '}
                        <strong className="font-semibold text-zinc-900 dark:text-white">
                          {earnedInCorte.toFixed(2)}/{corte.maxPoints}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {corteGrades.length > 0 && (
                    <div className="mb-2.5 overflow-hidden rounded-md border border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-[#111114]">
                      <div className="grid grid-cols-[1fr_76px_124px_96px_32px] gap-2 border-b border-zinc-100 bg-zinc-50/70 px-3 py-1.5 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:bg-[#151519] dark:text-zinc-400">
                        <span>Evaluación</span>
                        <span className="text-center">Valor</span>
                        <span className="text-center">Obtenido</span>
                        <span className="text-center">Rendimiento</span>
                        <span />
                      </div>

                      {corteGrades.map((grade) => {
                        const pct =
                          grade.score !== null && grade.max_score > 0
                            ? (grade.score / grade.max_score) * 100
                            : 0;

                        return (
                          <div
                            key={grade.id}
                            className="grid grid-cols-[1fr_76px_124px_96px_32px] items-center gap-2 border-b border-zinc-100 px-3 py-2 last:border-0 hover:bg-zinc-50/60 dark:border-zinc-800/70 dark:hover:bg-white/[0.02]"
                          >
                            <span className="truncate text-[13px] font-medium text-zinc-800 dark:text-zinc-200">
                              {grade.title}
                            </span>

                            <span className="text-center text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                              {grade.max_score} pts
                            </span>

                            <div className="flex items-center justify-center gap-1 tabular-nums">
                              <input
                                type="number"
                                min={0}
                                max={grade.max_score}
                                step={0.01}
                                defaultValue={grade.score ?? ''}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.currentTarget.blur();
                                  }
                                }}
                                onBlur={(e) =>
                                  void handleScoreChange(
                                    grade,
                                    e.currentTarget.value,
                                  )
                                }
                                placeholder="—"
                                className="h-7 w-16 rounded border border-zinc-200 bg-zinc-50 px-2 text-center text-xs font-semibold text-zinc-900 transition-colors focus:border-zinc-900 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-[#17171B] dark:text-zinc-100 dark:focus:border-zinc-400 dark:focus:bg-[#0C0C0E]"
                              />
                              <span className="text-xs text-zinc-400">
                                /{grade.max_score}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 tabular-nums">
                              <div className="h-1 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                                <div
                                  className="h-full rounded-full transition-all"
                                  style={{
                                    width: `${Math.min(100, pct)}%`,
                                    backgroundColor:
                                      grade.score === null
                                        ? '#71717a'
                                        : pct >= 50
                                          ? '#10b981'
                                          : '#f43f5e',
                                  }}
                                />
                              </div>
                              <span className="w-8 shrink-0 text-right text-[11px] text-zinc-500 dark:text-zinc-400">
                                {grade.score !== null
                                  ? `${pct.toFixed(0)}%`
                                  : '—'}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => void handleRemoveGrade(grade.id)}
                              className="rounded p-1 text-zinc-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                              title="Eliminar evaluación"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {addingCorteId === corte.id ? (
                    <AddGradeRow
                      subjectId={subject.id}
                      corte={corte}
                      remainingInCorte={remainingInCorte}
                      onAdded={() => {
                        setAddingCorteId(null);
                        void loadGrades();
                      }}
                      onCancel={() => setAddingCorteId(null)}
                    />
                  ) : remainingInCorte > 0 ? (
                    <button
                      type="button"
                      onClick={() => setAddingCorteId(corte.id)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-500 hover:text-zinc-900 dark:border-zinc-700 dark:bg-[#141418] dark:text-zinc-300 dark:hover:border-zinc-500 dark:hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Agregar evaluación
                      <span className="tabular-nums text-zinc-400">
                        · quedan {remainingInCorte} pts
                      </span>
                    </button>
                  ) : (
                    <p className="text-[11px] tabular-nums text-zinc-400">
                      Corte completo ({corte.maxPoints}/{corte.maxPoints} pts).
                    </p>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}
    </article>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

interface GradesPageProps {
  subjects: Subject[];
  university: UniversityConfig;
  onAddSubject: (input: NewSubject) => Promise<void>;
  onRemoveSubject: (id: number) => Promise<void>;
}

export function GradesPage({
  subjects,
  university,
  onAddSubject,
  onRemoveSubject,
}: GradesPageProps) {
  const [showModal, setShowModal] = useState(false);

  const handleAdd = async (input: NewSubject) => {
    await onAddSubject(input);
  };

  const passingScore = university.passingScore || 10;

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Notas"
        subtitle={`6 + 6 + 8 = 20 pts · Mínima aprobatoria ${passingScore}/20`}
        actions={
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-900 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
          >
            <Plus className="h-3.5 w-3.5" />
            Nueva materia
          </button>
        }
      />

      <div className="flex-1 space-y-2.5 overflow-auto p-5">
        {subjects.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-white px-6 py-16 text-center dark:border-zinc-800 dark:bg-[#111114]">
            <BookOpen className="h-8 w-8 text-zinc-300 dark:text-zinc-700" />
            <p className="mt-3 text-sm font-medium text-zinc-800 dark:text-zinc-200">
              Aún no tienes materias registradas
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Crea tu primera materia para empezar a registrar tus puntos por
              corte.
            </p>
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="mt-5 inline-flex items-center gap-1.5 rounded-md bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Crear primera materia
            </button>
          </div>
        ) : (
          subjects.map((subject) => (
            <SubjectCard
              key={subject.id}
              subject={subject}
              university={university}
              onRemove={onRemoveSubject}
            />
          ))
        )}
      </div>

      <AddSubjectModal
        open={showModal}
        onClose={() => setShowModal(false)}
        onSubmit={handleAdd}
        currentCount={subjects.length}
      />
    </div>
  );
}