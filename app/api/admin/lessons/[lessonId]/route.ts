import { apiAdmin, assertDb, badRequest, handler, json, notFoundError, parseBody, uuidParam } from "@/lib/api";
import { getLevelContext } from "@/lib/services/course-content";
import { createAdminClient } from "@/lib/supabase/admin";
import { removeObjects, videoPathPrefix } from "@/lib/services/storage";
import { lessonUpdateSchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/admin/lessons/[lessonId]">;

/** PATCH /api/admin/lessons/:lessonId — edit text, attach/replace/remove the video. */
export const PATCH = handler(async (request, ctx: Ctx) => {
  await apiAdmin();
  const lessonId = uuidParam((await ctx.params).lessonId, "lesson id");
  const body = await parseBody(request, lessonUpdateSchema);
  const db = createAdminClient();

  const { data: lesson } = await db
    .from("lessons")
    .select("id, course_id, video_path, content, courses(is_published)")
    .eq("id", lessonId)
    .maybeSingle();
  if (!lesson) throw notFoundError("Lesson not found.");

  // In a published course every lesson must keep a video or notes.
  const published = Boolean((lesson as unknown as { courses: { is_published: boolean } | null }).courses?.is_published);
  const finalVideo = body.videoPath !== undefined ? body.videoPath : lesson.video_path;
  const finalNotes = body.content !== undefined ? body.content : lesson.content;
  if (published && !finalVideo && !finalNotes?.trim()) {
    throw badRequest("The course is published, so this lesson needs a video or notes. Add notes before removing the video.");
  }

  const update: Record<string, unknown> = {};
  if (body.title !== undefined) update.title = body.title;
  if (body.content !== undefined) update.content = body.content;

  if (body.videoPath !== undefined) {
    if (body.videoPath === null) {
      update.video_path = null;
      update.duration_seconds = 0;
    } else {
      if (!body.videoPath.startsWith(videoPathPrefix(lesson.course_id, lessonId))) {
        throw badRequest("Invalid video path.");
      }
      if (!body.durationSeconds || body.durationSeconds < 1) {
        throw badRequest("The video duration is missing. Please re-upload the video.");
      }
      update.video_path = body.videoPath;
      update.duration_seconds = body.durationSeconds;
    }
  } else if (body.durationSeconds !== undefined) {
    throw badRequest("Duration can only be set together with a video.");
  }

  if (Object.keys(update).length === 0) throw badRequest("Nothing to update.");
  assertDb(await db.from("lessons").update(update).eq("id", lessonId), "update the lesson");

  // Remove the previous video file when it was replaced or removed.
  if (body.videoPath !== undefined && lesson.video_path && lesson.video_path !== body.videoPath) {
    await removeObjects("videos", [lesson.video_path]);
  }
  return json({ ok: true });
});

export const DELETE = handler(async (_request, ctx: Ctx) => {
  await apiAdmin();
  const lessonId = uuidParam((await ctx.params).lessonId, "lesson id");
  const db = createAdminClient();

  const { data: lesson } = await db.from("lessons").select("id, level_id, video_path").eq("id", lessonId).maybeSingle();
  if (!lesson) throw notFoundError("Lesson not found.");

  // A level must keep at least one lesson while it has a test or students can see it.
  const level = await getLevelContext(lesson.level_id);
  if (level.lessonCount === 1) {
    if (level.testId) {
      throw badRequest(`This is the only lesson in "${level.title}", which has a test. Add another lesson or delete the test first.`);
    }
    if (level.coursePublished) {
      throw badRequest(`This is the only lesson in "${level.title}" and the course is published. Add another lesson first, or unpublish the course.`);
    }
  }

  assertDb(await db.from("lessons").delete().eq("id", lessonId), "delete the lesson");
  await removeObjects("videos", [lesson.video_path]);
  return json({ ok: true });
});
