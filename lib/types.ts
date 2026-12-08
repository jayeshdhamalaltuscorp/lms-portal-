/**
 * Row types for the database tables (see supabase/migrations).
 * Once the Supabase project exists you can replace these with generated
 * types: `npx supabase gen types typescript --project-id <id>`.
 */

export type UserRole = "student" | "admin";
export type QuestionType = "single" | "multiple" | "true_false";
export type CourseDifficulty = "beginner" | "intermediate" | "advanced";

export interface ProfileRow {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  role: UserRole;
  is_suspended: boolean;
  created_at: string;
  updated_at: string;
}

export interface CourseRow {
  id: string;
  slug: string;
  title: string;
  short_description: string;
  description: string;
  thumbnail_path: string | null;
  category: string;
  difficulty: CourseDifficulty;
  is_published: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface LevelRow {
  id: string;
  course_id: string;
  title: string;
  description: string;
  position: number;
}

export interface LessonRow {
  id: string;
  level_id: string;
  course_id: string;
  title: string;
  content: string;
  video_path: string | null;
  duration_seconds: number;
  position: number;
}

export interface TestRow {
  id: string;
  level_id: string;
  course_id: string;
  title: string;
  description: string;
  pass_percentage: number;
  time_limit_minutes: number;
  max_attempts: number;
  questions_per_attempt: number | null;
}

export interface QuestionRow {
  id: string;
  test_id: string;
  type: QuestionType;
  prompt: string;
  explanation: string;
  position: number;
}

export interface QuestionOptionRow {
  id: string;
  question_id: string;
  label: string;
  is_correct: boolean;
  position: number;
}

export interface TestAttemptRow {
  id: string;
  user_id: string;
  test_id: string;
  course_id: string;
  attempt_number: number;
  question_ids: string[];
  answers: Record<string, string[]> | null;
  score: number | null;
  total: number | null;
  percentage: number | null;
  passed: boolean | null;
  started_at: string;
  expires_at: string;
  submitted_at: string | null;
  voided_at: string | null;
}

export interface CertificateRow {
  id: string;
  code: string;
  user_id: string;
  course_id: string;
  issued_at: string;
}
