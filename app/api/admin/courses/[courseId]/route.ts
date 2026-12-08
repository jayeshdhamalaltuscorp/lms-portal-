import { apiAdmin, ApiError, assertDb, badRequest, conflict, handler, json, notFoundError, parseBody, uuidParam } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCourseReadiness } from "@/lib/services/course-content";
import { removeObjects, thumbnailPathPrefix } from "@/lib/services/storage";
import { courseUpdateSchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/admin/courses/[courseId]">;

/** PATCH /api/admin/courses/:courseId — edit details, publish/unpublish, set thumbnail. */
export const PATCH = handler(async (request, ctx: Ctx) => {
  await apiAdmin();
  const courseId = uuidParam((await ctx.params).courseId, "course id");
  const body = await parseBody(request, courseUpdateSchema);
  const db = createAdminClient();

  const { data: course } = await db.from("courses").select("id, thumbnail_path").eq("id", courseId).maybeSingle();
  if (!course) throw notFoundError("Course not found.");

  if (body.thumbnailPath && !body.thumbnailPath.startsWith(thumbnailPathPrefix(courseId))) {
    throw badRequest("Invalid thumbnail path.");
  }

  if (body.isPublished === true) {
    const { errors } = await getCourseReadiness(courseId);
    if (errors.length) {
      throw badRequest(
        errors.length === 1 ? `Can't publish yet: ${errors[0]}` : `Can't publish yet: fix the ${errors.length} items in the checklist.`,
        { checklist: errors },
      );
    }
  }

  const update: Record<string, unknown> = {};
  if (body.title !== undefined) update.title = body.title;
  if (body.slug !== undefined) update.slug = body.slug;
  if (body.shortDescription !== undefined) update.short_description = body.shortDescription;
  if (body.description !== undefined) update.description = body.description;
  if (body.category !== undefined) update.category = body.category;
  if (body.difficulty !== undefined) update.difficulty = body.difficulty;
  if (body.isPublished !== undefined) update.is_published = body.isPublished;
  if (body.thumbnailPath !== undefined) update.thumbnail_path = body.thumbnailPath;
  if (Object.keys(update).length === 0) throw badRequest("Nothing to update.");

  const { error } = await db.from("courses").update(update).eq("id", courseId);
  if (error) {
    if (error.code === "23505") throw conflict("That URL slug is already used by another course.");
    throw new ApiError(500, "Could not update the course.");
  }

  if (body.thumbnailPath !== undefined && course.thumbnail_path && course.thumbnail_path !== body.thumbnailPath) {
    await removeObjects("thumbnails", [course.thumbnail_path]);
  }
  return json({ ok: true });
});

/** DELETE /api/admin/courses/:courseId — deletes the course, its content, and its files. */
export const DELETE = handler(async (_request, ctx: Ctx) => {
  await apiAdmin();
  const courseId = uuidParam((await ctx.params).courseId, "course id");
  const db = createAdminClient();

  const { data: course } = await db.from("courses").select("id, thumbnail_path").eq("id", courseId).maybeSingle();
  if (!course) throw notFoundError("Course not found.");

  const lessons = assertDb(
    await db.from("lessons").select("video_path").eq("course_id", courseId),
    "load course lessons",
  ) as Array<{ video_path: string | null }>;

  assertDb(await db.from("courses").delete().eq("id", courseId), "delete the course");

  await removeObjects("videos", lessons.map((l) => l.video_path));
  await removeObjects("thumbnails", [course.thumbnail_path]);
  return json({ ok: true });
});
