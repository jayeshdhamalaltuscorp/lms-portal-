import { apiAdmin, assertDb, handler, json, parseBody, uuidParam } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { reorderSchema } from "@/lib/validation";

/** PUT /api/admin/courses/:courseId/levels/order — body: { ids: [levelId, ...] } in the new order. */
export const PUT = handler(async (request, ctx: RouteContext<"/api/admin/courses/[courseId]/levels/order">) => {
  await apiAdmin();
  const courseId = uuidParam((await ctx.params).courseId, "course id");
  const { ids } = await parseBody(request, reorderSchema);
  assertDb(await createAdminClient().rpc("reorder_levels", { p_course_id: courseId, p_ids: ids }), "reorder levels");
  return json({ ok: true });
});
