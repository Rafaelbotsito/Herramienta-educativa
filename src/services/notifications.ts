import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from '@tauri-apps/plugin-notification';
import { eventsRepo, gradesRepo, subjectsRepo } from './database';

const NOTIFIED_STORAGE_KEY = 'unidesk-notified-events';
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function getNotifiedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(NOTIFIED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveNotifiedIds(ids: Set<string>): void {
  try {
    // Keep only last 300 entries to prevent unbounded growth
    const arr = Array.from(ids).slice(-300);
    localStorage.setItem(NOTIFIED_STORAGE_KEY, JSON.stringify(arr));
  } catch {
    // Ignore storage errors
  }
}

function parseEventDate(rawDate: string): Date | null {
  if (!rawDate) return null;
  // If date-only string like "2026-12-01", treat as 09:00 local time
  const normalized =
    /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? `${rawDate}T09:00:00` : rawDate;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatReadableDate(date: Date): string {
  return date.toLocaleString('es-VE', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function ensureNotificationPermission(): Promise<boolean> {
  try {
    let granted = await isPermissionGranted();
    if (!granted) {
      const perm = await requestPermission();
      granted = perm === 'granted';
    }
    return granted;
  } catch {
    return false;
  }
}

/**
 * Checks upcoming calendar events and scheduled grades.
 * If an unnotified event/evaluation is due within the next 24 hours (and hasn't passed yet),
 * fires a native OS notification and marks it as notified.
 */
export async function checkAndSendDueNotifications(): Promise<void> {
  const granted = await ensureNotificationPermission();
  if (!granted) return;

  const now = Date.now();
  const notified = getNotifiedIds();
  let changed = false;

  try {
    const [subjects, events, grades] = await Promise.all([
      subjectsRepo.list(),
      eventsRepo.listUpcoming(),
      gradesRepo.listAll(),
    ]);

    const subjectMap = new Map(subjects.map((s) => [s.id, s.name]));

    // 1. Check Calendar Events
    for (const ev of events) {
      if (ev.completed) continue;
      const key = `event-${ev.id}-${ev.start_at}`;
      if (notified.has(key)) continue;

      const evDate = parseEventDate(ev.start_at);
      if (!evDate) continue;

      const diff = evDate.getTime() - now;
      if (diff > 0 && diff <= ONE_DAY_MS) {
        const subjectName = ev.subject_id
          ? subjectMap.get(ev.subject_id) ?? 'General'
          : 'General';
        sendNotification({
          title: `Recordatorio UniDesk · ${subjectName}`,
          body: `${ev.title} (${formatReadableDate(evDate)})`,
        });
        notified.add(key);
        changed = true;
      }
    }

    // 2. Check Scheduled Grades (Evaluations with evaluated_at)
    for (const gr of grades) {
      if (!gr.evaluated_at || gr.score !== null) continue;
      const key = `grade-${gr.id}-${gr.evaluated_at}`;
      if (notified.has(key)) continue;

      const grDate = parseEventDate(gr.evaluated_at);
      if (!grDate) continue;

      const diff = grDate.getTime() - now;
      if (diff > 0 && diff <= ONE_DAY_MS) {
        const subjectName = subjectMap.get(gr.subject_id) ?? 'Materia';
        sendNotification({
          title: `Evaluación próxima · ${subjectName}`,
          body: `${gr.title} (${gr.weight}%) — ${formatReadableDate(grDate)}`,
        });
        notified.add(key);
        changed = true;
      }
    }

    if (changed) {
      saveNotifiedIds(notified);
    }
  } catch {
    // Silent fail on background check (e.g., before DB is ready)
  }
}
