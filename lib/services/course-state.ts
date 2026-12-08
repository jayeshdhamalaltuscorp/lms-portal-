import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SessionUser } from "@/lib/auth";
import type { CourseRow } from "@/lib/types";

/**
 * THE unlock rules — single source of truth for pages and API routes.
 *
 *  • Level 1 is unlocked once the student is enrolled.
 *  • Level N is unlocked when every earlier level is completed.
 *  • A level is completed when all of its lessons are completed AND its
 *    test has been passed (a level without a test only needs its lessons).
 *  • Lessons inside an unlocked level can be watched in any order.
 *  • A level test can be started when the level is unlocked, all its lessons
 *    are completed, it has not been passed yet and attempts remain.
 *  • Admins can preview everything.
 *  • Unfinished content is hidden from students: a level with no lessons is
 *    skipped, and a test with no questions yet does not block anyone.
 *
 * Watch time is the length of the parts of each video actually watched
 * (see record_watch_progress), never more than the video itself.
 */

export interface LessonState {
  id: string;
  title: string;
  position: number;
  durationSeconds: number;
  hasVideo: boolean;
  completed: boolean;
  watchedSeconds: number;
  lastPosition: number;
}

export interface LevelTestState {
  id: string;
  title: string;
  passPercentage: number;
  timeLimitMinutes: number;
  maxAttempts: number;
  questionCount: number;
  attemptsUsed: number;
  attemptsLeft: number;
  passed: boolean;
  bestPercentage: number | null;
  hasOpenAttempt: boolean;
}

export type TestAvailability =
  | "available"
  | "in_progress"
  | "passed"
  | "level_locked"
  | "lessons_incomplete"
  | "no_attempts_left";

export interface LevelState {
  id: string;
  title: string;
  description: string;
  position: number;
  /** 1-based number shown to users ("Level 1"). */
  number: number;
  lessons: LessonState[];
  test: LevelTestState | null;
  isUnlocked: boolean;
  lessonsCompleted: number;
  allLessonsCompleted: boolean;
  isCompleted: boolean;
  testAvailability: TestAvailability | null;
  /** Total video length of the level. */
  durationSeconds: number;
  /** Seconds of the level's videos actually watched. */
  watchedSeconds: number;
}

export interface CourseState {
  course: CourseRow;
  isEnrolled: boolean;
  isPreview: boolean;
  enrolledAt: string | null;
  levels: LevelState[];
  totalLessons: number;
  completedLessons: number;
  totalDurationSeconds: number;
  /** Seconds of the course's videos actually watched. */
  watchedSeconds: number;
  progressPercent: number;
  isCompleted: boolean;
  /** Where "Continue learning" should go. */
  nextLessonId: string | null;
}

interface LevelQueryRow {
  id: string;
  title: string;
  description: string;
  position: number;
  lessons: Array<{ id: string; title: string; position: number; duration_seconds: number; video_path: string | null }>;
  tests: TestQueryRow | TestQueryRow[] | null;
}

interface TestQueryRow {
  id: string;
  title: string;
  pass_percentage: number;
  time_limit_minutes: number;
  max_attempts: number;
  question_count: number;
}

export async function getCourseState(
  db: SupabaseClient,
  course: CourseRow,
  user: SessionUser | null,
): Promise<CourseState> {
  const isAdmin = user?.role === "admin";

  const levelsQuery = db
    .from("levels")
    .select(
      "id, title, description, position, lessons(id, title, position, duration_seconds, video_path), tests(id, title, pass_percentage, time_limit_minutes, max_attempts, question_count)",
    )
    .eq("course_id", course.id)
    .order("position", { ascending: true })
    .order("position", { ascending: true, referencedTable: "lessons" });

  const [levelsRes, enrollmentRes, progressRes, attemptsRes] = await Promise.all([
    levelsQuery,
    user
      ? db.from("enrollments").select("enrolled_at").eq("user_id", user.id).eq("course_id", course.id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    user
      ? db
          .from("lesson_progress")
          .select("lesson_id, watched_seconds, last_position, completed_at")
          .eq("user_id", user.id)
          .eq("course_id", course.id)
      : Promise.resolve({ data: [], error: null }),
    user
      ? db
          .from("test_attempts")
          .select("test_id, passed, percentage, submitted_at")
          .eq("user_id", user.id)
          .eq("course_id", course.id)
          .is("voided_at", null)
      : Promise.resolve({ data: [], error: null }),
  ]);

  for (const res of [levelsRes, enrollmentRes, progressRes, attemptsRes]) {
    if (res.error) throw new Error(`Failed to load course state: ${res.error.message}`);
  }

  // Students never see levels that have no lessons yet.
  const levelRows = ((levelsRes.data ?? []) as LevelQueryRow[]).filter(
    (row) => isAdmin || (row.lessons?.length ?? 0) > 0,
  );
  const enrolledAt = (enrollmentRes.data as { enrolled_at: string } | null)?.enrolled_at ?? null;
  const isEnrolled = enrolledAt !== null;

  const progressByLesson = new Map(
    ((progressRes.data ?? []) as Array<{
      lesson_id: string;
      watched_seconds: number;
      last_position: number;
      completed_at: string | null;
    }>).map((p) => [p.lesson_id, p]),
  );

  const attemptsByTest = new Map<string, Array<{ passed: boolean | null; percentage: number | null; submitted_at: string | null }>>();
  for (const a of (attemptsRes.data ?? []) as Array<{
    test_id: string;
    passed: boolean | null;
    percentage: number | null;
    submitted_at: string | null;
  }>) {
    const list = attemptsByTest.get(a.test_id) ?? [];
    list.push(a);
    attemptsByTest.set(a.test_id, list);
  }

  let previousLevelsCompleted = true;
  let totalLessons = 0;
  let completedLessons = 0;
  let totalDurationSeconds = 0;
  let totalWatchedSeconds = 0;

  const levels: LevelState[] = levelRows.map((row, index) => {
    const lessons: LessonState[] = [...(row.lessons ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((lesson) => {
        const progress = progressByLesson.get(lesson.id);
        return {
          id: lesson.id,
          title: lesson.title,
          position: lesson.position,
          durationSeconds: lesson.duration_seconds,
          hasVideo: Boolean(lesson.video_path),
          completed: Boolean(progress?.completed_at),
          // A replaced, shorter video can leave old ranges behind: never show more than its length.
          watchedSeconds: lesson.video_path ? Math.min(progress?.watched_seconds ?? 0, lesson.duration_seconds) : 0,
          lastPosition: progress?.last_position ?? 0,
        };
      });

    const rawTest = Array.isArray(row.tests) ? (row.tests[0] ?? null) : row.tests;
    // A test without questions is still being written: students skip it.
    const testRow = rawTest && (isAdmin || rawTest.question_count > 0) ? rawTest : null;
    let test: LevelTestState | null = null;
    if (testRow) {
      const attempts = attemptsByTest.get(testRow.id) ?? [];
      const submitted = attempts.filter((a) => a.submitted_at);
      const percentages = submitted.map((a) => Number(a.percentage ?? 0));
      test = {
        id: testRow.id,
        title: testRow.title,
        passPercentage: testRow.pass_percentage,
        timeLimitMinutes: testRow.time_limit_minutes,
        maxAttempts: testRow.max_attempts,
        questionCount: testRow.question_count,
        attemptsUsed: attempts.length,
        attemptsLeft: Math.max(0, testRow.max_attempts - attempts.length),
        passed: attempts.some((a) => a.passed === true),
        bestPercentage: percentages.length ? Math.max(...percentages) : null,
        hasOpenAttempt: attempts.some((a) => !a.submitted_at),
      };
    }

    const lessonsCompleted = lessons.filter((l) => l.completed).length;
    const allLessonsCompleted = lessonsCompleted === lessons.length;
    const isUnlocked = isAdmin || (isEnrolled && previousLevelsCompleted);
    const isCompleted = isEnrolled && allLessonsCompleted && (test ? test.passed : true);

    let testAvailability: TestAvailability | null = null;
    if (test) {
      if (test.passed) testAvailability = "passed";
      else if (!isUnlocked) testAvailability = "level_locked";
      else if (test.hasOpenAttempt) testAvailability = "in_progress";
      else if (!allLessonsCompleted && !isAdmin) testAvailability = "lessons_incomplete";
      else if (test.attemptsLeft <= 0 && !isAdmin) testAvailability = "no_attempts_left";
      else testAvailability = "available";
    }

    const durationSeconds = lessons.reduce((sum, l) => sum + (l.hasVideo ? l.durationSeconds : 0), 0);
    const watchedSeconds = lessons.reduce((sum, l) => sum + l.watchedSeconds, 0);

    previousLevelsCompleted = previousLevelsCompleted && isCompleted;
    totalLessons += lessons.length;
    completedLessons += lessonsCompleted;
    totalDurationSeconds += durationSeconds;
    totalWatchedSeconds += watchedSeconds;

    return {
      id: row.id,
      title: row.title,
      description: row.description,
      position: row.position,
      number: index + 1,
      lessons,
      test,
      isUnlocked,
      lessonsCompleted,
      allLessonsCompleted,
      isCompleted,
      testAvailability,
      durationSeconds,
      watchedSeconds,
    };
  });

  const isCompleted = isEnrolled && levels.length > 0 && levels.every((l) => l.isCompleted);

  // First unfinished lesson in an unlocked level, else the first lesson.
  let nextLessonId: string | null = null;
  for (const level of levels) {
    if (!level.isUnlocked) break;
    const next = level.lessons.find((l) => !l.completed);
    if (next) {
      nextLessonId = next.id;
      break;
    }
  }
  nextLessonId ??= levels[0]?.lessons[0]?.id ?? null;

  return {
    course,
    isEnrolled,
    isPreview: isAdmin && !isEnrolled,
    enrolledAt,
    levels,
    totalLessons,
    completedLessons,
    totalDurationSeconds,
    watchedSeconds: totalWatchedSeconds,
    progressPercent: totalLessons ? Math.round((completedLessons / totalLessons) * 100) : 0,
    isCompleted,
    nextLessonId,
  };
}

/** Finds the level that contains a lesson. */
export function findLessonInState(state: CourseState, lessonId: string) {
  for (const level of state.levels) {
    const lesson = level.lessons.find((l) => l.id === lessonId);
    if (lesson) return { level, lesson };
  }
  return null;
}

export const COURSE_COLUMNS =
  "id, slug, title, short_description, description, thumbnail_path, category, difficulty, is_published, created_by, created_at, updated_at";

/** Loads a course visible to the given client (RLS decides visibility). */
export async function getCourseBySlug(db: SupabaseClient, slug: string): Promise<CourseRow | null> {
  const { data, error } = await db.from("courses").select(COURSE_COLUMNS).eq("slug", slug).maybeSingle();
  if (error) throw new Error(`Failed to load course: ${error.message}`);
  return data as CourseRow | null;
}

export async function getCourseById(db: SupabaseClient, id: string): Promise<CourseRow | null> {
  const { data, error } = await db.from("courses").select(COURSE_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(`Failed to load course: ${error.message}`);
  return data as CourseRow | null;
}
