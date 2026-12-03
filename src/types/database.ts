export interface Subject {
  id: number;
  name: string;
  code: string | null;
  professor: string | null;
  credits: number;
  color: string;
  semester: string | null;
  folder_path: string | null;
  created_at: string;
}

export type NewSubject = Omit<Subject, 'id' | 'created_at'>;

export interface Grade {
  id: number;
  subject_id: number;
  title: string;
  score: number | null;
  max_score: number;
  weight: number;
  evaluated_at: string | null;
  notes: string | null;
  created_at: string;
}

export type NewGrade = Omit<Grade, 'id' | 'created_at'>;

export type EventType = 'exam' | 'assignment' | 'class' | 'reminder' | 'task';

export interface CalendarEvent {
  id: number;
  subject_id: number | null;
  title: string;
  description: string | null;
  event_type: EventType;
  start_at: string;
  end_at: string | null;
  all_day: number;
  location: string | null;
  completed: number;
  created_at: string;
}

export type NewCalendarEvent = Omit<CalendarEvent, 'id' | 'created_at'>;

export type SessionType = 'lecture' | 'lab' | 'tutorial';

export interface ScheduleEntry {
  id: number;
  subject_id: number;
  day_of_week: number; // 1 (Lunes) .. 7 (Domingo)
  start_time: string; // HH:MM
  end_time: string;   // HH:MM
  classroom: string | null;
  session_type: SessionType;
  created_at: string;
}

export type NewScheduleEntry = Omit<ScheduleEntry, 'id' | 'created_at'>;
