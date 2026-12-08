import "server-only";
import { ApiError, notFoundError } from "@/lib/api";
import { checkReadiness, type Readiness, type ReadinessLevel } from "@/lib/readiness";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Admin-side view of a course's structure, used to enforce the content rules:
 * a test needs lessons in its level, a published course must stay complete.
 */

interface LevelRow {
  id: string;
  title: string;
  position: number;
  lessons: Array<{ id: string; title: string; video_path: string | null; content: string }>;
  tests: TestRow | TestRow[] | null;
}

interface TestRow {
  id: string;
  question_count: number;
  questions_per_attempt: number | null;
}

export async function getCourseReadiness(courseId: string): Promise<Readiness> {
  const db = createAdminClient();
  const [{ data: course, error: courseError }, { data: levels, error: levelsError }] = await Promise.all([
    db.from("courses").select("short_description, thumbnail_path").eq("id", courseId).maybeSingle(),
    db
      .from("levels")
      .select("id, title, position, lessons(id, title, video_path, content), tests(id, question_count, questions_per_attempt)")
      .eq("course_id", courseId)
      .order("position"),
  ]);
  if (courseError || levelsError) throw new ApiError(500, "Could not check the course.");
  if (!course) throw notFoundError("Course not found.");

  return checkReadiness(
    { shortDescription: course.short_description ?? "", hasThumbnail: Boolean(course.thumbnail_path) },
    ((levels ?? []) as LevelRow[]).map(toReadinessLevel),
  );
}

export function toReadinessLevel(level: LevelRow): ReadinessLevel {
  const test = Array.isArray(level.tests) ? (level.tests[0] ?? null) : level.tests;
  return {
    title: level.title,
    lessons: level.lessons.map((l) => ({ title: l.title, hasVideo: Boolean(l.video_path), hasNotes: Boolean(l.content?.trim()) })),
    test: test ? { questionCount: test.question_count, questionsPerAttempt: test.questions_per_attempt } : null,
  };
}

/** Level with its course's publish state, for the delete guards. */
export async function getLevelContext(levelId: string) {
  const { data, error } = await createAdminClient()
    .from("levels")
    .select("id, title, course_id, courses(is_published), lessons(id), tests(id)")
    .eq("id", levelId)
    .maybeSingle();
  if (error) throw new ApiError(500, "Could not load the level.");
  if (!data) throw notFoundError("Level not found.");

  const row = data as unknown as {
    id: string;
    title: string;
    course_id: string;
    courses: { is_published: boolean } | null;
    lessons: Array<{ id: string }>;
    tests: { id: string } | Array<{ id: string }> | null;
  };
  const test = Array.isArray(row.tests) ? (row.tests[0] ?? null) : row.tests;
  return {
    id: row.id,
    title: row.title,
    courseId: row.course_id,
    coursePublished: Boolean(row.courses?.is_published),
    lessonCount: row.lessons.length,
    testId: test?.id ?? null,
  };
}
