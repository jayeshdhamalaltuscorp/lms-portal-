import { apiAdmin, assertDb, handler, json, notFoundError, parseBody, uuidParam } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { lessonCreateSchema } from "@/lib/validation";

/** POST /api/admin/levels/:levelId/lessons — add a lesson (upload the video afterwards). */
export const POST = handler(async (request, ctx: RouteContext<"/api/admin/levels/[levelId]/lessons">) => {
  await apiAdmin();
  const levelId = uuidParam((await ctx.params).levelId, "level id");
  const body = await parseBody(request, lessonCreateSchema);
  const db = createAdminClient();

  const { data: level } = await db.from("levels").select("id").eq("id", levelId).maybeSingle();
  if (!level) throw notFoundError("Level not found.");

  const { data: last } = await db
    .from("lessons")
    .select("position")
    .eq("level_id", levelId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();

  // course_id is filled in by a database trigger from the level.
  const lesson = assertDb(
    await db
      .from("lessons")
      .insert({ level_id: levelId, title: body.title, content: body.content, position: (last?.position ?? -1) + 1 })
      .select("id")
      .single(),
    "create the lesson",
  );
  return json(lesson, 201);
});
