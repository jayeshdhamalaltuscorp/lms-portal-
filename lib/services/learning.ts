import "server-only";
import { ApiError, forbidden, notFoundError } from "@/lib/api";
import type { SessionUser } from "@/lib/auth";
import { COMPLETION_THRESHOLD, VIDEO_URL_TTL_SECONDS } from "@/lib/constants";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { findLessonInState, getCourseById, getCourseState, type CourseState } from "@/lib/services/course-state";
import type { LessonRow } from "@/lib/types";

/** Enrol the user in a published course (free). Idempotent. */
export async function enrollInCourse(user: SessionUser, courseId: string) {
  const db = await createClient();
  const course = await getCourseById(db, courseId);
  if (!course || !course.is_published) throw notFoundError("Course not found.");

  const { error } = await createAdminClient()
    .from("enrollments")
    .upsert({ user_id: user.id, course_id: courseId }, { onConflict: "user_id,course_id", ignoreDuplicates: true });
  if (error) throw new ApiError(500, "Could not enrol you in this course.");

  return course;
}

/**
 * Loads a lesson and checks that the user may access it.
 * Throws 404 if the lesson is not visible, 403 if it is locked.
 */
export async function getAccessibleLesson(user: SessionUser, lessonId: string) {
  const db = await createClient();
  const { data: lesson, error } = await db
    .from("lessons")
    .select("id, level_id, course_id, title, content, video_path, duration_seconds, position")
    .eq("id", lessonId)
    .maybeSingle();
  if (error) throw new ApiError(500, "Could not load lesson.");
  if (!lesson) throw notFoundError("Lesson not found.");

  const course = await getCourseById(db, lesson.course_id);
  if (!course) throw notFoundError("Lesson not found.");

  const state = await getCourseState(db, course, user);
  assertLessonAccess(state, lessonId);

  return { lesson: lesson as LessonRow, state };
}

export function assertLessonAccess(state: CourseState, lessonId: string) {
  const found = findLessonInState(state, lessonId);
  if (!found) throw notFoundError("Lesson not found.");
  if (!state.isEnrolled && !state.isPreview) throw forbidden("Enrol in this course to watch its lessons.");
  if (!found.level.isUnlocked) {
    throw forbidden(`Level ${found.level.number} is locked. Pass the previous level's test to unlock it.`);
  }
  return found;
}

/** Short-lived signed URL for a lesson video (private bucket). */
export async function getLessonVideoUrl(user: SessionUser, lessonId: string) {
  const { lesson } = await getAccessibleLesson(user, lessonId);
  if (!lesson.video_path) throw notFoundError("This lesson has no video yet.");

  const { data, error } = await createAdminClient()
    .storage.from("videos")
    .createSignedUrl(lesson.video_path, VIDEO_URL_TTL_SECONDS);
  if (error || !data) throw new ApiError(500, "Could not load the video. Please try again.");

  return { url: data.signedUrl, expiresIn: VIDEO_URL_TTL_SECONDS };
}

export async function recordProgress(
  user: SessionUser,
  lessonId: string,
  input: { segments: Array<[number, number]>; position: number; markComplete?: boolean },
) {
  const { lesson, state } = await getAccessibleLesson(user, lessonId);

  // Admins previewing a course do not generate progress.
  if (state.isPreview) return { completed: false, watchedSeconds: 0, preview: true };

  if (input.markComplete && lesson.video_path) {
    throw forbidden("Video lessons are completed automatically by watching them.");
  }

  const duration = lesson.duration_seconds;
  const { data, error } = await createAdminClient()
    .rpc("record_watch_progress", {
      p_user_id: user.id,
      p_lesson_id: lesson.id,
      p_course_id: lesson.course_id,
      p_starts: input.segments.map(([from]) => from),
      p_ends: input.segments.map(([, to]) => to),
      p_position: Math.min(input.position, duration || input.position),
      p_duration: duration,
      p_required_seconds: Math.ceil(duration * COMPLETION_THRESHOLD),
      p_force_complete: Boolean(input.markComplete && !lesson.video_path),
    })
    .single();
  if (error || !data) {
    console.error("[progress] rpc failed", error);
    throw new ApiError(500, "Could not save your progress.");
  }

  const row = data as { watched_seconds: number; completed_at: string | null };
  return {
    completed: Boolean(row.completed_at),
    watchedSeconds: duration ? Math.min(row.watched_seconds, duration) : 0,
    preview: false,
  };
}
