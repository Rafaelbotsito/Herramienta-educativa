import { useCallback, useEffect, useState } from 'react';
import { Clock, Plus, Trash2, X } from 'lucide-react';
import { PageHeader } from '../components';
import { schedulesRepo } from '../services';
import type {
  NewScheduleEntry,
  ScheduleEntry,
  SessionType,
  Subject,
} from '../types';

const WEEK_DAYS = [
  { id: 1, label: 'Lun' },
  { id: 2, label: 'Mar' },
  { id: 3, label: 'Mié' },
  { id: 4, label: 'Jue' },
  { id: 5, label: 'Vie' },
  { id: 6, label: 'Sáb' },
];

const HOUR_START = 7;
const HOUR_END = 20;
const STEP_MINUTES = 15;
const ROW_HEIGHT = 22;

function buildTimeSlots(): string[] {
  const slots: string[] = [];
  for (let h = HOUR_START; h < HOUR_END; h++) {
    for (let m = 0; m < 60; m += STEP_MINUTES) {
      slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    }
  }
  return slots;
}

const TIME_SLOTS = buildTimeSlots();
const END_TIME_SLOTS = [
  ...TIME_SLOTS.slice(1),
  `${String(HOUR_END).padStart(2, '0')}:00`,
];

function format12Hour(time24: string): string {
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr) || 0;
  const m = String(Number(mStr) || 0).padStart(2, '0');
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${m} ${period}`;
}

function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function timesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  return aStart < bEnd && aEnd > bStart;
}

function slotIndex(time: string): number {
  return Math.max(
    0,
    Math.round((timeToMinutes(time) - HOUR_START * 60) / STEP_MINUTES),
  );
}

function spanRows(start: string, end: string): number {
  const diff = Math.round(
    (timeToMinutes(end) - timeToMinutes(start)) / STEP_MINUTES,
  );
  return Math.max(1, diff);
}

const SESSION_LABELS: Record<SessionType, string> = {
  lecture: 'Clase',
  lab: 'Laboratorio',
  tutorial: 'Tutoría',
};

interface AssignModalProps {
  day: number;
  initialStartTime: string;
  subjects: Subject[];
  existingEntry: ScheduleEntry | null;
  onSave: (entry: NewScheduleEntry, existingId?: number) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onClose: () => void;
}

function AssignModal({
  day,
  initialStartTime,
  subjects,
  existingEntry,
  onSave,
  onDelete,
  onClose,
}: AssignModalProps) {
  const dayLabel = WEEK_DAYS.find((d) => d.id === day)?.label ?? '';

  const defaultStart = existingEntry?.start_time ?? initialStartTime;
  const defaultEndIdx = Math.min(
    slotIndex(defaultStart) + 5,
    END_TIME_SLOTS.length - 1,
  );

  const [subjectId, setSubjectId] = useState<number>(
    existingEntry?.subject_id ?? subjects[0]?.id ?? 0,
  );
  const [startTime, setStartTime] = useState<string>(defaultStart);
  const [endTime, setEndTime] = useState<string>(
    existingEntry?.end_time ?? END_TIME_SLOTS[defaultEndIdx],
  );
  const [classroom, setClassroom] = useState<string>(
    existingEntry?.classroom ?? '',
  );
  const [sessionType, setSessionType] = useState<SessionType>(
    existingEntry?.session_type ?? 'lecture',
  );
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);

  if (subjects.length === 0) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
        <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center shadow-2xl dark:border-zinc-800 dark:bg-[#141417]">
          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
            Primero crea al menos una materia en la vista de Notas.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-4 rounded-md bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
          >
            Entendido
          </button>
        </div>
      </div>
    );
  }

  const selectedSubject =
    subjects.find((s) => s.id === subjectId) ?? subjects[0];

  const availableEndSlots = END_TIME_SLOTS.filter((t) => t > startTime);

  const handleStartTimeChange = (nextStart: string) => {
    setStartTime(nextStart);
    if (endTime <= nextStart) {
      const nextValidEnd =
        END_TIME_SLOTS.find((t) => t > nextStart) ??
        END_TIME_SLOTS[END_TIME_SLOTS.length - 1];
      setEndTime(nextValidEnd);
    }
  };

  const handleSave = async () => {
    if (!subjectId || endTime <= startTime) {
      setConflict(true);
      return;
    }
    setConflict(false);
    setBusy(true);
    try {
      await onSave(
        {
          subject_id: subjectId,
          day_of_week: day,
          start_time: startTime,
          end_time: endTime,
          classroom: classroom.trim() || null,
          session_type: sessionType,
        },
        existingEntry?.id,
      );
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#141417]">
        <div className="flex items-center justify-between border-b border-zinc-200/80 px-5 py-3.5 dark:border-zinc-800">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {existingEntry ? 'Editar bloque' : 'Asignar bloque'}
            </h2>
            <p className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
              {dayLabel} · {format12Hour(startTime)} – {format12Hour(endTime)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Materia
            </label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(Number(e.target.value))}
              className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:focus:border-zinc-400"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.code ? ` (${s.code})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div
            className="h-1 w-full rounded-full"
            style={{ backgroundColor: selectedSubject?.color ?? '#3b82f6' }}
          />

          <div className="grid grid-cols-2 gap-3 tabular-nums">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Hora de inicio
              </label>
              <select
                value={startTime}
                onChange={(e) => handleStartTimeChange(e.target.value)}
                className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:focus:border-zinc-400"
              >
                {TIME_SLOTS.map((t) => (
                  <option key={t} value={t}>
                    {format12Hour(t)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Hora de fin
              </label>
              <select
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:focus:border-zinc-400"
              >
                {availableEndSlots.map((t) => (
                  <option key={t} value={t}>
                    {format12Hour(t)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Aula / Sala
              </label>
              <input
                type="text"
                value={classroom}
                onChange={(e) => setClassroom(e.target.value)}
                placeholder="Ej. B-204"
                className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:focus:border-zinc-400"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Tipo
              </label>
              <select
                value={sessionType}
                onChange={(e) => setSessionType(e.target.value as SessionType)}
                className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:focus:border-zinc-400"
              >
                {(Object.keys(SESSION_LABELS) as SessionType[]).map((k) => (
                  <option key={k} value={k}>
                    {SESSION_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {conflict && (
            <p className="rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              La hora de fin debe ser posterior a la hora de inicio.
            </p>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200/80 px-5 py-3 dark:border-zinc-800">
          <div>
            {existingEntry && (
              <button
                type="button"
                onClick={() => void onDelete(existingEntry.id).then(onClose)}
                className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:border-rose-800/70 dark:text-rose-400 dark:hover:bg-rose-950/50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Eliminar
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-zinc-200 px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-md bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
            >
              <Plus className="h-3.5 w-3.5" />
              {existingEntry ? 'Guardar' : 'Asignar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface EntryPillProps {
  entry: ScheduleEntry;
  subject: Subject | undefined;
  rowStart: number;
  span: number;
  onClick: () => void;
}

function EntryPill({
  entry,
  subject,
  rowStart,
  span,
  onClick,
}: EntryPillProps) {
  const color = subject?.color ?? '#3b82f6';
  const startLabel = format12Hour(entry.start_time);
  const endLabel = format12Hour(entry.end_time);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onClick();
      }}
      className="absolute inset-x-1 flex cursor-pointer flex-col justify-center overflow-hidden rounded-md px-2 py-1 text-left text-white ring-1 ring-inset ring-black/15 transition-all hover:brightness-105 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:ring-white/20"
      style={{
        backgroundColor: color,
        top: `${rowStart * ROW_HEIGHT + 1}px`,
        height: `${span * ROW_HEIGHT - 2}px`,
        zIndex: 2,
      }}
      title={`${subject?.name ?? 'Materia'} · ${startLabel} – ${endLabel}${entry.classroom ? ' · ' + entry.classroom : ''}`}
    >
      <div className="flex items-center justify-between gap-1">
        <p className="truncate text-[11px] font-semibold leading-tight [text-shadow:0_1px_1px_rgb(0_0_0/0.25)]">
          {subject?.name ?? 'Materia'}
          {span === 1 ? ` · ${startLabel}` : ''}
        </p>
        {span >= 3 && entry.session_type !== 'lecture' && (
          <span className="shrink-0 rounded bg-black/25 px-1 py-0.2 text-[9px] font-medium uppercase">
            {entry.session_type === 'lab' ? 'Lab' : 'Tut'}
          </span>
        )}
      </div>
      {span > 1 && (
        <p className="mt-0.5 truncate text-[10px] leading-tight tabular-nums text-white/95 [text-shadow:0_1px_1px_rgb(0_0_0/0.2)]">
          {startLabel} – {endLabel}
          {entry.classroom ? ` · ${entry.classroom}` : ''}
        </p>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

interface SchedulePageProps {
  subjects: Subject[];
}

export function SchedulePage({ subjects }: SchedulePageProps) {
  const [entries, setEntries] = useState<ScheduleEntry[]>([]);
  const [modal, setModal] = useState<{
    day: number;
    startTime: string;
    existingEntry: ScheduleEntry | null;
  } | null>(null);

  const loadEntries = useCallback(async () => {
    try {
      const rows = await schedulesRepo.listAll();
      setEntries(rows);
    } catch {
      setEntries([]);
    }
  }, []);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const handleSave = async (input: NewScheduleEntry, existingId?: number) => {
    const overlapping = entries.filter(
      (e) =>
        e.id === existingId ||
        (e.day_of_week === input.day_of_week &&
          timesOverlap(input.start_time, input.end_time, e.start_time, e.end_time)),
    );
    for (const item of overlapping) {
      await schedulesRepo.remove(item.id);
    }
    await schedulesRepo.create(input);
    await loadEntries();
  };

  const handleDelete = async (id: number) => {
    await schedulesRepo.remove(id);
    await loadEntries();
  };

  const handleCellClick = (day: number, slot: string) => {
    const existing = entries.find(
      (e) =>
        e.day_of_week === day &&
        e.start_time <= slot &&
        e.end_time > slot,
    );
    setModal({
      day,
      startTime: existing?.start_time ?? slot,
      existingEntry: existing ?? null,
    });
  };

  const rangeStartLabel = format12Hour(
    `${String(HOUR_START).padStart(2, '0')}:00`,
  );
  const rangeEndLabel = format12Hour(
    `${String(HOUR_END).padStart(2, '0')}:00`,
  );

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Horarios"
        subtitle="Tramos de 15 min"
        actions={
          <div className="flex h-8 items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 text-xs font-medium tabular-nums text-zinc-600 dark:border-zinc-800 dark:bg-[#17171B] dark:text-zinc-300">
            <Clock className="h-3.5 w-3.5 text-zinc-400" />
            {rangeStartLabel} – {rangeEndLabel}
          </div>
        }
      />

      {subjects.length > 0 && (
        <div className="flex flex-wrap items-center gap-4 border-b border-zinc-200/80 bg-[#FBFBFA] px-5 py-2 dark:border-zinc-800/80 dark:bg-[#0E0E11]">
          {subjects.map((s) => (
            <div
              key={s.id}
              className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              {s.name}
            </div>
          ))}
        </div>
      )}

      {/* Full-bleed timetable */}
      <div className="flex-1 overflow-auto bg-white dark:bg-[#111114]">
        <div className="min-w-[740px] select-none">
          <div
            className="sticky top-0 z-10 grid border-b border-zinc-200/90 bg-[#FBFBFA] dark:border-zinc-800/90 dark:bg-[#0E0E11]"
            style={{ gridTemplateColumns: '80px repeat(6, 1fr)' }}
          >
            <div className="border-r border-zinc-200/80 py-2 dark:border-zinc-800" />
            {WEEK_DAYS.map((d) => (
              <div
                key={d.id}
                className="border-r border-zinc-200/80 py-2 text-center text-xs font-medium text-zinc-600 last:border-r-0 dark:border-zinc-800 dark:text-zinc-300"
              >
                {d.label}
              </div>
            ))}
          </div>

          <div
            className="grid"
            style={{ gridTemplateColumns: '80px repeat(6, 1fr)' }}
          >
            <div className="border-r border-zinc-200/80 bg-[#FBFBFA] tabular-nums dark:border-zinc-800 dark:bg-[#0E0E11]">
              {TIME_SLOTS.map((slot) => {
                const isHour = slot.endsWith(':00');
                const isHalf = slot.endsWith(':30');

                return (
                  <div
                    key={slot}
                    style={{ height: `${ROW_HEIGHT}px` }}
                    className={`flex items-center justify-end pr-2.5 ${
                      isHour
                        ? 'border-t border-zinc-200/80 text-[11px] font-medium text-zinc-600 dark:border-zinc-800 dark:text-zinc-300'
                        : isHalf
                          ? 'border-t border-dashed border-zinc-200/60 text-[10px] text-zinc-400 dark:border-zinc-800/60 dark:text-zinc-600'
                          : ''
                    }`}
                  >
                    {isHour ? format12Hour(slot) : isHalf ? ':30' : ''}
                  </div>
                );
              })}
            </div>

            {WEEK_DAYS.map((day) => {
              const dayEntries = entries.filter((e) => e.day_of_week === day.id);

              return (
                <div
                  key={day.id}
                  className="relative border-r border-zinc-200/80 last:border-r-0 dark:border-zinc-800"
                  style={{ height: `${TIME_SLOTS.length * ROW_HEIGHT}px` }}
                >
                  {TIME_SLOTS.map((slot, idx) => {
                    const isHour = slot.endsWith(':00');
                    const isHalf = slot.endsWith(':30');

                    return (
                      <div
                        key={slot}
                        onClick={() => handleCellClick(day.id, slot)}
                        title={`${day.label} · ${format12Hour(slot)}`}
                        className={`absolute inset-x-0 cursor-pointer transition-colors hover:bg-zinc-900/[0.04] dark:hover:bg-white/[0.04] ${
                          Math.floor(idx / 4) % 2 === 0
                            ? 'bg-white dark:bg-[#111114]'
                            : 'bg-zinc-50/50 dark:bg-[#0E0E11]'
                        } ${
                          isHour
                            ? 'border-t border-zinc-200/80 dark:border-zinc-800'
                            : isHalf
                              ? 'border-t border-dashed border-zinc-100 dark:border-zinc-800/50'
                              : ''
                        }`}
                        style={{
                          top: `${idx * ROW_HEIGHT}px`,
                          height: `${ROW_HEIGHT}px`,
                        }}
                      />
                    );
                  })}

                  {dayEntries.map((entry) => {
                    const rowStart = slotIndex(entry.start_time);
                    if (rowStart < 0) return null;
                    const span = spanRows(entry.start_time, entry.end_time);
                    const subject = subjects.find(
                      (s) => s.id === entry.subject_id,
                    );
                    return (
                      <EntryPill
                        key={entry.id}
                        entry={entry}
                        subject={subject}
                        rowStart={rowStart}
                        span={span}
                        onClick={() =>
                          setModal({
                            day: day.id,
                            startTime: entry.start_time,
                            existingEntry: entry,
                          })
                        }
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {modal && (
        <AssignModal
          day={modal.day}
          initialStartTime={modal.startTime}
          subjects={subjects}
          existingEntry={modal.existingEntry}
          onSave={handleSave}
          onDelete={handleDelete}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}