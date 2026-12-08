import { apiAdmin, assertDb, badRequest, handler, json, notFoundError, parseBody, uuidParam } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { getLevelContext } from "@/lib/services/course-content";
import { removeObjects } from "@/lib/services/storage";
import { levelUpdateSchema } from "@/lib/validation";

type Ctx = RouteContext<"/api/admin/levels/[levelId]">;

export const PATCH = handler(async (request, ctx: Ctx) => {
  await apiAdmin();
  const levelId = uuidParam((await ctx.params).levelId, "level id");
  const body = await parseBody(request, levelUpdateSchema);
  if (body.title === undefined && body.description === undefined) throw badRequest("Nothing to update.");

  const updated = assertDb(
    await createAdminClient().from("levels").update(body).eq("id", levelId).select("id"),
    "update the level",
  ) as unknown[];
  if (updated.length === 0) throw notFoundError("Level not found.");
  return json({ ok: true });
});

export const DELETE = handler(async (_request, ctx: Ctx) => {
  await apiAdmin();
  const levelId = uuidParam((await ctx.params).levelId, "level id");
  const db = createAdminClient();

  const level = await getLevelContext(levelId);
  if (level.coursePublished) {
    const { count } = await db.from("levels").select("id", { count: "exact", head: true }).eq("course_id", level.courseId);
    if ((count ?? 0) <= 1) throw badRequest("A published course needs at least one level. Unpublish the course first.");
  }

  const lessons = assertDb(
    await db.from("lessons").select("video_path").eq("level_id", levelId),
    "load level lessons",
  ) as Array<{ video_path: string | null }>;

  assertDb(await db.from("levels").delete().eq("id", levelId), "delete the level");
  await removeObjects("videos", lessons.map((l) => l.video_path));
  return json({ ok: true });
});
