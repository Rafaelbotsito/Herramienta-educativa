import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bell,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  GraduationCap,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { PageHeader } from '../components';
import { eventsRepo, gradesRepo } from '../services';
import type { CalendarEvent, EventType, Grade, Subject } from '../types';

type ViewMode = 'month' | 'week';

interface CalendarItem {
  key: string;
  source: 'event' | 'grade';
  title: string;
  dateStr: string;
  timeStr: string | null;
  sortKey: string;
  subjectId: number | null;
  typeLabel: string;
  eventType: EventType | 'grade';
  description: string | null;
  location: string | null;
  completed: boolean;
  rawEvent?: CalendarEvent;
  rawGrade?: Grade;
}

interface MonthGroup {
  monthKey: string;
  monthLabel: string;
  items: CalendarItem[];
}

const WEEKDAY_HEADERS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const EVENT_TYPE_LABELS: Record<EventType, string> = {
  exam: 'Examen',
  assignment: 'Entrega',
  reminder: 'Recordatorio',
  task: 'Tarea',
  class: 'Clase',
};

const CORTE_LABELS: Record<number, string> = {
  1: 'Corte I',
  2: 'Corte II',
  3: 'Corte III',
};

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function mondayIndex(d: Date): number {
  return (d.getDay() + 6) % 7;
}

function startOfWeekMonday(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  copy.setDate(copy.getDate() - mondayIndex(copy));
  return copy;
}

function buildMonthCells(anchor: Date): Date[] {
  const firstOfMonth = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const gridStart = startOfWeekMonday(firstOfMonth);
  const cells: Date[] = [];
  for (let i = 0; i < 42; i++) {
    const cell = new Date(gridStart);
    cell.setDate(gridStart.getDate() + i);
    cells.push(cell);
  }
  return cells;
}

function buildWeekCells(anchor: Date): Date[] {
  const start = startOfWeekMonday(anchor);
  const cells: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const cell = new Date(start);
    cell.setDate(start.getDate() + i);
    cells.push(cell);
  }
  return cells;
}

function daysBetween(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey).getTime();
  const b = parseDateKey(toKey).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

function proximityLabel(todayKey: string, targetKey: string): string {
  const diff = daysBetween(todayKey, targetKey);
  if (diff < 0) return `Hace ${Math.abs(diff)} d`;
  if (diff === 0) return 'Hoy';
  if (diff === 1) return 'Mañana';
  return `En ${diff} días`;
}

function formatShortDate(dateKey: string): string {
  const d = parseDateKey(dateKey);
  const dayName = WEEKDAY_HEADERS[mondayIndex(d)];
  const monthShort = MONTH_NAMES[d.getMonth()].slice(0, 3);
  return `${dayName} ${d.getDate()} ${monthShort}`;
}

interface EventModalProps {
  open: boolean;
  defaultDate: string;
  editingItem: CalendarItem | null;
  subjects: Subject[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  onDeleteItem: (item: CalendarItem) => Promise<void>;
}

function EventModal({
  open,
  defaultDate,
  editingItem,
  subjects,
  onClose,
  onSaved,
  onDeleteItem,
}: EventModalProps) {
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState<string>('');
  const [eventType, setEventType] = useState<EventType>('exam');
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState('09:00');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  const isEditingGrade = editingItem?.source === 'grade';

  useEffect(() => {
    if (!open) return;

    if (editingItem) {
      if (editingItem.source === 'grade' && editingItem.rawGrade) {
        const g = editingItem.rawGrade;
        setTitle(g.title);
        setSubjectId(String(g.subject_id));
        setEventType('exam');
        setDate(editingItem.dateStr);
        setTime('');
        setLocation('');
        setDescription(g.notes ?? '');
      } else if (editingItem.rawEvent) {
        const ev = editingItem.rawEvent;
        setTitle(ev.title);
        setSubjectId(ev.subject_id ? String(ev.subject_id) : '');
        setEventType(ev.event_type);
        setDate(editingItem.dateStr);
        setTime(editingItem.timeStr ?? '');
        setLocation(ev.location ?? '');
        setDescription(ev.description ?? '');
      }
    } else {
      setTitle('');
      setSubjectId('');
      setEventType('exam');
      setDate(defaultDate);
      setTime('09:00');
      setLocation('');
      setDescription('');
    }
  }, [open, defaultDate, editingItem]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date) return;
    setBusy(true);
    try {
      if (editingItem?.source === 'grade' && editingItem.rawGrade) {
        const g = editingItem.rawGrade;
        await gradesRepo.remove(g.id);
        await gradesRepo.create({
          subject_id: g.subject_id,
          title: title.trim(),
          score: g.score,
          max_score: g.max_score,
          weight: g.weight,
          evaluated_at: date,
          notes: description.trim() || null,
        });
      } else {
        const wasCompleted = editingItem?.rawEvent?.completed ?? 0;
        const endAt = editingItem?.rawEvent?.end_at ?? null;

        if (editingItem?.rawEvent) {
          await eventsRepo.remove(editingItem.rawEvent.id);
        }

        const startAt = time ? `${date}T${time}` : date;
        const created = await eventsRepo.create({
          subject_id: subjectId ? Number(subjectId) : null,
          title: title.trim(),
          description: description.trim() || null,
          event_type: eventType,
          start_at: startAt,
          end_at: endAt,
          all_day: time ? 0 : 1,
          location: location.trim() || null,
          completed: wasCompleted,
        });

        if (
          wasCompleted === 1 &&
          created &&
          typeof created === 'object' &&
          'id' in created
        ) {
          await eventsRepo.toggleCompleted((created as { id: number }).id, true);
        }
      }

      await onSaved();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!editingItem) return;
    setBusy(true);
    try {
      await onDeleteItem(editingItem);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#141417]">
        <div className="flex items-center justify-between border-b border-zinc-200/80 px-5 py-3.5 dark:border-zinc-800">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {editingItem
                ? isEditingGrade
                  ? 'Editar evaluación (Notas)'
                  : 'Editar / mover evento'
                : 'Nuevo recordatorio / evento'}
            </h2>
            {isEditingGrade && (
              <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                Sincronizado con el módulo de Notas
              </p>
            )}
          </div>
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
              Título <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Examen Parcial II o Entrega de Informe"
              className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:focus:border-zinc-400"
            />
          </div>

          {!isEditingGrade && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Materia asociada
                </label>
                <select
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:focus:border-zinc-400"
                >
                  <option value="">General</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Tipo
                </label>
                <select
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value as EventType)}
                  className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:focus:border-zinc-400"
                >
                  {(Object.keys(EVENT_TYPE_LABELS) as EventType[]).map(
                    (key) => (
                      <option key={key} value={key}>
                        {EVENT_TYPE_LABELS[key]}
                      </option>
                    ),
                  )}
                </select>
              </div>
            </div>
          )}

          <div
            className={`grid gap-3 ${isEditingGrade ? 'grid-cols-1' : 'grid-cols-2'}`}
          >
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Fecha <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm tabular-nums text-zinc-900 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:[color-scheme:dark]"
              />
            </div>
            {!isEditingGrade && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Hora
                </label>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm tabular-nums text-zinc-900 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:[color-scheme:dark]"
                />
              </div>
            )}
          </div>

          {!isEditingGrade && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Aula / Lugar (opcional)
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Ej. Auditorio Principal / Campus Virtual"
                className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:focus:border-zinc-400"
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Descripción / Notas
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Temas a estudiar, requisitos de entrega, materiales..."
              className="w-full resize-none rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none dark:border-zinc-800 dark:bg-[#0C0C0E] dark:text-zinc-100 dark:focus:border-zinc-400"
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            {editingItem ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDelete()}
                className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-950"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Eliminar
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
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
                {editingItem ? (
                  'Guardar cambios'
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" />
                    Guardar
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

interface CalendarPageProps {
  subjects: Subject[];
}

export function CalendarPage({ subjects }: CalendarPageProps) {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDate, setModalDate] = useState<string>(() => toDateKey(new Date()));
  const [editingItem, setEditingItem] = useState<CalendarItem | null>(null);
  const [draggedItem, setDraggedItem] = useState<CalendarItem | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);

  const todayKey = useMemo(() => toDateKey(new Date()), []);

  const loadData = useCallback(async () => {
    try {
      const [eventRows, gradeRows] = await Promise.all([
        eventsRepo.listUpcoming(),
        gradesRepo.listAll(),
      ]);
      setEvents(eventRows);
      setGrades(gradeRows);
    } catch {
      setEvents([]);
      setGrades([]);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const subjectById = useCallback(
    (id: number | null) => subjects.find((s) => s.id === id),
    [subjects],
  );

  const allItems = useMemo<CalendarItem[]>(() => {
    const mappedEvents: CalendarItem[] = events.map((ev) => {
      const [datePart, timePart] = ev.start_at.split('T');
      return {
        key: `event-${ev.id}`,
        source: 'event',
        title: ev.title,
        dateStr: datePart,
        timeStr: timePart ? timePart.slice(0, 5) : null,
        sortKey: ev.start_at,
        subjectId: ev.subject_id,
        typeLabel: EVENT_TYPE_LABELS[ev.event_type] ?? ev.event_type,
        eventType: ev.event_type,
        description: ev.description,
        location: ev.location,
        completed: ev.completed === 1,
        rawEvent: ev,
      };
    });

    const mappedGrades: CalendarItem[] = grades
      .filter((g) => Boolean(g.evaluated_at))
      .map((g) => {
        const dateStr = (g.evaluated_at ?? '').slice(0, 10);
        const corteText = CORTE_LABELS[g.weight] ?? `Corte ${g.weight}`;
        return {
          key: `grade-${g.id}`,
          source: 'grade',
          title: `${g.title} (${g.max_score} pts)`,
          dateStr,
          timeStr: null,
          sortKey: `${dateStr}T23:59`,
          subjectId: g.subject_id,
          typeLabel: corteText,
          eventType: 'grade',
          description:
            g.score !== null
              ? `Obtenido: ${g.score}/${g.max_score} pts`
              : `${corteText} · Evaluación pendiente`,
          location: null,
          completed: g.score !== null,
          rawGrade: g,
        };
      });

    return [...mappedEvents, ...mappedGrades].sort((a, b) =>
      a.sortKey.localeCompare(b.sortKey),
    );
  }, [events, grades]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const item of allItems) {
      const list = map.get(item.dateStr) ?? [];
      list.push(item);
      map.set(item.dateStr, list);
    }
    return map;
  }, [allItems]);

  const itemsGroupedByMonth = useMemo<MonthGroup[]>(() => {
    const groupsMap = new Map<string, MonthGroup>();

    for (const item of allItems) {
      const [yStr, mStr] = item.dateStr.split('-');
      const monthKey = `${yStr}-${mStr}`;
      const monthIndex = Math.max(0, Math.min(11, (Number(mStr) || 1) - 1));
      const monthLabel = `${MONTH_NAMES[monthIndex]} ${yStr}`;

      let group = groupsMap.get(monthKey);
      if (!group) {
        group = { monthKey, monthLabel, items: [] };
        groupsMap.set(monthKey, group);
      }
      group.items.push(item);
    }

    return Array.from(groupsMap.values()).sort((a, b) =>
      a.monthKey.localeCompare(b.monthKey),
    );
  }, [allItems]);

  const handleToggleEvent = async (ev: CalendarEvent) => {
    await eventsRepo.toggleCompleted(ev.id, ev.completed === 0);
    await loadData();
  };

  const handleDeleteItem = async (item: CalendarItem) => {
    if (item.source === 'event' && item.rawEvent) {
      await eventsRepo.remove(item.rawEvent.id);
    } else if (item.source === 'grade' && item.rawGrade) {
      await gradesRepo.remove(item.rawGrade.id);
    }
    await loadData();
  };

  const handleMoveItemToDate = async (
    item: CalendarItem,
    targetDateKey: string,
  ) => {
    if (item.dateStr === targetDateKey) return;

    if (item.source === 'event' && item.rawEvent) {
      const ev = item.rawEvent;
      const newStartAt = item.timeStr
        ? `${targetDateKey}T${item.timeStr}`
        : targetDateKey;
      await eventsRepo.remove(ev.id);
      const created = await eventsRepo.create({
        subject_id: ev.subject_id,
        title: ev.title,
        description: ev.description,
        event_type: ev.event_type,
        start_at: newStartAt,
        end_at: ev.end_at,
        all_day: ev.all_day,
        location: ev.location,
        completed: ev.completed,
      });
      if (
        ev.completed === 1 &&
        created &&
        typeof created === 'object' &&
        'id' in created
      ) {
        await eventsRepo.toggleCompleted((created as { id: number }).id, true);
      }
    } else if (item.source === 'grade' && item.rawGrade) {
      const g = item.rawGrade;
      await gradesRepo.remove(g.id);
      await gradesRepo.create({
        subject_id: g.subject_id,
        title: g.title,
        score: g.score,
        max_score: g.max_score,
        weight: g.weight,
        evaluated_at: targetDateKey,
        notes: g.notes,
      });
    }

    await loadData();
  };

  const handleNavigate = (direction: -1 | 1) => {
    setAnchorDate((prev) => {
      const next = new Date(prev);
      if (viewMode === 'month') {
        next.setMonth(prev.getMonth() + direction);
      } else {
        next.setDate(prev.getDate() + direction * 7);
      }
      return next;
    });
  };

  const headerPeriodLabel = useMemo(() => {
    if (viewMode === 'month') {
      return `${MONTH_NAMES[anchorDate.getMonth()]} ${anchorDate.getFullYear()}`;
    }
    const week = buildWeekCells(anchorDate);
    const first = week[0];
    const last = week[6];
    const firstMonth = MONTH_NAMES[first.getMonth()].slice(0, 3);
    const lastMonth = MONTH_NAMES[last.getMonth()].slice(0, 3);
    if (first.getMonth() === last.getMonth()) {
      return `${first.getDate()} – ${last.getDate()} ${MONTH_NAMES[first.getMonth()]} ${first.getFullYear()}`;
    }
    return `${first.getDate()} ${firstMonth} – ${last.getDate()} ${lastMonth} ${last.getFullYear()}`;
  }, [anchorDate, viewMode]);

  const monthCells = useMemo(() => buildMonthCells(anchorDate), [anchorDate]);
  const weekCells = useMemo(() => buildWeekCells(anchorDate), [anchorDate]);

  const openNewReminderForDate = (dateKey: string) => {
    setEditingItem(null);
    setModalDate(dateKey);
    setModalOpen(true);
  };

  const openEditModalForItem = (item: CalendarItem) => {
    setEditingItem(item);
    setModalDate(item.dateStr);
    setModalOpen(true);
  };

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Calendario"
        subtitle={headerPeriodLabel}
        actions={
          <>
            <div className="inline-flex rounded-md border border-zinc-200 bg-zinc-100/80 p-0.5 dark:border-zinc-800 dark:bg-[#17171B]">
              <button
                type="button"
                onClick={() => setViewMode('month')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === 'month'
                    ? 'bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                Mensual
              </button>
              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  viewMode === 'week'
                    ? 'bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                Semanal
              </button>
            </div>

            <button
              type="button"
              onClick={() => openNewReminderForDate(todayKey)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-zinc-900 px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Nuevo recordatorio
            </button>
          </>
        }
      />

      {/* Full-bleed split-pane calendar */}
      <div className="grid min-h-0 flex-1 grid-cols-12 divide-y divide-zinc-200/90 overflow-hidden lg:divide-x lg:divide-y-0 dark:divide-zinc-800/90">
        {/* Left: Calendar grid */}
        <section className="col-span-12 flex min-h-0 flex-col bg-white lg:col-span-8 xl:col-span-9 dark:bg-[#111114]">
          <div className="flex h-10 shrink-0 items-center justify-between border-b border-zinc-200/80 px-4 dark:border-zinc-800/80">
            <h2 className="text-xs font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
              {headerPeriodLabel}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleNavigate(-1)}
                className="rounded-md border border-zinc-200 p-1 text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800"
                title="Anterior"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setAnchorDate(new Date())}
                className="rounded-md border border-zinc-200 px-2.5 py-0.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => handleNavigate(1)}
                className="rounded-md border border-zinc-200 p-1 text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800"
                title="Siguiente"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {viewMode === 'month' ? (
            <div className="flex min-h-0 flex-1 flex-col overflow-auto">
              <div className="grid grid-cols-7 border-b border-zinc-200/80 bg-[#FBFBFA] dark:border-zinc-800 dark:bg-[#0E0E11]">
                {WEEKDAY_HEADERS.map((label) => (
                  <div
                    key={label}
                    className="border-r border-zinc-200/60 py-1.5 text-center text-[11px] font-medium text-zinc-500 last:border-r-0 dark:border-zinc-800/60 dark:text-zinc-400"
                  >
                    {label}
                  </div>
                ))}
              </div>

              <div className="grid flex-1 grid-cols-7 grid-rows-6">
                {monthCells.map((cellDate) => {
                  const key = toDateKey(cellDate);
                  const isCurrentMonth =
                    cellDate.getMonth() === anchorDate.getMonth();
                  const isToday = key === todayKey;
                  const isDropTarget = dragOverDate === key;
                  const dayItems = itemsByDate.get(key) ?? [];

                  return (
                    <div
                      key={key}
                      onClick={() => openNewReminderForDate(key)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverDate !== key) setDragOverDate(key);
                      }}
                      onDragLeave={() => {
                        if (dragOverDate === key) setDragOverDate(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setDragOverDate(null);
                        if (draggedItem && draggedItem.dateStr !== key) {
                          void handleMoveItemToDate(draggedItem, key);
                        }
                        setDraggedItem(null);
                      }}
                      className={`group flex min-h-[86px] cursor-pointer flex-col border-b border-r border-zinc-200/60 p-1.5 transition-colors hover:bg-zinc-50 dark:border-zinc-800/70 dark:hover:bg-white/[0.02] ${
                        isDropTarget
                          ? 'bg-zinc-100 ring-2 ring-inset ring-zinc-900 dark:bg-zinc-800/70 dark:ring-zinc-200'
                          : isToday
                            ? 'bg-zinc-900/[0.025] dark:bg-white/[0.03]'
                            : isCurrentMonth
                              ? 'bg-white dark:bg-[#111114]'
                              : 'bg-[#FBFBFA] dark:bg-[#0D0D10]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-xs tabular-nums ${
                            isToday
                              ? 'bg-zinc-900 font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950'
                              : isCurrentMonth
                                ? 'font-medium text-zinc-700 dark:text-zinc-300'
                                : 'text-zinc-400 dark:text-zinc-600'
                          }`}
                        >
                          {cellDate.getDate()}
                        </span>
                        <span className="opacity-0 transition-opacity group-hover:opacity-100">
                          <Plus className="h-3.5 w-3.5 text-zinc-400" />
                        </span>
                      </div>

                      <div className="mt-1 space-y-1 overflow-hidden">
                        {dayItems.slice(0, 3).map((item) => {
                          const subj = subjectById(item.subjectId);
                          const accent = subj?.color ?? '#3b82f6';
                          return (
                            <div
                              key={item.key}
                              draggable
                              onDragStart={(e) => {
                                e.stopPropagation();
                                setDraggedItem(item);
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragEnd={() => {
                                setDraggedItem(null);
                                setDragOverDate(null);
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditModalForItem(item);
                              }}
                              className={`group/item flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[11px] font-medium tabular-nums transition-opacity hover:opacity-85 ${
                                item.completed
                                  ? 'bg-zinc-100 text-zinc-400 line-through dark:bg-zinc-800/80 dark:text-zinc-500'
                                  : 'bg-zinc-100/90 text-zinc-800 dark:bg-white/[0.06] dark:text-zinc-200'
                              }`}
                              title={`Clic para editar/mover o arrastra a otro día · ${item.title}${item.timeStr ? ` (${item.timeStr})` : ''}`}
                            >
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: accent }}
                              />
                              <span className="min-w-0 flex-1 truncate">
                                {item.timeStr ? `${item.timeStr} ` : ''}
                                {item.title}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleDeleteItem(item);
                                }}
                                title="Eliminar"
                                className="hidden shrink-0 rounded p-0.5 text-zinc-400 hover:text-rose-500 group-hover/item:inline-flex"
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            </div>
                          );
                        })}
                        {dayItems.length > 3 && (
                          <p className="px-1 text-[10px] font-medium tabular-nums text-zinc-400">
                            +{dayItems.length - 3} más
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid flex-1 grid-cols-7 overflow-auto">
              {weekCells.map((cellDate, idx) => {
                const key = toDateKey(cellDate);
                const isToday = key === todayKey;
                const isDropTarget = dragOverDate === key;
                const dayItems = itemsByDate.get(key) ?? [];

                return (
                  <div
                    key={key}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverDate !== key) setDragOverDate(key);
                    }}
                    onDragLeave={() => {
                      if (dragOverDate === key) setDragOverDate(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setDragOverDate(null);
                      if (draggedItem && draggedItem.dateStr !== key) {
                        void handleMoveItemToDate(draggedItem, key);
                      }
                      setDraggedItem(null);
                    }}
                    className={`flex min-w-[130px] flex-col border-r border-zinc-200/70 last:border-r-0 dark:border-zinc-800/70 ${
                      isDropTarget
                        ? 'bg-zinc-100 ring-2 ring-inset ring-zinc-900 dark:bg-zinc-800/60 dark:ring-zinc-200'
                        : ''
                    }`}
                  >
                    <div
                      onClick={() => openNewReminderForDate(key)}
                      className={`cursor-pointer border-b border-zinc-200/80 px-3 py-2 text-center transition-colors hover:bg-zinc-100/70 dark:border-zinc-800 dark:hover:bg-white/[0.03] ${
                        isToday
                          ? 'bg-zinc-900/[0.03] dark:bg-white/[0.04]'
                          : 'bg-[#FBFBFA] dark:bg-[#0E0E11]'
                      }`}
                    >
                      <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        {WEEKDAY_HEADERS[idx]}
                      </p>
                      <p
                        className={`mx-auto mt-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                          isToday
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                            : 'text-zinc-800 dark:text-zinc-200'
                        }`}
                      >
                        {cellDate.getDate()}
                      </p>
                    </div>

                    <div className="flex-1 space-y-2 p-2">
                      {dayItems.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => openNewReminderForDate(key)}
                          className="flex w-full items-center justify-center rounded-md border border-dashed border-zinc-200 py-5 text-[11px] text-zinc-400 transition-colors hover:border-zinc-400 hover:text-zinc-700 dark:border-zinc-800 dark:text-zinc-500 dark:hover:border-zinc-600 dark:hover:text-zinc-300"
                        >
                          + Añadir
                        </button>
                      ) : (
                        dayItems.map((item) => {
                          const subj = subjectById(item.subjectId);
                          const accent = subj?.color ?? '#3b82f6';
                          return (
                            <div
                              key={item.key}
                              draggable
                              onDragStart={(e) => {
                                e.stopPropagation();
                                setDraggedItem(item);
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragEnd={() => {
                                setDraggedItem(null);
                                setDragOverDate(null);
                              }}
                              onClick={() => openEditModalForItem(item)}
                              className="cursor-pointer rounded-md border border-zinc-200/90 bg-white p-2.5 transition-colors hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#16161A] dark:hover:border-zinc-600"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                                  <span
                                    className="h-1.5 w-1.5 rounded-full"
                                    style={{ backgroundColor: accent }}
                                  />
                                  {item.typeLabel}
                                </span>
                                <div className="flex items-center gap-1">
                                  {item.rawEvent && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void handleToggleEvent(item.rawEvent!);
                                      }}
                                      className="text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400"
                                      title="Marcar completado"
                                    >
                                      {item.completed ? (
                                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                                      ) : (
                                        <Circle className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openEditModalForItem(item);
                                    }}
                                    className="text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
                                    title="Editar / mover fecha"
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleDeleteItem(item);
                                    }}
                                    className="text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400"
                                    title="Eliminar"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                              <p
                                className={`mt-1.5 text-xs font-semibold ${
                                  item.completed
                                    ? 'text-zinc-400 line-through'
                                    : 'text-zinc-900 dark:text-zinc-100'
                                }`}
                              >
                                {item.title}
                              </p>
                              {subj && (
                                <p className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                                  {subj.name}
                                </p>
                              )}
                              {item.timeStr && (
                                <p className="mt-1 flex items-center gap-1 text-[10px] tabular-nums text-zinc-400">
                                  <Clock className="h-3 w-3" />
                                  {item.timeStr}
                                </p>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right panel: Evaluations & events grouped by month */}
        <aside className="col-span-12 flex min-h-0 flex-col bg-[#FBFBFA] lg:col-span-4 xl:col-span-3 dark:bg-[#0E0E11]">
          <div className="flex h-10 shrink-0 items-center justify-between border-b border-zinc-200/80 px-4 dark:border-zinc-800/80">
            <div className="flex items-center gap-2">
              <Bell className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
              <h2 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Evaluaciones y eventos
              </h2>
            </div>
            <span className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-zinc-600 dark:border-zinc-800 dark:bg-[#17171B] dark:text-zinc-400">
              {allItems.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            {itemsGroupedByMonth.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 py-12 text-center">
                <CalendarIcon className="h-8 w-8 text-zinc-300 dark:text-zinc-700" />
                <p className="mt-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Sin evaluaciones asignadas
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Añade un recordatorio en el calendario o registra evaluaciones
                  con fecha en Notas.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {itemsGroupedByMonth.map((group) => (
                  <section key={group.monthKey} className="space-y-2">
                    <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-200/80 bg-[#FBFBFA]/95 px-1 py-1.5 backdrop-blur-xs dark:border-zinc-800 dark:bg-[#0E0E11]/95">
                      <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        {group.monthLabel}
                      </span>
                      <span className="text-[11px] tabular-nums text-zinc-400">
                        {group.items.length}
                      </span>
                    </div>

                    <ul className="space-y-2">
                      {group.items.map((item) => {
                        const subj = subjectById(item.subjectId);
                        const accent = subj?.color ?? '#3b82f6';
                        const diff = daysBetween(todayKey, item.dateStr);
                        const urgent = !item.completed && diff >= 0 && diff <= 2;

                        return (
                          <li
                            key={item.key}
                            onClick={() => openEditModalForItem(item)}
                            className={`cursor-pointer rounded-lg border border-zinc-200/90 bg-white p-3 transition-colors hover:border-zinc-400 dark:border-zinc-800/90 dark:bg-[#131317] dark:hover:border-zinc-600 ${
                              item.completed ? 'opacity-65' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-medium tabular-nums ${
                                  item.completed
                                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : diff < 0
                                      ? 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
                                      : urgent
                                        ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                        : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                                }`}
                              >
                                {item.completed
                                  ? item.source === 'grade'
                                    ? 'Calificada'
                                    : 'Completado'
                                  : proximityLabel(todayKey, item.dateStr)}
                              </span>

                              <div className="flex items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                                  {item.source === 'grade' && (
                                    <GraduationCap className="h-3 w-3 text-zinc-400" />
                                  )}
                                  {item.typeLabel}
                                </span>
                                {item.rawEvent && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleToggleEvent(item.rawEvent!);
                                    }}
                                    title={
                                      item.completed
                                        ? 'Marcar como pendiente'
                                        : 'Completar'
                                    }
                                    className="text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400"
                                  >
                                    {item.completed ? (
                                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                                    ) : (
                                      <Circle className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEditModalForItem(item);
                                  }}
                                  title="Editar / mover fecha"
                                  className="text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleDeleteItem(item);
                                  }}
                                  title="Eliminar"
                                  className="text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="mt-2 flex items-center gap-2">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: accent }}
                              />
                              <p
                                className={`truncate text-xs font-semibold ${
                                  item.completed
                                    ? 'text-zinc-400 line-through'
                                    : 'text-zinc-900 dark:text-zinc-100'
                                }`}
                              >
                                {item.title}
                              </p>
                            </div>
                            <p className="mt-0.5 pl-4 text-[11px] text-zinc-500 dark:text-zinc-400">
                              {subj?.name ?? 'General'}
                            </p>

                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 pl-4 text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                              <span className="inline-flex items-center gap-1 font-medium text-zinc-700 dark:text-zinc-300">
                                <Clock className="h-3 w-3 text-zinc-400" />
                                {formatShortDate(item.dateStr)}
                                {item.timeStr ? ` · ${item.timeStr}` : ''}
                              </span>
                              {item.location && (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3 w-3" />
                                  {item.location}
                                </span>
                              )}
                            </div>

                            {item.description && (
                              <p className="mt-1.5 pl-4 text-xs text-zinc-500 dark:text-zinc-400">
                                {item.description}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      <EventModal
        open={modalOpen}
        defaultDate={modalDate}
        editingItem={editingItem}
        subjects={subjects}
        onClose={() => {
          setModalOpen(false);
          setEditingItem(null);
        }}
        onSaved={loadData}
        onDeleteItem={handleDeleteItem}
      />
    </div>
  );
}