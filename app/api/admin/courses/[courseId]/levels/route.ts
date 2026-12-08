import { apiAdmin, assertDb, handler, json, notFoundError, parseBody, uuidParam } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { levelSchema } from "@/lib/validation";

/** POST /api/admin/courses/:courseId/levels — add a level at the end. */
export const POST = handler(async (request, ctx: RouteContext<"/api/admin/courses/[courseId]/levels">) => {
  await apiAdmin();
  const courseId = uuidParam((await ctx.params).courseId, "course id");
  const body = await parseBody(request, levelSchema);
  const db = createAdminClient();

  const { data: course } = await db.from("courses").select("id").eq("id", courseId).maybeSingle();
  if (!course) throw notFoundError("Course not found.");

  const { data: last } = await db
    .from("levels")
    .select("position")
    .eq("course_id", courseId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();

  const level = assertDb(
    await db
      .from("levels")
      .insert({ course_id: courseId, title: body.title, description: body.description, position: (last?.position ?? -1) + 1 })
      .select("id")
      .single(),
    "create the level",
  );
  return json(level, 201);
});
