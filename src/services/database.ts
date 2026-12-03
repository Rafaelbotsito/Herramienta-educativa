import Database from '@tauri-apps/plugin-sql';
import type {
  CalendarEvent,
  Grade,
  NewCalendarEvent,
  NewGrade,
  NewScheduleEntry,
  NewSubject,
  ScheduleEntry,
  Subject,
} from '../types';

const DB_PATH = 'sqlite:unidesk.db';

let dbPromise: Promise<Database> | null = null;

/**
 * Returns a singleton connection to the local SQLite database (`unidesk.db`).
 * Enables SQLite foreign key constraints on initial connection.
 */
export async function getDatabase(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = Database.load(DB_PATH)
      .then(async (db) => {
        await db.execute('PRAGMA foreign_keys = ON;');
        return db;
      })
      .catch((error) => {
        dbPromise = null;
        throw error;
      });
  }
  return dbPromise;
}

// ─── Subjects ────────────────────────────────────────────────────────────────

export const subjectsRepo = {
  async list(): Promise<Subject[]> {
    const db = await getDatabase();
    return db.select<Subject[]>('SELECT * FROM subjects ORDER BY name ASC;');
  },

  async create(input: NewSubject): Promise<number> {
    const db = await getDatabase();
    const res = await db.execute(
      `INSERT INTO subjects (name, code, professor, credits, color, semester, folder_path)
       VALUES ($1, $2, $3, $4, $5, $6, $7);`,
      [
        input.name,
        input.code,
        input.professor,
        input.credits,
        input.color,
        input.semester,
        input.folder_path,
      ],
    );
    return res.lastInsertId ?? 0;
  },

  async update(id: number, input: Partial<NewSubject>): Promise<void> {
    const db = await getDatabase();
    await db.execute(
      `UPDATE subjects SET
         name       = COALESCE($1, name),
         code       = COALESCE($2, code),
         professor  = COALESCE($3, professor),
         credits    = COALESCE($4, credits),
         color      = COALESCE($5, color),
         semester   = COALESCE($6, semester)
       WHERE id = $7;`,
      [
        input.name ?? null,
        input.code ?? null,
        input.professor ?? null,
        input.credits ?? null,
        input.color ?? null,
        input.semester ?? null,
        id,
      ],
    );
  },

  async remove(id: number): Promise<void> {
    const db = await getDatabase();
    await db.execute('DELETE FROM subjects WHERE id = $1;', [id]);
  },
};

// ─── Grades ───────────────────────────────────────────────────────────────────

export const gradesRepo = {
  async listBySubject(subjectId: number): Promise<Grade[]> {
    const db = await getDatabase();
    return db.select<Grade[]>(
      'SELECT * FROM grades WHERE subject_id = $1 ORDER BY id ASC;',
      [subjectId],
    );
  },

  async listAll(): Promise<Grade[]> {
    const db = await getDatabase();
    return db.select<Grade[]>(
      'SELECT * FROM grades ORDER BY subject_id ASC, id ASC;',
    );
  },

  async create(input: NewGrade): Promise<number> {
    const db = await getDatabase();
    const res = await db.execute(
      `INSERT INTO grades (subject_id, title, score, max_score, weight, evaluated_at, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7);`,
      [
        input.subject_id,
        input.title,
        input.score,
        input.max_score,
        input.weight,
        input.evaluated_at,
        input.notes,
      ],
    );
    return res.lastInsertId ?? 0;
  },

  async updateScore(id: number, score: number | null): Promise<void> {
    const db = await getDatabase();
    await db.execute('UPDATE grades SET score = $1 WHERE id = $2;', [score, id]);
  },

  async remove(id: number): Promise<void> {
    const db = await getDatabase();
    await db.execute('DELETE FROM grades WHERE id = $1;', [id]);
  },
};

// ─── Events ───────────────────────────────────────────────────────────────────

export const eventsRepo = {
  async listUpcoming(): Promise<CalendarEvent[]> {
    const db = await getDatabase();
    return db.select<CalendarEvent[]>(
      'SELECT * FROM events ORDER BY start_at ASC, id ASC;',
    );
  },

  async create(input: NewCalendarEvent): Promise<number> {
    const db = await getDatabase();
    const res = await db.execute(
      `INSERT INTO events (subject_id, title, description, event_type, start_at, end_at, all_day, location, completed)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);`,
      [
        input.subject_id,
        input.title,
        input.description,
        input.event_type,
        input.start_at,
        input.end_at,
        input.all_day,
        input.location,
        input.completed,
      ],
    );
    return res.lastInsertId ?? 0;
  },

  async toggleCompleted(id: number, completed: boolean): Promise<void> {
    const db = await getDatabase();
    await db.execute('UPDATE events SET completed = $1 WHERE id = $2;', [
      completed ? 1 : 0,
      id,
    ]);
  },

  async remove(id: number): Promise<void> {
    const db = await getDatabase();
    await db.execute('DELETE FROM events WHERE id = $1;', [id]);
  },
};

// ─── Schedules ────────────────────────────────────────────────────────────────

export const schedulesRepo = {
  async listAll(): Promise<ScheduleEntry[]> {
    const db = await getDatabase();
    return db.select<ScheduleEntry[]>(
      'SELECT * FROM schedules ORDER BY day_of_week ASC, start_time ASC;',
    );
  },

  async create(input: NewScheduleEntry): Promise<number> {
    const db = await getDatabase();
    const res = await db.execute(
      `INSERT INTO schedules (subject_id, day_of_week, start_time, end_time, classroom, session_type)
       VALUES ($1, $2, $3, $4, $5, $6);`,
      [
        input.subject_id,
        input.day_of_week,
        input.start_time,
        input.end_time,
        input.classroom,
        input.session_type,
      ],
    );
    return res.lastInsertId ?? 0;
  },

  async remove(id: number): Promise<void> {
    const db = await getDatabase();
    await db.execute('DELETE FROM schedules WHERE id = $1;', [id]);
  },
};
